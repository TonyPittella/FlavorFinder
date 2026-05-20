import { ScrollView, View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { RecipeCard, Recipe } from "../../components/RecipeCard";

// Stub — replace with Supabase query
const recipes: Recipe[] = [];

export default function Popular() {
  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      {/* Header */}
      <View style={styles.header}>
        <LinearGradient
          colors={["#7f1d1d", "#eab308"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.iconBox}
        >
          <Ionicons name="trending-up-outline" size={28} color="white" />
        </LinearGradient>
        <View>
          <Text style={styles.title}>Popular Recipes</Text>
          <Text style={styles.subtitle}>Most loved by our community</Text>
        </View>
      </View>

      {/* Recipe List */}
      {recipes.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="trending-up-outline" size={48} color="#d1d5db" />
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
