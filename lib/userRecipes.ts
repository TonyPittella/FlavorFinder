// lib/userRecipes.ts
// Save and retrieve user-modified recipes tied to their account

import { supabase } from './supabase';

export type UserRecipe = {
  id: string;
  user_id: string;
  base_recipe_id: string | null;
  title: string;
  adapted_ingredients: string[];
  adapted_instructions: string;
  modifications_summary: string;
  created_at: string;
};

export async function saveUserRecipe(params: {
  baseRecipeId: string | null;
  title: string;
  adaptedIngredients: string[];
  adaptedInstructions: string;
  modificationsSummary: string;
}): Promise<UserRecipe | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('User must be logged in to save recipes');
  }

  const { data, error } = await supabase
    .from('user_recipes')
    .insert({
      user_id: user.id,
      base_recipe_id: params.baseRecipeId,
      title: params.title,
      adapted_ingredients: params.adaptedIngredients,
      adapted_instructions: params.adaptedInstructions,
      modifications_summary: params.modificationsSummary,
    })
    .select()
    .single();

  if (error) {
    console.error('saveUserRecipe error:', error);
    return null;
  }

  return data as UserRecipe;
}

export async function getUserRecipes(): Promise<UserRecipe[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return [];

  const { data, error } = await supabase
    .from('user_recipes')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: false });

  if (error) {
    console.error('getUserRecipes error:', error);
    return [];
  }

  return (data ?? []) as UserRecipe[];
}

export async function deleteUserRecipe(recipeId: string): Promise<boolean> {
  const { error } = await supabase
    .from('user_recipes')
    .delete()
    .eq('id', recipeId);

  if (error) {
    console.error('deleteUserRecipe error:', error);
    return false;
  }

  return true;
}
