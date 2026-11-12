#!/usr/bin/env python3
"""
FlavorFinder recipe cleaner.

Turns one Food.com chunk CSV into rows for the `public_recipes` table:
parse the R-vector list columns, clean titles, derive times / difficulty /
cuisine / dietary flags, dedupe, score, pick the best N, embed through the
`embed` Edge Function and (only with --upload) insert into Supabase.

Dry run is the default. Nothing touches Supabase unless --embed or --upload
is passed. Keys are read from FlavorFinder/.env and are never printed.

    python pipeline/clean_recipes.py pipeline/data/raw/chunk_01.csv --inspect
    python pipeline/clean_recipes.py pipeline/data/raw/chunk_01.csv
    python pipeline/clean_recipes.py pipeline/data/raw/chunk_01.csv --embed --upload
"""

from __future__ import annotations

import argparse
import hashlib
import html
import json
import math
import re
import sys
import time
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import requests
from dotenv import dotenv_values
from rapidfuzz import fuzz, process

# ─── Paths and config ────────────────────────────────────────────────────────

PIPELINE_DIR = Path(__file__).resolve().parent
REPO_DIR = PIPELINE_DIR.parent
OUT_DIR = PIPELINE_DIR / "data" / "out"
ENV_FILE = REPO_DIR / ".env"

DEFAULT_LIMIT = 2300
MAX_TOTAL_MINUTES = 24 * 60
EMBED_MAX_CHARS = 2000
EMBED_WORKERS = 4
UPLOAD_BATCH = 200
FUZZY_CUTOFF = 90

# Food.com column names -> ours. Anything not listed is ignored.
COLUMN_MAP = {
    "Name": "title",
    "RecipeInstructions": "instructions_raw",
    "RecipeIngredientParts": "ingredient_parts_raw",
    "RecipeIngredientQuantities": "ingredient_qty_raw",
    "RecipeCategory": "category",
    "Keywords": "keywords_raw",
    "Description": "description_raw",
    "Images": "images_raw",
    "PrepTime": "prep_iso",
    "CookTime": "cook_iso",
    "TotalTime": "total_iso",
    "RecipeServings": "servings_raw",
    "RecipeYield": "yield_raw",
    "AggregatedRating": "rating",
    "ReviewCount": "review_count",
    "RecipeId": "source_id",
}

# Judgement words that add clutter and nothing else. Recipes are kept, only
# the words go (decision 2026-11-11). Order matters: longer phrases first.
FILLER_PHRASES = [
    r"world'?s (?:very )?best", r"the best ever", r"best ever", r"the (?:very )?best",
    r"(?:very )?best", r"the greatest", r"greatest", r"award[- ]winning", r"to die for",
    r"the ultimate", r"ultimate", r"the perfect", r"perfect", r"famous", r"amazing",
    r"awesome", r"delicious", r"yummy", r"fabulous", r"killer", r"incredible",
    r"the most wonderful", r"wonderful", r"absolutely", r"really good", r"great",
    r"fantastic", r"out of this world", r"melt[- ]in[- ]your[- ]mouth", r"ever",
    r"my favorite", r"my favourite", r"favorite", r"favourite",
]
FILLER_RE = re.compile(r"\b(?:" + "|".join(FILLER_PHRASES) + r")\b", re.IGNORECASE)
TRAILING_JUNK_RE = re.compile(
    r"(\s*[-–(]\s*(?:oamc|ww|weight watchers|low fat|lite|lowfat)\s*\)?\s*$)|(\s*#\s*\d+\s*$)|(\s+recipe\s*$)",
    re.IGNORECASE,
)
SMALL_WORDS = {"a", "an", "the", "and", "or", "of", "with", "in", "on", "for", "to", "from", "at", "by", "n", "&"}
ACRONYMS = {"&": "&", "bbq": "BBQ", "blt": "BLT", "pb&j": "PB&J", "pb": "PB", "ww": "WW", "ii": "II", "iii": "III", "xo": "XO"}

# Words that don't identify a dish; skipped when choosing a dedup block key.
BLOCK_STOPWORDS = SMALL_WORDS | {
    "easy", "simple", "quick", "fast", "basic", "classic", "homemade", "old", "fashioned",
    "healthy", "light", "low", "fat", "skinny", "clean", "fresh", "creamy", "crispy", "cheesy",
    "spicy", "sweet", "hot", "grilled", "baked", "roasted", "fried", "slow", "cooker", "crock",
    "pot", "my", "moms", "mom", "grandmas", "grandma", "dads", "dad", "traditional",
    "authentic", "original", "new", "mini", "vegan", "vegetarian", "keto", "gluten", "free",
    "style", "summer", "winter", "holiday", "christmas", "thanksgiving",
}

# Keywords -> cuisine_type. Checked in order; first hit wins.
CUISINES = [
    "Italian", "Mexican", "Chinese", "Thai", "Indian", "Japanese", "French", "Greek", "Spanish",
    "German", "Korean", "Vietnamese", "Lebanese", "Turkish", "Moroccan", "Ethiopian", "Egyptian",
    "Caribbean", "Cajun", "Creole", "Tex Mex", "Southwestern U.S.", "Southern U.S.", "Hawaiian",
    "Cuban", "Brazilian", "Peruvian", "Filipino", "Indonesian", "Malaysian", "Pakistani",
    "Nepalese", "Polish", "Hungarian", "Russian", "Scandinavian", "Swedish", "Norwegian", "Danish",
    "Dutch", "Belgian", "Swiss", "Austrian", "Portuguese", "Irish", "Scottish", "Welsh", "English",
    "Australian", "New Zealand", "Canadian", "Native American", "Middle Eastern", "Mediterranean",
    "African", "South African", "Asian", "European", "Pennsylvania Dutch", "Soul Food",
    "South American", "Czech", "Finnish", "Puerto Rican", "Colombian", "Costa Rican", "Polynesian",
    "Cantonese", "Szechuan", "Southwest Asia (middle East)",
]
CUISINE_LOOKUP = {c.lower(): c for c in CUISINES}
CUISINE_LOOKUP.update({"southwest asia (middle east)": "Middle Eastern", "cantonese": "Chinese", "szechuan": "Chinese",
                       "southwestern u.s.": "Southwestern", "southern u.s.": "Southern"})

# RecipeCategory values that are tags, not dishes. Never used as a cuisine_type fallback.
TAG_CATEGORIES = {
    "< 15 mins", "< 30 mins", "< 60 mins", "< 4 hours", "weeknight", "easy", "healthy", "low protein",
    "very low carbs", "low cholesterol", "high protein", "high in...", "free of...", "kid friendly",
    "toddler friendly", "potluck", "for large groups", "oven", "microwave", "no cook", "refrigerator",
    "freezer", "canning", "broil/grill", "stir fry", "pressure cooker", "summer", "winter", "spring",
    "christmas", "thanksgiving", "halloween", "hanukkah", "ramadan", "st. patrick's day", "camping",
    "roast", "savory", "sweet", "spicy", "inexpensive", "small appliance", "bread machine", "mixer",
    "dehydrator", "steam", "beginner cook", "lactose free", "vegan", "kosher", "high fiber", "no shell fish",
}

# Keywords -> dietary_flags. Food.com vocabulary; tune after --inspect.
DIETARY_MAP = {
    "vegan": "Vegan", "vegetarian": "Vegetarian", "lactose free": "Dairy Free", "dairy free": "Dairy Free",
    "egg free": "Egg Free", "gluten free": "Gluten Free", "kosher": "Kosher",
    "halal": "Halal", "no shell fish": "Shellfish Free", "very low carbs": "Low Carb", "low carb": "Low Carb",
    "low cholesterol": "Low Cholesterol", "high protein": "High Protein",
    "high fiber": "High Fiber", "healthy": "Healthy", "nut free": "Nut Free", "low fat": "Low Fat",
    "low sodium": "Low Sodium", "sugar free": "Sugar Free", "diabetic friendly": "Diabetic Friendly",
}

# Techniques that trip up new cooks. +2 each, capped at 4. Word boundaries so
# "poach" does not match "approach".
HARD_TECHNIQUES = [
    r"poach(?:ed|ing)?", r"temper(?:ed|ing)?\b(?! tantrum)", r"souffl[eé]s?", r"emulsif(?:y|ied|ying)",
    r"deep[- ]fr(?:y|ied|ying)", r"knead(?:ed|ing)?", r"proof(?:ed|ing)?\b", r"let (?:it |the dough )?rise",
    r"caramel(?:ize|ized|izing|ise|ised)", r"flamb[eé]e?d?", r"fillet(?:ed|ing)?\b", r"julienne[d]?",
    r"puff pastry", r"laminat(?:e|ed|ing)", r"meringue", r"custard", r"candy thermometer",
    r"soft[- ]ball stage", r"hard[- ]crack", r"hollandaise", r"b[eé]arnaise", r"beurre blanc",
    r"clarif(?:y|ied) butter", r"spun sugar", r"pipe (?:the|a|rosettes)", r"piping bag", r"water bath",
    r"bain[- ]marie", r"sous[- ]vide", r"pressure cook", r"canning", r"sterili[sz]e", r"debone[d]?",
    r"butterfl(?:y|ied)", r"spatchcock", r"truss(?:ed)?", r"smoke(?:d)? (?:for|over|at) \d", r"cure[d]? (?:for|in)",
    r"ferment(?:ed|ing)?", r"risotto", r"fold (?:in|the) (?:egg )?whites", r"stiff peaks",
]
HARD_RE = re.compile(r"\b(?:" + "|".join(HARD_TECHNIQUES) + r")\b", re.IGNORECASE)

# Non-food categories to drop outright. Food.com has a few.
EXCLUDE_CATEGORIES = {"household cleaner", "homeopathy/remedies", "pet food", "bath/beauty"}

QUALITY_WEIGHTS = {
    "has_description": 0.15, "has_image": 0.15, "has_cuisine": 0.10, "has_keywords": 0.10,
    "has_servings": 0.10, "has_time": 0.10, "enough_ingredients": 0.15, "enough_steps": 0.15,
}
BAYES_M = 10  # reviews of prior weight for the Bayesian rating


# ─── Parsers ─────────────────────────────────────────────────────────────────

_R_TOKEN = re.compile(r'"((?:[^"\\]|\\.)*)"|\b(NA)\b')


def is_null(v) -> bool:
    if v is None:
        return True
    if isinstance(v, (list, tuple, dict, np.ndarray)):
        return False
    try:
        return bool(pd.isna(v))
    except (TypeError, ValueError):
        return False


def parse_r_vector(value, keep_na: bool = False) -> list:
    """Parse an R `c("a", "b", NA)` string into a list of str (None for NA when keep_na).

    Also accepts `character(0)`, a bare quoted string, a JSON list, or a bare string.
    """
    if is_null(value):
        return []
    s = html.unescape(str(value)).strip()
    if s in ("", "character(0)", "NA", "NULL", "[]"):
        return []
    if s.startswith("c(") and s.endswith(")"):
        out = []
        for m in _R_TOKEN.finditer(s[2:-1]):
            if m.group(2) is not None:
                if keep_na:
                    out.append(None)
                continue
            item = m.group(1).replace('\\"', '"').replace("\\\\", "\\").strip()
            if item or keep_na:
                out.append(item if item else None)
        return out
    if s.startswith("[") and s.endswith("]"):
        try:
            data = json.loads(s)
            if isinstance(data, list):
                return [str(x).strip() for x in data if not is_null(x) and str(x).strip()]
        except (json.JSONDecodeError, ValueError):
            pass
    if len(s) >= 2 and s[0] == '"' and s[-1] == '"':
        inner = s[1:-1].replace('\\"', '"').strip()
        return [inner] if inner else []
    return [s]


_ISO_DURATION = re.compile(
    r"^P(?:(?P<d>\d+)D)?(?:T(?:(?P<h>\d+)H)?(?:(?P<m>\d+)M)?(?:(?P<s>\d+)S)?)?$", re.IGNORECASE
)


def parse_minutes(value) -> int | None:
    """ISO 8601 duration (PT1H30M) or loose text (1 hr 30 min) to whole minutes."""
    if is_null(value):
        return None
    s = str(value).strip()
    if not s or s.upper() in ("NA", "PT0S", "PT0M"):
        return None
    m = _ISO_DURATION.match(s)
    if m:
        d, h, mi, sec = (int(m.group(k) or 0) for k in ("d", "h", "m", "s"))
        total = d * 1440 + h * 60 + mi + (1 if sec >= 30 else 0)
        return total or None
    low = s.lower()
    if low.isdigit():
        return int(low) or None
    hours = re.search(r"(\d+)\s*(?:hr|hour)", low)
    mins = re.search(r"(\d+)\s*min", low)
    if hours or mins:
        total = (int(hours.group(1)) * 60 if hours else 0) + (int(mins.group(1)) if mins else 0)
        return total or None
    return None


def clean_title(raw) -> str | None:
    if is_null(raw):
        return None
    t = re.sub(r"\s+", " ", html.unescape(str(raw))).strip()
    t = TRAILING_JUNK_RE.sub("", t).strip()
    t = FILLER_RE.sub(" ", t)
    t = re.sub(r"\s+", " ", t).strip(" -–,:!")
    t = re.sub(r"\(\s*\)", "", t).strip()
    if len(t) < 3:
        return None
    # Smart title case. str.title() breaks possessives ("Bob'S") and acronyms,
    # so fix those after casing, never before.
    words = t.title().split(" ")
    fixed = []
    for i, w in enumerate(words):
        lw = w.lower()
        if lw in ACRONYMS:
            w = ACRONYMS[lw]
        elif i > 0 and lw in SMALL_WORDS:
            w = lw
        fixed.append(w)
    t = " ".join(fixed)
    t = re.sub(r"(\w)'(S|T|Ll|Re|Ve|D|M)\b", lambda m: m.group(1) + "'" + m.group(2).lower(), t)
    t = t[0].upper() + t[1:]
    return t


def clean_steps(raw) -> list[str]:
    steps = []
    for s in parse_r_vector(raw):
        s = re.sub(r"^\s*(?:step\s*)?\d+\s*[.):\-]\s*", "", s, flags=re.IGNORECASE)
        s = re.sub(r"\s+", " ", s).strip()
        if len(s) > 1:
            steps.append(s)
    return steps


_QTY_OK = re.compile(r"^[\d\s/.\-–½⅓¼¾⅔⅛]+$")


def clean_ingredients(parts_raw, qty_raw, with_quantities: bool) -> list[str]:
    parts = parse_r_vector(parts_raw)
    if not with_quantities:
        return [p for p in (re.sub(r"\s+", " ", p).strip() for p in parts) if p]
    qtys = parse_r_vector(qty_raw, keep_na=True)
    out = []
    for i, p in enumerate(parts):
        p = re.sub(r"\s+", " ", p).strip()
        if not p:
            continue
        q = qtys[i] if i < len(qtys) else None
        if q and _QTY_OK.match(q):
            out.append(f"{q.strip()} {p}")
        else:
            out.append(p)
    return out


def derive_cuisine(keywords: list[str], category) -> str | None:
    for k in keywords:
        hit = CUISINE_LOOKUP.get(k.strip().lower())
        if hit:
            return hit
    if is_null(category):
        return None
    c = re.sub(r"\s+", " ", str(category)).strip()
    if not c or c.lower() in TAG_CATEGORIES:
        return None
    return CUISINE_LOOKUP.get(c.lower(), c)


def derive_dietary(keywords: list[str], category=None) -> list[str]:
    flags = []
    for k in list(keywords) + ([] if is_null(category) else [str(category)]):
        f = DIETARY_MAP.get(k.strip().lower())
        if f and f not in flags:
            flags.append(f)
    return flags


def derive_difficulty(steps: list[str], total_min: int | None, n_ingredients: int,
                      keywords: list[str] = ()) -> str:
    text = " ".join(steps)
    points = min(4, 2 * len(set(m.group(0).lower() for m in HARD_RE.finditer(text))))
    if any(k.strip().lower() in ("beginner cook", "easy") for k in keywords):
        points -= 1
    n = len(steps)
    points += 2 if n > 20 else (1 if n > 12 else 0)
    if total_min:
        points += 2 if total_min > 180 else (1 if total_min > 90 else 0)
    if n_ingredients > 15:
        points += 1
    # lowercase: public_recipes has a check constraint on this column and the app compares case-insensitively
    return "easy" if points <= 1 else ("medium" if points <= 3 else "hard")


def clean_description(raw) -> str | None:
    if is_null(raw):
        return None
    d = re.sub(r"\s+", " ", html.unescape(str(raw))).strip()
    if len(d.split()) < 4:
        return None
    return d[:1000]


_URL = re.compile(r"https?://\S+")


def first_image(raw) -> str | None:
    for item in parse_r_vector(raw):
        m = _URL.search(item)
        if m:
            return m.group(0).strip('"\\ ')
    return None


def parse_servings(servings_raw, yield_raw) -> int | None:
    """RecipeServings when present; else the RecipeYield count, but only if it is 2+ ("1 cake" is not 1 serving)."""
    for v, minimum in ((servings_raw, 1), (yield_raw, 2)):
        if is_null(v):
            continue
        m = re.search(r"\d+", str(v))
        if m:
            n = int(m.group(0))
            if minimum <= n <= 50:
                return n
    return None


def normalize_for_dedup(title: str) -> str:
    t = title.lower()
    t = re.sub(r"'s\b", "", t)
    t = re.sub(r"[^a-z0-9\s]", " ", t)
    return re.sub(r"\s+", " ", t).strip()


def dish_key(norm_title: str) -> str:
    """Title with descriptive words removed: 'easy classic chicken soup' -> 'chicken soup'."""
    words = [w for w in norm_title.split() if w not in BLOCK_STOPWORDS]
    return " ".join(words) if words else norm_title


def block_key(norm_title: str) -> str:
    for w in norm_title.split():
        if w not in BLOCK_STOPWORDS and len(w) > 2:
            return w
    return norm_title.split()[0] if norm_title else "?"


# ─── Stages ──────────────────────────────────────────────────────────────────

def load(path: Path) -> pd.DataFrame:
    df = pd.read_csv(path, low_memory=False)
    print(f"Loaded {path.name}: {len(df):,} rows x {df.shape[1]} columns")
    missing = [c for c in ("Name", "RecipeInstructions", "RecipeIngredientParts") if c not in df.columns]
    if missing:
        sys.exit(f"Not a Food.com export, missing columns: {missing}. Found: {list(df.columns)}")
    return df.rename(columns=COLUMN_MAP)


def inspect(df: pd.DataFrame) -> None:
    print("\n=== NULL % BY COLUMN ===")
    print((df.isnull().mean() * 100).round(2).sort_values(ascending=False).to_string())
    for col in ("instructions_raw", "ingredient_parts_raw", "ingredient_qty_raw", "images_raw",
                "keywords_raw", "prep_iso", "cook_iso", "total_iso", "servings_raw", "yield_raw"):
        if col not in df.columns:
            continue
        print(f"\n=== {col}: 5 samples ===")
        for v in df[col].dropna().sample(min(5, df[col].notna().sum()), random_state=1):
            print("  ", str(v)[:300])
    print("\n=== list format shapes (first 2 chars of instructions_raw) ===")
    print(df["instructions_raw"].dropna().astype(str).str[:2].value_counts().head(10).to_string())
    if "keywords_raw" in df.columns:
        kw = Counter(k for v in df["keywords_raw"] for k in parse_r_vector(v))
        print(f"\n=== top 80 Keywords ({len(kw)} distinct) ===")
        for k, n in kw.most_common(80):
            print(f"  {n:6}  {k}")
        unknown_cuisine_like = [k for k in kw if k.lower() not in CUISINE_LOOKUP and k.lower() not in DIETARY_MAP]
        print(f"  ({len(unknown_cuisine_like)} keywords not in cuisine/dietary maps)")
    if "category" in df.columns:
        print("\n=== top 60 RecipeCategory ===")
        print(df["category"].value_counts().head(60).to_string())
    if "ingredient_qty_raw" in df.columns:
        sample = df.dropna(subset=["ingredient_qty_raw"]).head(2000)
        has_unit = sum(
            1 for v in sample["ingredient_qty_raw"]
            for q in parse_r_vector(v) if q and not _QTY_OK.match(q)
        )
        print(f"\n=== quantities with non-numeric text (units?) in first 2000 rows: {has_unit} ===")


def clean(df: pd.DataFrame, source: str, with_quantities: bool) -> tuple[pd.DataFrame, pd.DataFrame]:
    rows, rejected = [], []
    for rec in df.to_dict(orient="records"):
        reason = None
        title = clean_title(rec.get("title"))
        steps = clean_steps(rec.get("instructions_raw"))
        ingredients = clean_ingredients(rec.get("ingredient_parts_raw"), rec.get("ingredient_qty_raw"), with_quantities)
        category = rec.get("category")
        total = parse_minutes(rec.get("total_iso"))
        if total is None:
            p, c = parse_minutes(rec.get("prep_iso")), parse_minutes(rec.get("cook_iso"))
            total = (p or 0) + (c or 0) or None
        if not title:
            reason = "missing_title"
        elif len(steps) < 2:
            reason = "too_few_steps"
        elif len(ingredients) < 2:
            reason = "too_few_ingredients"
        elif total and total > MAX_TOTAL_MINUTES:
            reason = "total_time_over_24h"
        elif (not is_null(category) and str(category).strip().lower() in EXCLUDE_CATEGORIES) or any(
                k.strip().lower() in EXCLUDE_CATEGORIES for k in parse_r_vector(rec.get("keywords_raw"))):
            reason = "excluded_category"
        if reason:
            rejected.append({"source_id": rec.get("source_id"), "title": rec.get("title"), "reason": reason})
            continue
        keywords = parse_r_vector(rec.get("keywords_raw"))
        rating = rec.get("rating")
        reviews = rec.get("review_count")
        row = {
            "source_id": rec.get("source_id"),
            "title": title,
            "instructions": steps,
            "ingredients": ingredients,
            "cuisine_type": derive_cuisine(keywords, category),
            "category": None if is_null(category) else str(category).strip(),
            "keywords": keywords,
            "dietary_flags": derive_dietary(keywords, category),
            "total_time": total,
            "servings": parse_servings(rec.get("servings_raw"), rec.get("yield_raw")),
            "description": clean_description(rec.get("description_raw")),
            "image_url": first_image(rec.get("images_raw")),
            "difficulty": derive_difficulty(steps, total, len(ingredients), keywords),
            "rating": None if is_null(rating) else float(rating),
            "review_count": 0 if is_null(reviews) else int(reviews),
            "source": source,
        }
        rows.append(row)
    out = pd.DataFrame(rows)
    rej = pd.DataFrame(rejected, columns=["source_id", "title", "reason"])
    print(f"Cleaned: {len(out):,} kept, {len(rej):,} rejected")
    if len(rej):
        print(rej["reason"].value_counts().to_string())
    return out, rej


def score(df: pd.DataFrame) -> pd.DataFrame:
    df = df.copy()
    checks = {
        "has_description": df["description"].notna(),
        "has_image": df["image_url"].notna(),
        "has_cuisine": df["cuisine_type"].notna(),
        "has_keywords": df["keywords"].map(len) > 0,
        "has_servings": df["servings"].notna(),
        "has_time": df["total_time"].notna(),
        "enough_ingredients": df["ingredients"].map(len) >= 4,
        "enough_steps": df["instructions"].map(len) >= 3,
    }
    df["data_quality_score"] = sum(checks[k].astype(float) * w for k, w in QUALITY_WEIGHTS.items()).round(2)
    rated = df["rating"].notna() & (df["review_count"] > 0)
    prior = float(df.loc[rated, "rating"].mean()) if rated.any() else 4.0
    n = df["review_count"].fillna(0)
    r = df["rating"].fillna(prior)
    df["bayes_rating"] = (n * r + BAYES_M * prior) / (n + BAYES_M)
    df["rank"] = df["data_quality_score"] + df["bayes_rating"] / 5.0
    return df


def dedupe(df: pd.DataFrame, keep_variants: bool = False) -> pd.DataFrame:
    """Exact, word-order and fuzzy title dedup. Keeps the best-ranked row of each group.

    The fuzzy pass compares titles with descriptive words removed, so "Easy Lasagna",
    "Classic Lasagna" and "Lasagna" collapse to the best-ranked one. --keep-variants
    compares full titles instead and keeps them all.
    """
    df = df.sort_values("rank", ascending=False).reset_index(drop=True)
    df["_norm"] = df["title"].map(normalize_for_dedup)
    before = len(df)
    df = df.drop_duplicates("_norm")
    exact = before - len(df)
    df["_fp"] = df["_norm"].map(lambda s: " ".join(sorted(s.split())))
    df = df.drop_duplicates("_fp")
    fp = before - exact - len(df)
    df = df.reset_index(drop=True)

    df["_key"] = df["_norm"] if keep_variants else df["_norm"].map(dish_key)
    blocks: dict[str, list[int]] = defaultdict(list)
    for i, norm in enumerate(df["_norm"]):
        blocks[block_key(norm)].append(i)
    drop = set()
    for idxs in blocks.values():
        if len(idxs) < 2:
            continue
        titles = [df.at[i, "_key"] for i in idxs]  # already in rank order
        sim = process.cdist(titles, titles, scorer=fuzz.token_sort_ratio, score_cutoff=FUZZY_CUTOFF, workers=-1)
        for a in range(len(idxs)):
            if idxs[a] in drop:
                continue
            for b in np.nonzero(sim[a, a + 1:])[0]:
                drop.add(idxs[a + 1 + int(b)])
    df = df.drop(index=list(drop)).drop(columns=["_norm", "_fp", "_key"]).reset_index(drop=True)
    print(f"Dedup: {exact:,} exact, {fp:,} word-order, {len(drop):,} fuzzy (>= {FUZZY_CUTOFF}) removed; {len(df):,} left")
    return df


def select(df: pd.DataFrame, limit: int) -> pd.DataFrame:
    """Pick `limit` rows: per-category quota proportional to sqrt(category size), then fill by rank."""
    if len(df) <= limit:
        return df
    df = df.sort_values("rank", ascending=False)
    cat = df["category"].fillna("Uncategorized")
    sizes = cat.value_counts()
    weights = np.sqrt(sizes)
    quota = (weights / weights.sum() * limit).apply(np.floor).astype(int).clip(lower=1)
    picked = []
    for c, q in quota.items():
        picked.extend(df[cat == c].head(int(q)).index.tolist())
    picked_set = set(picked)
    remaining = [i for i in df.index if i not in picked_set]
    picked.extend(remaining[: max(0, limit - len(picked))])
    out = df.loc[picked].sort_values("rank", ascending=False).head(limit).reset_index(drop=True)
    print(f"Selected {len(out):,} of {len(df):,} ({out['category'].nunique()} categories)")
    return out


def summarize(df: pd.DataFrame) -> None:
    print("\n=== SELECTED: summary ===")
    print("difficulty:", df["difficulty"].value_counts().to_dict())
    print("cuisine_type top 15:", df["cuisine_type"].value_counts().head(15).to_dict())
    print("dietary_flags top 10:", Counter(f for fl in df["dietary_flags"] for f in fl).most_common(10))
    print("total_time: null=%d, <=30=%d, 31-60=%d, >60=%d" % (
        df["total_time"].isna().sum(), (df["total_time"] <= 30).sum(),
        ((df["total_time"] > 30) & (df["total_time"] <= 60)).sum(), (df["total_time"] > 60).sum()))
    print("servings null:", int(df["servings"].isna().sum()), "| description null:", int(df["description"].isna().sum()),
          "| image_url null:", int(df["image_url"].isna().sum()))
    print("quality score:", df["data_quality_score"].describe()[["mean", "min", "max"]].round(2).to_dict())
    print("\nsample rows:")
    for _, r in df.sample(min(5, len(df)), random_state=3).iterrows():
        mins = "?" if pd.isna(r["total_time"]) else int(r["total_time"])
        serv = "?" if pd.isna(r["servings"]) else int(r["servings"])
        print(f"  [{r['difficulty']}] {r['title']}  ({r['cuisine_type']}, {mins} min, {serv} servings)")
        print(f"      ingredients: {r['ingredients'][:6]}{' ...' if len(r['ingredients']) > 6 else ''}")
        print(f"      step 1: {r['instructions'][0][:120]}")


def check_images(df: pd.DataFrame, n: int = 20) -> None:
    urls = df["image_url"].dropna()
    if urls.empty:
        print("No image URLs to check.")
        return
    sample = urls.sample(min(n, len(urls)), random_state=5)
    counts = Counter()
    for u in sample:
        try:
            r = requests.head(u, timeout=10, allow_redirects=True, headers={"User-Agent": "Mozilla/5.0"})
            counts[r.status_code] += 1
        except requests.RequestException as e:
            counts[type(e).__name__] += 1
    print(f"Image HEAD check on {len(sample)} URLs: {dict(counts)}")
    ok = counts.get(200, 0)
    print("Verdict:", "image_url looks usable" if ok >= 0.8 * len(sample) else "most fail; use --no-images on upload")


# ─── Supabase ────────────────────────────────────────────────────────────────

def load_env() -> dict:
    env = dotenv_values(ENV_FILE)
    url = env.get("EXPO_PUBLIC_SUPABASE_URL") or env.get("SUPABASE_URL")
    pub = env.get("EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY") or env.get("SUPABASE_KEY")
    write_key = env.get("SUPABASE_SECRET_KEY") or env.get("SUPABASE_KEY") or pub
    if not url or not pub:
        sys.exit(f"Need EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY in {ENV_FILE}")
    return {"url": url.rstrip("/"), "pub": pub, "write": write_key,
            "write_is_secret": bool(env.get("SUPABASE_SECRET_KEY"))}


def embed_text(row) -> str:
    names = [re.sub(r"^[\d\s/.\-–½⅓¼¾⅔⅛]+", "", i).strip() for i in row["ingredients"]]
    text_or_blank = lambda v: "" if is_null(v) else str(v)
    parts = [row["title"], text_or_blank(row["cuisine_type"]), ", ".join(row["dietary_flags"]),
             ", ".join(row["keywords"][:12]), "Ingredients: " + ", ".join(names),
             text_or_blank(row["description"])[:300]]
    return ". ".join(p for p in parts if p)[:EMBED_MAX_CHARS]


def embed(df: pd.DataFrame, env: dict) -> pd.DataFrame:
    cache_path = OUT_DIR / "embeddings.jsonl"
    cache: dict[str, list[float]] = {}
    if cache_path.exists():
        with cache_path.open() as f:
            for line in f:
                rec = json.loads(line)
                cache[rec["h"]] = rec["v"]
    texts = df.apply(embed_text, axis=1).tolist()
    hashes = [hashlib.sha1(t.encode()).hexdigest() for t in texts]
    todo = [(h, t) for h, t in zip(hashes, texts) if h not in cache]
    print(f"Embedding: {len(df) - len(todo):,} cached, {len(todo):,} to fetch")
    session = requests.Session()
    headers = {"apikey": env["pub"], "Authorization": f"Bearer {env['pub']}", "Content-Type": "application/json"}

    def fetch(item):
        h, text = item
        last = "retries exhausted"
        for attempt in range(5):
            try:
                r = session.post(f"{env['url']}/functions/v1/embed", json={"text": text}, headers=headers, timeout=60)
                if r.status_code == 200:
                    v = r.json().get("embedding")
                    if isinstance(v, list) and len(v) == 384:
                        return h, v
                    return h, {"error": f"bad vector length {len(v) if isinstance(v, list) else 'n/a'}"}
                if r.status_code in (429, 500, 502, 503, 504):
                    time.sleep(2 ** attempt)
                    continue
                return h, {"error": f"HTTP {r.status_code}: {r.text[:120]}"}
            except requests.RequestException as e:
                time.sleep(2 ** attempt)
                last = str(e)
        return h, {"error": f"gave up: {last}"}

    errors = 0
    with cache_path.open("a") as f, ThreadPoolExecutor(EMBED_WORKERS) as pool:
        for i, (h, v) in enumerate(pool.map(fetch, todo), 1):
            if isinstance(v, dict):
                errors += 1
                if errors <= 5:
                    print("  embed error:", v["error"])
                continue
            cache[h] = v
            f.write(json.dumps({"h": h, "v": v}) + "\n")
            if i % 100 == 0:
                print(f"  {i}/{len(todo)} embedded")
    if errors:
        print(f"Embedding finished with {errors} errors; those rows have no vector and will be skipped on upload.")
    df = df.copy()
    df["embedding"] = [cache.get(h) for h in hashes]
    return df


UPLOAD_COLUMNS = ["title", "instructions", "ingredients", "cuisine_type", "total_time", "servings", "source",
                  "embedding", "difficulty", "image_url", "description", "data_quality_score", "dietary_flags"]


def count_rows(env: dict, source: str) -> int:
    r = requests.get(f"{env['url']}/rest/v1/public_recipes", params={"select": "id", "source": f"eq.{source}"},
                     headers={"apikey": env["pub"], "Authorization": f"Bearer {env['pub']}",
                              "Prefer": "count=exact", "Range": "0-0"}, timeout=30)
    cr = r.headers.get("Content-Range", "*/0")
    try:
        return int(cr.split("/")[-1])
    except ValueError:
        return 0


def check_schema(env: dict) -> None:
    """Fail early if public_recipes lacks any column the upload writes (e.g. before a rename has been run)."""
    missing = []
    for col in UPLOAD_COLUMNS:
        r = requests.get(f"{env['url']}/rest/v1/public_recipes", params={"select": col, "limit": 1},
                         headers={"apikey": env["pub"], "Authorization": f"Bearer {env['pub']}"}, timeout=30)
        if r.status_code != 200:
            missing.append(col)
    if missing:
        sys.exit(f"public_recipes is missing columns the upload needs: {missing}. "
                 "If this is total_time, run in the Supabase SQL editor:\n"
                 "  alter table public.public_recipes rename column prep_time to total_time;")
    print("Schema check: all upload columns exist.")


def upload(df: pd.DataFrame, env: dict, source: str, force: bool, no_images: bool) -> None:
    if "embedding" not in df.columns:
        sys.exit("Upload needs embeddings. Pass --embed together with --upload.")
    existing = count_rows(env, source)
    if existing and not force:
        sys.exit(f"public_recipes already has {existing} rows with source={source!r}. Use --force to add more anyway.")
    df = df[df["embedding"].notna()]
    records = []
    for r in df.to_dict(orient="records"):
        rec = {k: r.get(k) for k in UPLOAD_COLUMNS}
        if no_images:
            rec["image_url"] = None
        for k, v in list(rec.items()):
            if isinstance(v, float) and math.isnan(v):
                rec[k] = None
            elif isinstance(v, (np.integer,)):
                rec[k] = int(v)
            elif isinstance(v, (np.floating,)):
                rec[k] = float(v)
        rec["total_time"] = None if rec["total_time"] is None else int(rec["total_time"])
        rec["servings"] = None if rec["servings"] is None else int(rec["servings"])
        records.append(rec)
    headers = {"apikey": env["write"], "Authorization": f"Bearer {env['write']}",
               "Content-Type": "application/json", "Prefer": "return=minimal"}
    print(f"Uploading {len(records):,} rows to public_recipes in batches of {UPLOAD_BATCH} "
          f"(using {'secret' if env['write_is_secret'] else 'publishable'} key)")
    done = 0
    for i in range(0, len(records), UPLOAD_BATCH):
        batch = records[i:i + UPLOAD_BATCH]
        r = requests.post(f"{env['url']}/rest/v1/public_recipes", data=json.dumps(batch), headers=headers, timeout=120)
        if r.status_code in (200, 201):
            done += len(batch)
            print(f"  {done}/{len(records)}")
            continue
        body = r.text[:2000]
        if r.status_code in (401, 403) or "42501" in body:
            sys.exit(f"Insert denied (HTTP {r.status_code}): {body}\n"
                     f"Row-level security blocks this key. Add SUPABASE_SECRET_KEY=<sb_secret_...> to {ENV_FILE} "
                     f"(gitignored) and rerun with --upload. Rows already inserted: {done}.")
        sys.exit(f"Batch starting at row {i} failed (HTTP {r.status_code}): {body}\nRows inserted so far: {done}.")
    print(f"Upload complete: {done} rows. Now {count_rows(env, source)} rows with source={source!r}.")


# ─── Self test ───────────────────────────────────────────────────────────────

def selftest() -> None:
    assert parse_r_vector('c("Drain the tofu.", "Cut tofu into \\"cubes\\".")') == ["Drain the tofu.", 'Cut tofu into "cubes".']
    assert parse_r_vector("character(0)") == []
    assert parse_r_vector('c("1", NA, "2 1/2")', keep_na=True) == ["1", None, "2 1/2"]
    assert parse_r_vector('c("1", NA, "2")') == ["1", "2"]
    assert parse_r_vector('"single step"') == ["single step"]
    assert parse_r_vector('["a", "b"]') == ["a", "b"]
    assert parse_minutes("PT1H30M") == 90
    assert parse_minutes("PT24H45M") == 1485
    assert parse_minutes("PT30M") == 30
    assert parse_minutes("PT2H") == 120
    assert parse_minutes("P1DT2H") == 1560
    assert parse_minutes("1 hr 30 min") == 90
    assert parse_minutes(None) is None
    assert clean_title("Carina'S Tofu-Vegetable Kebabs") == "Carina's Tofu-Vegetable Kebabs"
    assert clean_title("World's Best Chicken Soup") == "Chicken Soup"
    assert clean_title("THE BEST EVER lasagna recipe") == "Lasagna"
    assert clean_title("Bbq Chicken With Rice #2") == "BBQ Chicken with Rice"
    assert clean_title("Grandma's Apple Pie") == "Grandma's Apple Pie"
    assert clean_title("Easy Chicken and Dumplings") == "Easy Chicken and Dumplings"
    assert clean_title("Red Currant &amp; Raspberry Jelly") == "Red Currant & Raspberry Jelly"
    assert parse_r_vector('c("Mac &amp; cheese", "salt")') == ["Mac & cheese", "salt"]
    assert parse_servings(None, "1 cake") is None
    assert parse_servings(None, "12 muffins") == 12
    assert parse_servings(6.0, "1 loaf") == 6
    assert clean_steps('c("1. Boil water.", "Step 2: Add pasta.", "")') == ["Boil water.", "Add pasta."]
    assert clean_ingredients('c("blueberries", "sugar")', 'c("4", NA)', True) == ["4 blueberries", "sugar"]
    assert clean_ingredients('c("blueberries", "sugar")', 'c("4", NA)', False) == ["blueberries", "sugar"]
    assert derive_cuisine(["< 60 Mins", "Thai", "Vegan"], "Curries") == "Thai"
    assert derive_cuisine(["Dessert"], "Pie") == "Pie"
    assert derive_cuisine(["< 30 Mins"], "Weeknight") is None
    assert derive_cuisine(["Southwest Asia (middle East)"], "Lamb/Sheep") == "Middle Eastern"
    assert derive_dietary(["Easy"], "Vegan") == ["Vegan"]
    assert derive_difficulty(["Poach the eggs.", "Serve."], 20, 4, ["Beginner Cook"]) == "easy"
    assert derive_dietary(["Vegan", "Lactose Free", "Healthy", "Thai"]) == ["Vegan", "Dairy Free", "Healthy"]
    hard = derive_difficulty(["Poach the eggs in simmering water.", "Make the hollandaise and keep warm.", "Serve."], 40, 6)
    assert hard in ("medium", "hard"), hard
    assert derive_difficulty(["Mix.", "Bake."], 20, 4) == "easy"
    assert derive_difficulty(["Approach the stove."], 20, 4) == "easy"
    assert embed_text({"title": "Soup", "cuisine_type": float("nan"), "dietary_flags": [], "keywords": [],
                       "ingredients": ["2 carrots", "salt"], "description": None}) == "Soup. Ingredients: carrots, salt"
    assert normalize_for_dedup("Grandma's Chicken Soup!") == "grandma chicken soup"
    assert block_key("easy chicken soup") == "chicken"
    assert dish_key("easy classic chicken soup") == "chicken soup"
    assert dish_key("grandma lasagna") == "lasagna"
    assert dish_key("easy") == "easy"
    print("selftest: all checks passed")


# ─── Main ────────────────────────────────────────────────────────────────────

def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("csv", nargs="?", help="Food.com chunk CSV")
    ap.add_argument("--inspect", action="store_true", help="print raw formats and vocab, then stop")
    ap.add_argument("--selftest", action="store_true", help="run parser checks, then stop")
    ap.add_argument("--limit", type=int, default=DEFAULT_LIMIT, help=f"rows to select (default {DEFAULT_LIMIT})")
    ap.add_argument("--source", help="source tag written to each row (default: food_com_<csv stem>)")
    ap.add_argument("--with-quantities", action="store_true",
                    help="prefix ingredients with the quantity column (off by default: chunk 1 has no units, "
                         "so '4 blueberries' would be wrong)")
    ap.add_argument("--keep-variants", action="store_true",
                    help="fuzzy-dedup on full titles, so 'Easy Lasagna' and 'Lasagna' both survive")
    ap.add_argument("--check-images", action="store_true", help="HEAD-check 20 sampled image URLs")
    ap.add_argument("--embed", action="store_true", help="embed selected rows via the embed function (cached)")
    ap.add_argument("--upload", action="store_true", help="insert selected rows into public_recipes (needs --embed)")
    ap.add_argument("--no-images", action="store_true", help="write image_url as null on upload")
    ap.add_argument("--force", action="store_true", help="upload even if rows with this source already exist")
    args = ap.parse_args()

    if args.selftest:
        selftest()
        return
    if not args.csv:
        ap.error("csv path is required (or use --selftest)")
    path = Path(args.csv)
    if not path.exists():
        sys.exit(f"File not found: {path}")
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    source = args.source or f"food_com_{re.sub(r'[^a-z0-9]+', '_', path.stem.lower())}"

    df = load(path)
    if args.inspect:
        inspect(df)
        return

    cleaned, rejected = clean(df, source, args.with_quantities)
    rejected.to_csv(OUT_DIR / "rejected.csv", index=False)
    scored = dedupe(score(cleaned), args.keep_variants)
    scored.assign(**{c: scored[c].map(json.dumps) for c in ("instructions", "ingredients", "keywords", "dietary_flags")}) \
        .to_csv(OUT_DIR / "clean.csv", index=False)
    selected = select(scored, args.limit)
    selected.assign(**{c: selected[c].map(json.dumps) for c in ("instructions", "ingredients", "keywords", "dietary_flags")}) \
        .to_csv(OUT_DIR / "selected.csv", index=False)
    summarize(selected)
    print(f"\nWrote {OUT_DIR / 'clean.csv'}, selected.csv, rejected.csv")

    if args.check_images:
        check_images(selected)
    if args.embed or args.upload:
        env = load_env()
        if args.upload:
            check_schema(env)
        selected = embed(selected, env)
        if args.upload:
            upload(selected, env, source, args.force, args.no_images)
    else:
        print("Dry run only. Add --embed to fetch vectors, --embed --upload to load public_recipes.")


if __name__ == "__main__":
    main()
