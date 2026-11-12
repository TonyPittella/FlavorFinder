import { View, Text, Pressable, StyleSheet, ActivityIndicator } from "react-native";
import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { RecipeCard, Recipe } from "../../components/RecipeCard";

function getRandomRecipe(): Recipe {
  return {
    id: "1",
    title: "Creamy Garlic Parmesan Pasta",
    image: "https://images.unsplash.com/photo-1676300185004-c31cf62d3bc8?w=600",
    totalTime: "10 min",
    cookTime: "20 min",
    servings: 4,
    difficulty: "medium",
  };
}

export default function Surprise() {
  const [recipe, setRecipe] = useState<Recipe>(getRandomRecipe());
  const [isShuffling, setIsShuffling] = useState(false);

  const handleShuffle = () => {
    setIsShuffling(true);
    setTimeout(() => {
      setRecipe(getRandomRecipe());
      setIsShuffling(false);
    }, 400);
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.titleRow}>
          <Ionicons name="sparkles" size={28} color="#eab308" />
          <Text style={styles.title}>Surprise Me!</Text>
          <Ionicons name="sparkles" size={28} color="#dc2626" />
        </View>
        <Text style={styles.subtitle}>
          Feeling adventurous? Discover something new and delicious!
        </Text>

        <Pressable onPress={handleShuffle} disabled={isShuffling} style={styles.shuffleBtn}>
          <LinearGradient
            colors={["#7f1d1d", "#eab308"]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.shuffleBtnGrad}
          >
            {isShuffling ? (
              <ActivityIndicator color="white" />
            ) : (
              <Ionicons name="shuffle-outline" size={22} color="white" />
            )}
            <Text style={styles.shuffleBtnText}>
              {isShuffling ? "Finding a recipe..." : "Get Another Recipe"}
            </Text>
          </LinearGradient>
        </Pressable>
      </View>

      {/* Recipe Card */}
      <View style={[styles.cardWrap, isShuffling && { opacity: 0 }]}>
        <RecipeCard recipe={recipe} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", padding: 16, paddingTop: 60 },
  header: { alignItems: "center", marginBottom: 32 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
  title: { fontSize: 32, fontWeight: "800", color: "#7f1d1d" },
  subtitle: { fontSize: 16, color: "#6b7280", textAlign: "center", maxWidth: 280, marginBottom: 24 },
  shuffleBtn: { borderRadius: 32, overflow: "hidden" },
  shuffleBtnGrad: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 28, paddingVertical: 14 },
  shuffleBtnText: { color: "white", fontSize: 16, fontWeight: "700" },
  cardWrap: { flex: 1 },
});
