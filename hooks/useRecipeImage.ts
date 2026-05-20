import { useState, useEffect } from "react";
import { supabase } from "@/lib/supabase";

const UNSPLASH_ACCESS_KEY = process.env.EXPO_PUBLIC_UNSPLASH_ACCESS_KEY!;
const FALLBACK_URL =
  "https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=800&q=80";

// Session-level cache: recipeId → image URL
const imageCache = new Map<string, string>();

function buildUrl(photoId: string): string {
  return `https://images.unsplash.com/photo-${photoId}?w=800&q=80`;
}

function stripNoise(title: string): string {
  return title
    .replace(
      /\b(easy|quick|simple|classic|homemade|best|healthy|creamy|crispy|baked|grilled|roasted)\b/gi,
      ""
    )
    .replace(/\s+/g, " ")
    .trim();
}

async function fetchAndSavePhotoId(recipeId: string, title: string): Promise<string> {
  try {
    const query = encodeURIComponent(`${stripNoise(title)} food`);
    const res = await fetch(
      `https://api.unsplash.com/search/photos?query=${query}&per_page=1&orientation=landscape&content_filter=high`,
      { headers: { Authorization: `Client-ID ${UNSPLASH_ACCESS_KEY}` } }
    );

    if (!res.ok) {
      console.warn(`[useRecipeImage] Unsplash ${res.status} for "${title}"`);
      return FALLBACK_URL;
    }

    const data = await res.json();
    const photoId: string | undefined = data.results?.[0]?.id;

    if (!photoId) return FALLBACK_URL;

    const url = buildUrl(photoId);

    // Save to DB in background
    supabase
      .from("public_recipes")
      .update({ unsplash_photo_id: photoId })
      .eq("id", recipeId)
      .then(({ error }) => {
        if (error) console.warn("[useRecipeImage] DB save failed:", error.message);
      });

    return url;
  } catch (err) {
    console.warn("[useRecipeImage] fetch error:", err);
    return FALLBACK_URL;
  }
}

// In-flight dedup so 50 cards don't fire 50 requests for the same recipe

const inFlight = new Map<string, Promise<string>>();

function resolveImage(
  recipeId: string,
  title: string,
  existingPhotoId?: string | null
): Promise<string> {
  const cached = imageCache.get(recipeId);
  if (cached) return Promise.resolve(cached);

  if (existingPhotoId) {
    const url = buildUrl(existingPhotoId);
    imageCache.set(recipeId, url);
    return Promise.resolve(url);
  }

  const existing = inFlight.get(recipeId);
  if (existing) return existing;

  const promise = fetchAndSavePhotoId(recipeId, title).then((url) => {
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
  existingPhotoId?: string | null
): { imageUrl: string; loading: boolean } {

  

  const getInitial = (): string => {
    const cached = imageCache.get(recipeId);
    if (cached) return cached;
    if (existingPhotoId) return buildUrl(existingPhotoId);
    return "";
  };

  const initial = getInitial();
  const [imageUrl, setImageUrl] = useState<string>(initial);
  const [loading, setLoading] = useState<boolean>(!initial);

  useEffect(() => {
    if (imageUrl) return;
    resolveImage(recipeId, title, existingPhotoId).then((url) => {
      setImageUrl(url);
      setLoading(false);
    });

  }, [recipeId]);

  return {
    imageUrl: imageUrl || FALLBACK_URL,
    loading,
  };
}
