// lib/groq.ts
// Conversational recipe assistant. Groq calls and prompts live in the `chef`
// Edge Function (supabase/functions/chef); this file builds context and parses replies.

import { supabase } from './supabase';

export type ChatMessage = {
  role: 'user' | 'assistant' | 'system';
  content: string;
};

export type RecipeMatch = {
  id: string;
  title: string;
  cuisine_type: string;
  total_time: number;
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

// Returns the model's raw text, or null if it sent none
async function callChef(body: object): Promise<string | null> {
  const { data, error } = await supabase.functions.invoke('chef', { body });

  if (error) {
    const response = error.context;
    if (response?.status === 429) {
      throw new Error("The chef needs a breather. You've hit the request limit, so try again in a bit.");
    }
    const detail = typeof response?.text === 'function' ? await response.text() : error.message;
    throw new Error(`Groq API error ${response?.status ?? 'network'}: ${detail}`);
  }

  return data?.content ?? null;
}

export async function chatWithChef(
  messages: ChatMessage[],
  supabaseRecipeMatches?: RecipeMatch[]
): Promise<AIRecipeResponse> {
  const contextMessages: ChatMessage[] = [...messages];

  if (supabaseRecipeMatches && supabaseRecipeMatches.length > 0) {
    const recipeContext = supabaseRecipeMatches
      .map((r, i) => `${i + 1}. "${r.title}" (${r.cuisine_type}, ${r.total_time} min)`)
      .join('\n');

    contextMessages.push({
      role: 'user',
      content: `[SYSTEM CONTEXT: Here are the top recipe matches found:\n${recipeContext}\nReference these in your response naturally. Only recommend recipes from this list.]`,
    });
  }

  const rawContent = (await callChef({ action: 'chat', messages: contextMessages })) ?? '';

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
  const raw = (await callChef({ action: 'modify', baseRecipe, userRequest })) ?? '{}';
  const clean = raw.replace(/```json|```/g, '').trim();

  return JSON.parse(clean);
}
