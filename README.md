# 🍳 FlavorFinder

A native Android/iOS recipe app powered by a full RAG (Retrieval-Augmented Generation) pipeline. Describe what's in your fridge or what you're craving — the app finds the closest real recipe via semantic vector search, then uses an LLM to adapt it to your dietary needs on the fly.

Built as a portfolio project to demonstrate applied AI/ML, data engineering, and full-stack native mobile development.

---

## What It Does

- 🔍 **Semantic search** — type what you have or what you want, vector search finds the closest matching recipe by *meaning*, not just keywords
- 🤖 **LLM adaptation** — GPT-OSS 20B rewrites the recipe to meet your dietary restrictions (gluten-free, vegan, nut allergy, etc.)
- 📱 **Native mobile UI** — bottom tab navigation, shared gradient header, live Supabase-powered Explore screen
- 🖼️ **Lazy image loading** — Unsplash photos fetched on first view and cached permanently — no bulk API abuse
- 💾 **5,200+ real recipes** — seeded from the RecipeNLG dataset via a Python/Pandas cleaning pipeline

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Expo SDK 54 (React Native) — iOS & Android |
| Navigation | Expo Router (file-based) |
| Database | Supabase — PostgreSQL + pgvector |
| Vector Search | pgvector `match_recipes()` SQL function, cosine similarity |
| Embeddings | `gte-small` (384-dim), built into Supabase Edge Functions — no external API |
| LLM | Groq API — `openai/gpt-oss-20b` |
| API Proxy | Supabase Edge Functions — keep Groq and Unsplash keys server-side |
| Auth Storage | `expo-secure-store` (encrypted session tokens) |
| Data Pipeline | Python, Pandas, rapidfuzz — Google Colab |
| Image Pipeline | Unsplash API — lazy-fetch per recipe, ID cached in Supabase |

---

## AI/ML Architecture

```
User prompt ("I have chicken and lemon, make it gluten free")
         ↓
Embed via gte-small (Supabase Edge Function)
         ↓  (384-dimension vector)
pgvector cosine similarity search → match_recipes() SQL function
         ↓  (top matching recipe from 5,300+)
Full recipe + user prompt → Groq API (GPT-OSS 20B)
         ↓
Adapted recipe returned
```

**This demonstrates:**
- **RAG (Retrieval-Augmented Generation)** — vector search grounds the LLM in real recipe data, reducing hallucination
- **Semantic embeddings** — queries match by meaning, not keyword overlap ("citrus herb chicken" matches "lemon garlic chicken")
- **Dietary adaptation** — LLM rewrites ingredients and instructions to constraints without hardcoded rules

---

## Database Schema

Five tables in Supabase:

| Table | Purpose |
|---|---|
| `recipes` | Base recipe data + `embedding vector(384)` column |
| `ingredients` | Canonical ingredient list with allergen/dietary flags |
| `recipe_ingredients` | Join table — quantity, unit, prep notes per recipe |
| `adaptations` | Cached LLM adaptations with GIN-indexed `constraint_tags` — reused on future identical requests |
| `substitutions` | Ingredient swap suggestions for dietary modifications |

**Production table:** `public_recipes` — ~5,300 recipes seeded from RecipeNLG dataset. RLS enabled with public SELECT policy.

**Key SQL function:**
```sql
create or replace function match_recipes(
  query_embedding vector(384),
  match_threshold float default 0.5,
  match_count     int   default 5
)
returns table (id uuid, title text, similarity float)
language sql as $$
  select id, title, 1 - (embedding <=> query_embedding) as similarity
  from recipes
  where 1 - (embedding <=> query_embedding) > match_threshold
  order by embedding <=> query_embedding
  limit match_count;
$$;
```

---

## App Structure

```
app/
  _layout.tsx              ← Root Stack navigator, SafeAreaProvider
  (tabs)/
    _layout.tsx            ← Bottom tab bar (5 visible tabs)
    index.tsx              ← Home
    explore.tsx            ← Live Supabase search + RecipeCard grid
    saved.tsx
    shopping.tsx
    profile.tsx
    popular.tsx            ← Hidden from tab bar (href: null pattern)
    quick.tsx
    recommended.tsx
    surprise.tsx
  recipe/
    [id].tsx               ← Dynamic route — recipe detail screen
components/
  AppHeader.tsx            ← Shared gradient header (yellow→red), search bar
  RecipeCard.tsx           ← Card component with lazy Unsplash image load
lib/
  supabase.js              ← Supabase client, SecureStore adapter, AppState refresh
supabase/
  functions/               ← Edge Functions: chef (Groq), embed (gte-small), recipe-image (Unsplash)
```

---

## Data Pipeline

Recipes sourced from the [RecipeNLG dataset](https://recipenlg.cs.put.poznan.pl/) and cleaned via Python in Google Colab before upload:

- Null handling and column normalization
- Fuzzy deduplication using `rapidfuzz`
- Schema mapping to match Supabase table structure
- Batched upload to Supabase with error logging
- Result: ~5,300 clean recipes in `public_recipes`

---

## Getting Started

### Prerequisites

- Node.js 18+
- Expo CLI (`npm install -g expo-cli`)
- Expo Go app on Android or iOS
- Supabase account (free tier)
- Groq API key (free tier — [console.groq.com](https://console.groq.com))

### Setup

```bash
git clone https://github.com/YOUR_USERNAME/FlavorFinder.git
cd FlavorFinder
npm install
```

Create a `.env` file in the project root:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your_publishable_key_here
```

> **Note:** Supabase uses publishable keys (anon keys are legacy). Get yours from Supabase dashboard → Settings → API.

Private keys never go in the app's `.env`. Create `supabase/functions/.env` (gitignored):

```env
GROQ_API_KEY=your_groq_key
UNSPLASH_ACCESS_KEY=your_unsplash_access_key
```

Then set the secrets and deploy the Edge Functions:

```bash
supabase link --project-ref your-project-ref
supabase secrets set --env-file supabase/functions/.env
supabase functions deploy chef embed recipe-image --no-verify-jwt
```

Create an `env.d.ts` in the project root to resolve TypeScript squiggles:

```ts
declare namespace NodeJS {
  interface ProcessEnv {
    EXPO_PUBLIC_SUPABASE_URL: string;
    EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: string;
  }
}
```

### Run the app

```bash
npx expo start --clear
```

Scan the QR code with Expo Go on your device.

---

## Key Technical Decisions

**Why Supabase over Firebase?**
pgvector. The entire retrieval system depends on storing embeddings as first-class database columns and running cosine similarity queries against them. Supabase is PostgreSQL — pgvector is a one-line extension install. Firebase has no equivalent.

**Why no separate backend server?**
Supabase covers it. The app uses Supabase's JS SDK directly, and Supabase Edge Functions hold the Groq and Unsplash keys so none ship in the app bundle. No Express/FastAPI layer needed. Self-hosting the model later only changes the `chef` function.

**Why `expo-secure-store` instead of `AsyncStorage`?**
AsyncStorage's native module is null in some Expo Go environments — caused a production crash on device. `expo-secure-store` is first-party Expo, always available, and encrypts tokens at rest. Strictly better for auth session storage.

**Why lazy-fetch images?**
Unsplash free tier is 50 requests/hour. Pre-loading 5,300 recipes upfront would take 100+ hours and flag the account. Lazy-fetch means each image is pulled once on first view and cached permanently in Supabase — zero wasted budget on recipes nobody looks at.

---

## Roadmap

- [x] Supabase schema + pgvector setup
- [x] Embedding pipeline (gte-small in Supabase Edge Functions)
- [x] Vector similarity search (`match_recipes` SQL function)
- [x] LLM recipe adaptation (Groq + GPT-OSS 20B)
- [x] RecipeNLG data pipeline (Python/Pandas/Colab)
- [x] React Native app — bottom tab navigation, AppHeader, Explore screen
- [x] RecipeCard + recipe detail screen
- [x] Lazy Unsplash image pipeline
- [x] Supabase auth client (SecureStore, env vars, AppState refresh)
- [ ] Camera → ingredient detection (vision model)
- [ ] User authentication (Supabase Auth)
- [ ] Saved recipes + shopping list (user-scoped RLS)
- [ ] Self-hosted model via Ollama (replace Groq API calls)
- [ ] App Store & Google Play submission

---

## Why This Project

Most recipe apps are a single LLM call. This one is built around a proper RAG architecture — embeddings, vector search, and LLM adaptation as separate, composable layers. The data pipeline, schema design, and mobile implementation were all built from scratch. The goal is to eventually swap the managed APIs for self-hosted models and ship to both stores.
