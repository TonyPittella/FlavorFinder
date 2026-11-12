# Recipe data pipeline

Cleans one Food.com chunk CSV and loads about 2,300 recipes into `public_recipes`.
Replaces the Colab notebook `Recipe_data_cleaner_V2.ipynb`. A Colab wrapper is a later task.

## Setup (once)

```bash
cd FlavorFinder
python3 -m venv pipeline/.venv
pipeline/.venv/bin/pip install -r pipeline/requirements.txt
```

Keys come from `FlavorFinder/.env` (gitignored): `EXPO_PUBLIC_SUPABASE_URL` and
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are required. If inserts are denied by row-level security,
add `SUPABASE_SECRET_KEY=sb_secret_...` there too. Keys are never printed.

## Run

Create `pipeline/data/raw/` if it does not exist and drop a chunk CSV there (the folder is gitignored), then:

```bash
P=pipeline/.venv/bin/python
$P pipeline/clean_recipes.py --selftest                              # parser checks
$P pipeline/clean_recipes.py pipeline/data/raw/chunk_01.csv --inspect  # look at the raw formats first
$P pipeline/clean_recipes.py pipeline/data/raw/chunk_01.csv            # dry run -> pipeline/data/out/
$P pipeline/clean_recipes.py pipeline/data/raw/chunk_01.csv --check-images
$P pipeline/clean_recipes.py pipeline/data/raw/chunk_01.csv --embed --upload
```

Outputs in `pipeline/data/out/`: `clean.csv` (all kept rows after dedup), `selected.csv` (the rows that
would be uploaded), `rejected.csv` (dropped rows with a reason), `embeddings.jsonl` (vector cache).

Flags: `--limit N` (default 2300), `--source TAG`, `--with-quantities` (prefix ingredients with the quantity
column; off by default because Food.com quantities carry no units), `--no-images` (null `image_url`),
`--force` (upload even if rows with this source exist).

## What it does

1. Parses the R-vector list columns (`c("a", "b")`, `character(0)`, `NA`).
2. Rejects rows with no title, fewer than 2 steps, fewer than 2 ingredients, over 24 h total time,
   or a non-food category.
3. Titles: strips filler ("World's Best", "Greatest"), title-cases, then fixes `'S` to `'s` and acronyms.
4. `total_time` = TotalTime, else Prep + Cook, in minutes (real ISO 8601 parsing, so `PT1H30M` is 90).
5. `cuisine_type` from `Keywords` (cuisine whitelist), else `RecipeCategory`. `dietary_flags` from `Keywords`.
6. `difficulty` easy / medium / hard (lowercase, the column has a check constraint) from technique keywords, step count, time and ingredient count.
7. Dedup: exact title, word-order fingerprint, then fuzzy (token sort ratio >= 90) within first-word blocks.
8. `data_quality_score` = completeness; rank = score + Bayesian rating. Selection is spread across categories.
9. Embeds `title + cuisine + flags + keywords + ingredient names + description` through the `embed`
   Edge Function (gte-small, 384 dims). Uploads via PostgREST in batches of 200.
