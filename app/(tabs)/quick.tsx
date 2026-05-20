import { useEffect, useState } from "react";
import { ScrollView, View, Text, StyleSheet, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { RecipeCard, Recipe } from "../../components/RecipeCard";
import { supabase } from "@/lib/supabase"; // adjust path if needed

export default function QuickRecipes() {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchQuickRecipes() {
      const { data, error } = await supabase
        .from("public_recipes")
        .select("id, title, cuisine_type, difficulty, prep_time, servings, unsplash_photo_id")
        .lte("prep_time", 30)
        .order("data_quality_score", { ascending: false })
        .limit(50);

      if (error) {
        console.error("[QuickRecipes] fetch error:", error.message);
      } else {
        setRecipes(
          (data ?? []).map((r) => ({
            id: r.id,
            title: r.title,
            cuisine_type: r.cuisine_type,
            difficulty: r.difficulty,
            prepTime: r.prep_time ? `${r.prep_time} min` : undefined,
            servings: r.servings,
            unsplash_photo_id: r.unsplash_photo_id,
          }))
        );
      }

      setLoading(false);
      console.log("[quick] count:", data?.length, "error:", error, "sample:", data?.[0]);
    }

    fetchQuickRecipes();
  }, []);

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <LinearGradient
          colors={["#b91c1c", "#facc15"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.iconBox}
        >
          <Ionicons name="time-outline" size={28} color="white" />
        </LinearGradient>
        <View>
          <Text style={styles.title}>30 Minutes or Less</Text>
          <Text style={styles.subtitle}>Quick meals for busy days</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.empty}>
          <ActivityIndicator size="large" color="#b91c1c" />
        </View>
      ) : recipes.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="time-outline" size={48} color="#d1d5db" />
          <Text style={styles.emptyText}>No recipes yet</Text>
        </View>
      ) : (
        recipes.map((r) => <RecipeCard key={r.id} recipe={r} />)
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 16, paddingTop: 60, paddingBottom: 48 },
  header: { flexDirection: "row", alignItems: "center", gap: 16, marginBottom: 24 },
  iconBox: { padding: 16, borderRadius: 16 },
  title: { fontSize: 28, fontWeight: "800", color: "#7f1d1d" },
  subtitle: { fontSize: 15, color: "#9ca3af", marginTop: 2 },
  empty: { alignItems: "center", paddingTop: 80, gap: 12 },
  emptyText: { fontSize: 16, color: "#9ca3af" },
});
