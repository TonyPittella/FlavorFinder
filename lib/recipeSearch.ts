// lib/recipeSearch.ts
// Embeds a search query and hits match_recipes() in Supabase pgvector

import { supabase } from './supabase';

const HF_API_KEY = process.env.EXPO_PUBLIC_HUGGINGFACE_API_KEY;

export type RecipeSearchResult = {
  id: string;
  title: string;
  cuisine_type: string;
  prep_time: number;
  instructions: string;
  similarity: number;
};

async function embedText(text: string): Promise<number[]> {
  if (!HF_API_KEY) {
    throw new Error('EXPO_PUBLIC_HF_API_KEY is not set in your .env file');
  }

  const response = await fetch(
    'https://router.huggingface.co/hf-inference/models/sentence-transformers/all-MiniLM-L6-v2/pipeline/feature-extraction',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${HF_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        inputs: text,
        options: { wait_for_model: true },
      }),
    }
  );

  if (!response.ok) {
    throw new Error(`HuggingFace embedding error: ${response.status}`);
  }

  const data = await response.json();
  // HF returns either a flat array or nested — handle both
  if (Array.isArray(data) && Array.isArray(data[0])) {
    return data[0];
  }
  return data;
}

export async function searchRecipesByQuery(
  query: string,
  limit = 5
): Promise<RecipeSearchResult[]> {
  const embedding = await embedText(query);

  const { data, error } = await supabase.rpc('match_recipes', {
    query_embedding: embedding,
    match_threshold: 0.5,
    match_count: limit,
  });

  if (error) {
    console.error('Supabase match_recipes error:', error);
    return [];
  }

  return (data ?? []) as RecipeSearchResult[];
}

export async function getFullRecipe(recipeId: string) {
  const { data, error } = await supabase
    .from('public_recipes')
    .select('*')
    .eq('id', recipeId)
    .single();

  if (error) {
    console.error('getFullRecipe error:', error);
    return null;
  }

  return data;
}

export async function getRecipesByIds(ids: string[]) {
  if (!ids.length) return [];

  const { data, error } = await supabase
    .from('public_recipes')
    .select('id, title, cuisine_type, prep_time, servings, difficulty, instructions, image_url')
    .in('id', ids);

  if (error) {
    console.error('getRecipesByIds error:', error);
    return [];
  }

  return data ?? [];
}

export async function searchRecipesByTitle(query: string, limit = 10) {
  const { data, error } = await supabase
    .from('public_recipes')
    .select('id, title, cuisine_type, prep_time, servings, difficulty, image_url')
    .or(`title.ilike.%${query}%,cuisine_type.ilike.%${query}%`)
    .order('data_quality_score', { ascending: false })
    .limit(limit);

  if (error) {
    console.error('searchRecipesByTitle error:', error);
    return [];
  }

  return data ?? [];
}

// Tries title match first; falls back to vector search if no title hits.
export async function hybridSearch(query: string, limit = 5) {
  const titleResults = await searchRecipesByTitle(query, limit);
  if (titleResults.length > 0) return titleResults.slice(0, limit);

  const vectorMatches = await searchRecipesByQuery(query, limit);
  if (!vectorMatches.length) return [];

  return getRecipesByIds(vectorMatches.map((m) => m.id));
}
