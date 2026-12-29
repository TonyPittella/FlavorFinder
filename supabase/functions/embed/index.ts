import { json, serve } from '../_shared/http.ts';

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
