import { View, ScrollView, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useRouter } from "expo-router";
import { AppHeader } from "../../components/AppHeader";
import { RecipeCard, Recipe } from "../../components/RecipeCard";

const savedRecipes: Recipe[] = [];

export default function Saved() {
  const router = useRouter();
  return (
    <View style={styles.container}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content}>
        {savedRecipes.length === 0 ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="bookmark-outline" size={48} color="#f59e0b" />
            </View>
            <Text style={styles.emptyTitle}>No saved recipes yet</Text>
            <Text style={styles.emptySubtitle}>Explore recipes and save your favorites here!</Text>
            <Pressable onPress={() => router.push("/explore" as any)} style={styles.btn}>
              <LinearGradient colors={["#f59e0b", "#b91c1c"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.btnGrad}>
                <Text style={styles.btnText}>Explore Recipes</Text>
              </LinearGradient>
            </Pressable>
          </View>
        ) : savedRecipes.map((r) => <RecipeCard key={r.id} recipe={r} />)}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fef9f0" },
  content: { padding: 16, paddingBottom: 32 },
  empty: { alignItems: "center", paddingTop: 60, gap: 12 },
  emptyIcon: { width: 96, height: 96, borderRadius: 48, backgroundColor: "#fef3c7", alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontSize: 20, fontWeight: "700", color: "#111827" },
  emptySubtitle: { fontSize: 15, color: "#9ca3af", textAlign: "center", maxWidth: 280 },
  btn: { borderRadius: 24, overflow: "hidden", marginTop: 8 },
  btnGrad: { paddingHorizontal: 28, paddingVertical: 14 },
  btnText: { color: "white", fontWeight: "700", fontSize: 15 },
});
