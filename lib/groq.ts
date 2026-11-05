// lib/groq.ts
// Groq AI service — conversational recipe assistant (groq.com, runs Llama 3)

const GROQ_API_KEY = process.env.EXPO_PUBLIC_GROQ_API_KEY;
const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';

export type ChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

export type RecipeMatch = {
  id: string;
  title: string;
  cuisine_type: string;
  prep_time: number;
  instructions: string;
  similarity: number;
};

export type AIRecipeResponse = {
  message: string;
  recipeIds: string[];
  modifiedRecipe?: {
    baseRecipeId: string;
    title: string;
    modifications: string;
    adaptedInstructions: string;
    adaptedIngredients: string[];
  };
  intent: 'search' | 'modify' | 'fridge' | 'mood' | 'chat';
  searchQuery?: string;
  recipeTitle?: string;
};

const SYSTEM_PROMPT = `You are FlavorFinder's AI chef assistant. You help users figure out what to cook based on:
- What's in their fridge
- Their current mood or cravings
- Dietary restrictions or preferences
- What they want to modify about a recipe

When a user describes their fridge contents or mood, respond conversationally (1-2 sentences), then add a JSON block at the END in this exact format:

<recipe_intent>
{
  "intent": "search",
  "searchQuery": "distilled search query e.g. 'chicken lemon garlic low carb'"
}
</recipe_intent>

Intent values:
- "fridge" = user listed ingredients they have
- "mood" = user described a craving or feeling
- "search" = user looking for something specific
- "modify" = user wants to change an existing recipe
- "chat" = general conversation, no recipe search needed

For "modify", also include "recipeTitle" with the exact title of the recipe the user wants changed (from the recipe matches shown earlier).

Keep responses warm, casual, and encouraging — like a knowledgeable friend in the kitchen.`;

export async function chatWithChef(
  messages: ChatMessage[],
  supabaseRecipeMatches?: RecipeMatch[]
): Promise<AIRecipeResponse> {
  if (!GROQ_API_KEY) {
    throw new Error('EXPO_PUBLIC_GROQ_API_KEY is not set in your .env file');
  }

  const contextMessages: ChatMessage[] = [...messages];

  if (supabaseRecipeMatches && supabaseRecipeMatches.length > 0) {
    const recipeContext = supabaseRecipeMatches
      .map((r, i) => `${i + 1}. "${r.title}" (${r.cuisine_type}, ${r.prep_time} min)`)
      .join('\n');

    contextMessages.push({
      role: 'user',
      content: `[SYSTEM CONTEXT: Here are the top recipe matches found:\n${recipeContext}\nReference these in your response naturally. Only recommend recipes from this list.]`,
    });
  }

  const response = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages: [
        { role: 'system', content: SYSTEM_PROMPT },
        ...contextMessages,
      ],
      max_tokens: 600,
      temperature: 0.7,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Groq API error ${response.status}: ${error}`);
  }

  const data = await response.json();
  const rawContent: string = data.choices[0]?.message?.content ?? '';

  return parseGroqResponse(rawContent, supabaseRecipeMatches ?? []);
}

function parseGroqResponse(
  rawContent: string,
  matches: RecipeMatch[]
): AIRecipeResponse {
  const intentMatch = rawContent.match(/<recipe_intent>([\s\S]*?)<\/recipe_intent>/);
  const conversationalMessage = rawContent
    .replace(/<recipe_intent>[\s\S]*?<\/recipe_intent>/g, '')
    .trim();

  if (!intentMatch) {
    return {
      message: rawContent.trim(),
      recipeIds: [],
      intent: 'chat',
    };
  }

  try {
    const parsed = JSON.parse(intentMatch[1].trim());
    return {
      message: conversationalMessage,
      recipeIds: matches.map((m) => m.id),
      intent: parsed.intent ?? 'search',
      searchQuery: parsed.searchQuery,
      recipeTitle: parsed.recipeTitle,
    };
  } catch {
    return {
      message: conversationalMessage || rawContent,
      recipeIds: matches.map((m) => m.id),
      intent: 'search',
    };
  }
}

export async function generateModifiedRecipe(
  baseRecipe: {
    id: string;
    title: string;
    instructions: string;
    ingredients: string[];
  },
  userRequest: string
): Promise<{
  title: string;
  adaptedInstructions: string;
  adaptedIngredients: string[];
  modifications: string;
}> {
  if (!GROQ_API_KEY) {
    throw new Error('EXPO_PUBLIC_GROQ_API_KEY is not set in your .env file');
  }

  const prompt = `Modify this recipe based on the user's request.

Title: ${baseRecipe.title}
Ingredients: ${baseRecipe.ingredients.join(', ')}
Instructions: ${baseRecipe.instructions}

User request: "${userRequest}"

Respond ONLY with a JSON object, no markdown, no explanation:
{
  "title": "modified recipe title",
  "adaptedIngredients": ["ingredient 1", "ingredient 2"],
  "adaptedInstructions": "full step by step instructions",
  "modifications": "brief summary of what was changed"
}`;

  const response = await fetch(`${GROQ_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${GROQ_API_KEY}`,
    },
    body: JSON.stringify({
      model: 'llama-3.1-8b-instant',
      messages: [{ role: 'user', content: prompt }],
      max_tokens: 1000,
      temperature: 0.5,
    }),
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Groq API error ${response.status}: ${error}`);
  }

  const data = await response.json();
  const raw: string = data.choices[0]?.message?.content ?? '{}';
  const clean = raw.replace(/```json|```/g, '').trim();

  return JSON.parse(clean);
}
