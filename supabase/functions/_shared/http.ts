// Shared request handling for the app's Edge Functions.
//
// The project uses sb_publishable_ keys, which are not JWTs, so the platform's
// verify_jwt check is off (see supabase/config.toml) and the key is checked here.
// The publishable key is public, so this only filters out casual traffic. It
// does not identify a user, which is why every function is also rate limited.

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

// Secret key for server-side database calls. Never sent to the app.
export function adminKey(): string {
  try {
    const keys = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    if (typeof keys.default === 'string') return keys.default;
  } catch {
    // fall through to the legacy key
  }
  return requireEnv('SUPABASE_SERVICE_ROLE_KEY');
}

// ---- Rate limiting ----
//
// Counters live in a table only the service role can touch. The limits
// themselves come from the RATE_LIMITS function secret, a JSON object keyed by
// limit name:
//   { "<name>": { "perIp": [{ "window": seconds, "max": n }], "global": [...] } }
// Every check fails closed: a missing name, bad config or failed check refuses
// the request.

type Window = { window: number; max: number };
type Limit = Window & { bucket: string };
type LimitConfig = { perIp?: Window[]; global?: Window[] };

function isWindowList(value: unknown): value is Window[] {
  return (
    Array.isArray(value) &&
    value.every(
      (w) =>
        Number.isInteger(w?.window) && w.window > 0 &&
        Number.isInteger(w?.max) && w.max >= 0
    )
  );
}

function limitConfig(name: string): LimitConfig | null {
  try {
    const config = JSON.parse(Deno.env.get('RATE_LIMITS') ?? '{}')?.[name];
    if (typeof config !== 'object' || config === null) return null;
    const { perIp = [], global = [] } = config;
    if (!isWindowList(perIp) || !isWindowList(global)) return null;
    if (perIp.length + global.length === 0) return null;
    return { perIp, global };
  } catch {
    return null;
  }
}

// callerId is required when the named config has per-IP limits.
export async function checkLimits(name: string, callerId?: string): Promise<boolean> {
  const config = limitConfig(name);
  if (!config) {
    console.error(`No valid RATE_LIMITS entry for "${name}"`);
    return false;
  }
  if (config.perIp?.length && !callerId) return false;

  // Per-IP limits first, so a blocked caller doesn't use up the shared ones.
  const limits: Limit[] = [
    ...(config.perIp ?? []).map((l) => ({ ...l, bucket: `${name}:ip:${callerId}:${l.window}` })),
    ...(config.global ?? []).map((l) => ({ ...l, bucket: `${name}:all:${l.window}` })),
  ];

  try {
    const key = adminKey();
    const res = await fetch(`${requireEnv('SUPABASE_URL')}/rest/v1/rpc/check_rate_limits`, {
      method: 'POST',
      headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_limits: limits }),
    });
    if (!res.ok) {
      console.error(`Rate limit check failed ${res.status}:`, await res.text());
      return false;
    }
    return (await res.json()) === true;
  } catch (err) {
    console.error('Rate limit check failed:', err);
    return false;
  }
}

// Hashed so raw IP addresses are never stored.
async function callerId(req: Request): Promise<string> {
  const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function tooManyRequests(): Response {
  return json({ error: 'Too many requests' }, 429);
}

type Handler = (body: Record<string, unknown>) => Promise<Response>;

export function serve(name: string, handler: Handler): void {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
    if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
    if (!requireApiKey(req)) return json({ error: 'Invalid API key' }, 401);
    if (!(await checkLimits(name, await callerId(req)))) return tooManyRequests();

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
