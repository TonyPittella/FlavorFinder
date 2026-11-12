import { useEffect, useState, useCallback } from "react";
import { ScrollView, View, Text, StyleSheet, ActivityIndicator, TextInput } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { RecipeCard, Recipe } from "../../components/RecipeCard";
import { supabase } from "@/lib/supabase";

const RECIPE_FIELDS = "id, title, cuisine_type, difficulty, total_time, servings, image_url";

function mapRow(r: any): Recipe {
  return {
    id: r.id,
    title: r.title,
    cuisine_type: r.cuisine_type ?? undefined,
    difficulty: r.difficulty ?? undefined,
    totalTime: r.total_time ? `${r.total_time} min` : undefined,
    servings: r.servings ?? undefined,
    image_url: r.image_url ?? undefined,
  };
}

export default function Explore() {
  const [defaultRecipes, setDefaultRecipes] = useState<Recipe[]>([]);
  const [searchResults, setSearchResults] = useState<Recipe[]>([]);
  const [search, setSearch] = useState("");
  const [initialLoading, setInitialLoading] = useState(true);
  const [searching, setSearching] = useState(false);

  // Load default top-quality recipes once
  useEffect(() => {
    async function fetchDefault() {
      const { data, error } = await supabase
        .from("public_recipes")
        .select(RECIPE_FIELDS)
        .order("data_quality_score", { ascending: false })
        .limit(100);

      if (error) console.error("[Explore] fetch error:", error.message);
      setDefaultRecipes((data ?? []).map(mapRow));
      setInitialLoading(false);
    }
    fetchDefault();
  }, []);

  // Debounced Supabase search when user types
  useEffect(() => {
    const q = search.trim();
    if (!q) {
      setSearchResults([]);
      return;
    }

    setSearching(true);
    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from("public_recipes")
        .select(RECIPE_FIELDS)
        .or(`title.ilike.%${q}%,cuisine_type.ilike.%${q}%`)
        .order("data_quality_score", { ascending: false })
        .limit(50);

      if (error) console.error("[Explore] search error:", error.message);
      setSearchResults((data ?? []).map(mapRow));
      setSearching(false);
    }, 400);

    return () => clearTimeout(timer);
  }, [search]);

  const displayed = search.trim() ? searchResults : defaultRecipes;
  const loading = initialLoading || (search.trim().length > 0 && searching);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <Text style={styles.title}>Explore</Text>
        <Text style={styles.subtitle}>Browse all recipes</Text>
      </View>

      <View style={styles.searchBar}>
        <Ionicons name="search-outline" size={18} color="#9ca3af" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search recipes or cuisines..."
          placeholderTextColor="#9ca3af"
          value={search}
          onChangeText={setSearch}
          clearButtonMode="while-editing"
        />
      </View>

      {loading ? (
        <View style={styles.empty}>
          <ActivityIndicator size="large" color="#b91c1c" />
        </View>
      ) : displayed.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="search-outline" size={48} color="#d1d5db" />
          <Text style={styles.emptyText}>
            {search.trim() ? `No recipes found for "${search}"` : "No recipes yet"}
          </Text>
        </View>
      ) : (
        displayed.map((r) => <RecipeCard key={r.id} recipe={r} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 16, paddingTop: 60, paddingBottom: 48 },
  header: { marginBottom: 16 },
  title: { fontSize: 28, fontWeight: "800", color: "#7f1d1d" },
  subtitle: { fontSize: 15, color: "#9ca3af", marginTop: 2 },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f3f4f6",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 20,
    gap: 8,
  },
  searchIcon: { flexShrink: 0 },
  searchInput: { flex: 1, fontSize: 15, color: "#111827" },
  empty: { alignItems: "center", paddingTop: 80, gap: 12 },
  emptyText: { fontSize: 16, color: "#9ca3af", textAlign: "center" },
});
