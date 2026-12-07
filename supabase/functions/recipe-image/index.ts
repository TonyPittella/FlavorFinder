// Finds a photo for a recipe and stores it on public_recipes.image_url.
//
// Callers send only a recipe id. The title comes from the database and the URL
// from Unsplash, so a caller can't write arbitrary content to the table. Recipes
// that already have an image return it without using Unsplash quota.

import { createClient } from 'npm:@supabase/supabase-js@2.105.3';
import { adminKey, checkLimits, json, requireEnv, serve, tooManyRequests } from '../_shared/http.ts';

const MAX_ID_CHARS = 64;

function stripNoise(title: string): string {
  return title
    .replace(
      /\b(easy|quick|simple|classic|homemade|best|healthy|creamy|crispy|baked|grilled|roasted)\b/gi,
      ''
    )
    .replace(/\s+/g, ' ')
    .trim();
}

async function searchUnsplash(title: string): Promise<string | null> {
  const query = encodeURIComponent(`${stripNoise(title)} food`);
  const res = await fetch(
    `https://api.unsplash.com/search/photos?query=${query}&per_page=1&orientation=landscape&content_filter=high`,
    { headers: { Authorization: `Client-ID ${requireEnv('UNSPLASH_ACCESS_KEY')}` } }
  );

  if (!res.ok) {
    console.warn(`Unsplash ${res.status} for "${title}"`);
    return null;
  }

  const data = await res.json();
  // Use the full URL from the API response — constructing from photo ID doesn't work for modern IDs
  return data.results?.[0]?.urls?.small ?? null;
}

serve('recipe-image', async (body) => {
  const { recipeId } = body;
  if (typeof recipeId !== 'string' || !recipeId || recipeId.length > MAX_ID_CHARS) {
    return json({ url: null });
  }

  const admin = createClient(requireEnv('SUPABASE_URL'), adminKey(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // An id that doesn't fit the column type comes back as an error, handled here
  const { data: recipe, error } = await admin
    .from('public_recipes')
    .select('title, image_url')
    .eq('id', recipeId)
    .maybeSingle();

  if (error) {
    console.warn('Recipe lookup failed:', error.message);
    return json({ url: null });
  }
  if (!recipe) return json({ url: null });
  if (recipe.image_url) return json({ url: recipe.image_url });

  // Shared cap on outside image searches, separate from the per-call limits
  if (!(await checkLimits('unsplash'))) return tooManyRequests();

  const url = await searchUnsplash(recipe.title);
  if (!url) return json({ url: null });

  const { error: updateError } = await admin
    .from('public_recipes')
    .update({ image_url: url })
    .eq('id', recipeId);

  if (updateError) console.warn('DB save failed:', updateError.message);

  return json({ url });
});
