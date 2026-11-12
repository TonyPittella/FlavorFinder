import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

const FALLBACK_URL =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80";

// Session-level cache: recipeId → image URL
const imageCache = new Map<string, string>();

// The recipe-image Edge Function searches Unsplash and saves the result to the DB
async function fetchAndSaveImageUrl(recipeId: string, title: string): Promise<string> {
  try {
    const { data, error } = await supabase.functions.invoke("recipe-image", {
      body: { recipeId },
    });

    if (error) {
      console.warn(`[useRecipeImage] lookup failed for "${title}":`, error.message);
      return FALLBACK_URL;
    }

    return data?.url ?? FALLBACK_URL;
  } catch (err) {
    console.warn("[useRecipeImage] fetch error:", err);
    return FALLBACK_URL;
  }
}

// In-flight dedup so 50 cards don't fire 50 requests for the same recipe
const inFlight = new Map<string, Promise<string>>();

function resolveImage(recipeId: string, title: string): Promise<string> {
  const cached = imageCache.get(recipeId);
  if (cached) return Promise.resolve(cached);

  const existing = inFlight.get(recipeId);
  if (existing) return existing;

  const promise = fetchAndSaveImageUrl(recipeId, title).then((url) => {
    imageCache.set(recipeId, url);
    inFlight.delete(recipeId);
    return url;
  });

  inFlight.set(recipeId, promise);
  return promise;
}

export function useRecipeImage(
  recipeId: string,
  title: string,
  existingImageUrl?: string | null
): { imageUrl: string; loading: boolean } {
  const getInitial = (): string => {
    if (existingImageUrl) return existingImageUrl;
    return imageCache.get(recipeId) ?? "";
  };

  const initial = getInitial();
  const [imageUrl, setImageUrl] = useState<string>(initial);
  const [loading, setLoading] = useState<boolean>(!initial);

  useEffect(() => {
    if (existingImageUrl) {
      setImageUrl(existingImageUrl);
      setLoading(false);
      imageCache.set(recipeId, existingImageUrl);
      return;
    }
    if (imageUrl) return;
    resolveImage(recipeId, title).then((url) => {
      setImageUrl(url);
      setLoading(false);
    });
  }, [recipeId, existingImageUrl]);

  return {
    imageUrl: imageUrl || FALLBACK_URL,
    loading,
  };
}
