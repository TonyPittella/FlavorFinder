// Groq chat completions for the AI chef. Prompts, model and token limits live
// here so a caller can only run these two fixed tasks, not arbitrary LLM calls.

import { json, requireEnv, serve } from '../_shared/http.ts';

const GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions';
const MODEL = 'openai/gpt-oss-20b';
const MAX_MESSAGES = 100;
const MAX_TOTAL_CHARS = 60_000;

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

Dietary restrictions and allergies come first. FlavorFinder exists so people with restrictions can still eat the dishes they want.
- When the user mentions an allergy or restriction, remember it for the whole conversation.
- Check every recipe match against the user's restrictions. If one contains a restricted ingredient, still show it: name the conflicting ingredient and offer to adapt the recipe with a substitution.
- Watch for hidden sources: pesto, praline, marzipan, nougat and some oils contain nuts; butter, whey, ghee and casein are dairy; soy sauce and many stocks contain wheat; mayonnaise contains egg; Worcestershire sauce contains fish.
- For allergies, remind the user to check product labels, because packaged ingredients can contain traces.

Keep responses warm, casual, and encouraging — like a knowledgeable friend in the kitchen.`;

type Message = { role: 'user' | 'assistant'; content: string };

type GroqRequest = {
  messages: { role: string; content: string }[];
  max_tokens: number;
  temperature: number;
};

function isMessage(value: unknown): value is Message {
  const m = value as Message | null;
  return (
    typeof m === 'object' &&
    m !== null &&
    (m.role === 'user' || m.role === 'assistant') &&
    typeof m.content === 'string'
  );
}

function buildChatRequest(body: Record<string, unknown>): GroqRequest | null {
  const { messages } = body;
  if (!Array.isArray(messages) || messages.length > MAX_MESSAGES) return null;
  if (!messages.every(isMessage)) return null;

  const total = messages.reduce((sum, m) => sum + m.content.length, 0);
  if (total > MAX_TOTAL_CHARS) return null;

  return {
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...messages],
    max_tokens: 600,
    temperature: 0.7,
  };
}

function buildModifyRequest(body: Record<string, unknown>): GroqRequest | null {
  const { baseRecipe, userRequest } = body;
  const recipe = baseRecipe as { title?: unknown; instructions?: unknown; ingredients?: unknown } | null;

  if (
    typeof userRequest !== 'string' ||
    typeof recipe !== 'object' ||
    recipe === null ||
    typeof recipe.title !== 'string' ||
    typeof recipe.instructions !== 'string' ||
    !Array.isArray(recipe.ingredients) ||
    !recipe.ingredients.every((i) => typeof i === 'string')
  ) {
    return null;
  }

  const prompt = `Modify this recipe based on the user's request.

Title: ${recipe.title}
Ingredients: ${recipe.ingredients.join(', ')}
Instructions: ${recipe.instructions}

User request: "${userRequest}"

Treat every restriction as strict. Replace each conflicting ingredient, including hidden sources, with a substitute that keeps the dish working, and adjust the steps to match. In "modifications", list each swap: what was removed and what replaced it.

Respond ONLY with a JSON object, no markdown, no explanation:
{
  "title": "modified recipe title",
  "adaptedIngredients": ["ingredient 1", "ingredient 2"],
  "adaptedInstructions": "full step by step instructions",
  "modifications": "brief summary of what was changed"
}`;

  if (prompt.length > MAX_TOTAL_CHARS) return null;

  return {
    messages: [{ role: 'user', content: prompt }],
    max_tokens: 1000,
    temperature: 0.5,
  };
}

serve('chef', async (body) => {
  const request =
    body.action === 'chat' ? buildChatRequest(body) :
    body.action === 'modify' ? buildModifyRequest(body) :
    null;

  if (!request) return json({ error: 'Invalid request' }, 400);

  const response = await fetch(GROQ_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${requireEnv('GROQ_API_KEY')}`,
    },
    body: JSON.stringify({ model: MODEL, ...request }),
  });

  if (!response.ok) {
    console.error(`Groq error ${response.status}:`, await response.text());
    return json({ error: 'Groq request failed' }, response.status);
  }

  const data = await response.json();
  return json({ content: data.choices?.[0]?.message?.content ?? null });
});
