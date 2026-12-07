// Embeds text with gte-small, the model built into Supabase's Edge Runtime.
// No external API or key is involved. Stored recipe vectors must be made with
// this same function, or search results will be meaningless.

import { json, serve } from '../_shared/http.ts';

// Global provided by Supabase's Edge Runtime. It does not exist in plain Deno,
// so this function can only run deployed or under `supabase functions serve`.
declare const Supabase: {
  ai: {
    Session: new (model: 'gte-small') => {
      run(input: string, options: { mean_pool: boolean; normalize: boolean }): Promise<number[]>;
    };
  };
};

const MAX_TEXT_CHARS = 2_000;

const session = new Supabase.ai.Session('gte-small');

serve('embed', async (body) => {
  const { text } = body;
  if (typeof text !== 'string' || !text.trim() || text.length > MAX_TEXT_CHARS) {
    return json({ error: 'Invalid request' }, 400);
  }

  const embedding = await session.run(text, { mean_pool: true, normalize: true });
  return json({ embedding });
});
