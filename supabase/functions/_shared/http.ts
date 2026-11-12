// Shared request handling for the app's Edge Functions.
//
// The project uses sb_publishable_ keys, which are not JWTs, so the platform's
// verify_jwt check is off (see supabase/config.toml) and the key is checked here.
// The publishable key is public, so this only filters out casual traffic. It
// does not identify a user.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

// SUPABASE_PUBLISHABLE_KEYS is a JSON object of key name to key value.
// An unset or malformed value yields no keys, so every request is refused.
function publishableKeys(): string[] {
  try {
    const parsed = JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS') ?? '{}');
    return Object.values(parsed).filter((k): k is string => typeof k === 'string');
  } catch {
    return [];
  }
}

function requireApiKey(req: Request): boolean {
  const key = req.headers.get('apikey');
  return !!key && publishableKeys().includes(key);
}

export function requireEnv(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

type Handler = (body: Record<string, unknown>) => Promise<Response>;

export function serve(handler: Handler): void {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    if (!requireApiKey(req)) return json({ error: 'Invalid API key' }, 401);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return json({ error: 'Invalid JSON body' }, 400);
    }
    if (typeof body !== 'object' || body === null || Array.isArray(body)) {
      return json({ error: 'Invalid JSON body' }, 400);
    }

    try {
      return await handler(body as Record<string, unknown>);
    } catch (err) {
      console.error('Unhandled function error:', err);
      return json({ error: 'Internal error' }, 500);
    }
  });
}
