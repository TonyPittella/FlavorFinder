# 🍳 FlavorFinder

A native Android/iOS recipe app powered by a RAG (Retrieval-Augmented Generation) pipeline. Describe what's in your fridge or what you're craving, and the app finds the closest real recipes, then uses an LLM to talk you through them or adapt one to your preferences.

Built as a portfolio project to demonstrate applied AI/ML, data engineering, and full-stack native mobile development.

---

## What It Does

- 💬 **AI chef chat**: ask for a dish, list what's in your fridge, or describe a mood, and the chef works out what you want
- 🔍 **Hybrid search**: a fast title and cuisine match first, then semantic vector search that matches by *meaning* when keywords miss
- 🤖 **Recipe adaptation**: the LLM rewrites a matched recipe to keep your dietary preferences in mind, such as vegetarian or vegan. It does not check for allergens, so always read the ingredients yourself
- 📱 **Native mobile UI**: bottom tab navigation, shared gradient header, live Explore screen and recipe detail pages
- 🖼️ **Recipe images**: photos come with the recipe data, with a lazy fallback fetched on first view and cached
- 💾 **2,300 real recipes**: from the Food.com recipe dataset, cleaned, scored and embedded by a Python pipeline

---

## Tech Stack

| Layer | Technology |
|---|---|
| Frontend | Expo SDK 54 (React Native, React 19, New Architecture), iOS & Android |
| Navigation | Expo Router (file-based, typed routes) |
| Database | Supabase: PostgreSQL + pgvector |
| Embeddings | `gte-small` (384-dim) |
| LLM | Groq API, `openai/gpt-oss-20b` |
| Data pipeline | Python, pandas |
| Images | Food.com image URLs, Unsplash fallback |

---

## AI/ML Architecture

```
User message ("I have chicken and lemon, something quick")
         ↓
LLM classifies the request (search, fridge, mood, modify or chat)
         ↓
Keyword match on title/cuisine → if nothing, embed with gte-small
         ↓  (384-dimension vector)
pgvector cosine similarity search over the recipe table
         ↓  (top matching recipes)
Matches + conversation → Groq (GPT-OSS 20B)
         ↓
Chef reply + real recipe cards, or an adapted recipe
```

**This demonstrates:**
- **RAG**: retrieval grounds the LLM in real recipe data, and the cards shown come from the database, not from the LLM's text
- **Semantic embeddings**: queries match by meaning, not only by keyword overlap
- **Recipe adaptation**: the LLM rewrites ingredients and steps to the user's request, without hardcoded rules

---

## App Structure

```
app/
  _layout.tsx              ← Root Stack navigator
  (tabs)/
    _layout.tsx            ← Bottom tab bar
    index.tsx              ← Home
    explore.tsx            ← Recipe search + RecipeCard grid
    flAIvor.tsx            ← AI chef chat
    saved.tsx
    shopping.tsx
    profile.tsx
    popular.tsx            ← Reached from Home tiles, hidden from the tab bar
    quick.tsx
    recommended.tsx
    surprise.tsx
  recipe/
    [id].tsx               ← Recipe detail screen
components/
  AppHeader.tsx            ← Shared gradient header and search bar
  RecipeCard.tsx           ← Recipe card with lazy image loading
lib/                       ← Supabase client, chat and search helpers
pipeline/                  ← Python data cleaning and loading pipeline
```

---

## Data Pipeline

Recipes come from the Food.com recipe dataset. `pipeline/clean_recipes.py` turns a raw chunk into app-ready rows:

- Parses list columns and cleans titles
- Derives total time, difficulty, cuisine and dietary flags
- Removes duplicates and scores each recipe for data quality
- Picks a set spread across categories
- Embeds each recipe and loads it into Supabase

Ingredients are stored as names only for now, because the Food.com quantities have no units.

It runs as a dry run by default and writes its output locally for review. See `pipeline/README.md` for setup.

---

## Getting Started

### Prerequisites

- Node.js 20.19 or newer
- Expo Go app on Android or iOS
- A Supabase backend with the recipe data. It is not included in this repo, so a fresh clone won't load recipes on its own

### Setup

```bash
git clone https://github.com/TonyPittella/FlavorFinder.git
cd FlavorFinder
npm install
```

### Run the app

```bash
npx expo start --clear
```

Scan the QR code with Expo Go on your device.

---

## Roadmap

- [x] Supabase + pgvector setup
- [x] Semantic embeddings (gte-small)
- [x] Vector similarity search with keyword-first hybrid search
- [x] AI chef chat and recipe adaptation (Groq + GPT-OSS 20B)
- [x] Food.com data pipeline (2,300 recipes loaded)
- [x] Bottom tab navigation, AppHeader, Explore screen
- [x] RecipeCard + recipe detail screen
- [x] Recipe images from Food.com (the Unsplash fallback is built but not yet tested)
- [ ] Sign-in (Supabase Auth)
- [ ] Saved recipes and shopping list tied to your account
- [ ] Popular, Surprise and personalized Recommended screens
- [ ] Semantic search on the Explore screen
- [ ] Ingredient amounts
- [ ] Load more Food.com chunks
- [ ] Camera → ingredient detection (vision model)
- [ ] Self-hosted model via Ollama (replace Groq API calls)
- [ ] App Store & Google Play submission

---

## Why This Project

FlavorFinder is built around a RAG architecture, with embeddings, vector search, and LLM generation as separate, composable layers. The data pipeline, schema design, and mobile implementation were all built from scratch. The goal is to eventually swap the managed APIs for self-hosted models and ship to both stores.
