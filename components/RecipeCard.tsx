import { View, Text, StyleSheet, TouchableOpacity, Image, Animated } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import { useEffect, useRef } from "react";
import { useRecipeImage } from "@/hooks/useRecipeImage"; // adjust path if needed

export type Recipe = {
  id: string;
  title: string;
  cuisine_type?: string;
  totalTime?: string;
  servings?: number;
  difficulty?: string;
  image?: string;      // legacy direct URL, still respected if present
  image_url?: string;  // DB-stored URL from Unsplash (preferred)
};

type RecipeCardProps = {
  recipe: Recipe;
  onSave?: () => void;
  isSaved?: boolean;
};

// ─── Skeleton shimmer ─────────────────────────────────────────────────────────

function ImageSkeleton() {
  const shimmer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(shimmer, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 900, useNativeDriver: true }),
      ])
    ).start();
  }, []);

  const opacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.4, 0.85] });

  return (
    <Animated.View style={[styles.image, styles.skeleton, { opacity }]} />
  );
}

// ─── Card ─────────────────────────────────────────────────────────────────────

export function RecipeCard({ recipe, onSave, isSaved }: RecipeCardProps) {
  const router = useRouter();

  const { imageUrl, loading } = useRecipeImage(
    recipe.id,
    recipe.title,
    recipe.image_url ?? null
  );

  const resolvedUri = recipe.image || imageUrl;

  const difficultyColor = (d?: string) => {
    if (!d) return "#9ca3af";
    const lower = d.toLowerCase();
    if (lower === "easy") return "#16a34a";
    if (lower === "medium") return "#d97706";
    if (lower === "hard") return "#dc2626";
    return "#9ca3af";
  };

  return (
    <TouchableOpacity
      style={styles.card}
      activeOpacity={0.85}
      onPress={() => router.push(`/recipe/${recipe.id}`)}
    >
      {/* Image or skeleton */}
      {loading && !recipe.image ? (
        <ImageSkeleton />
      ) : (
        <Image
          source={{ uri: resolvedUri }}
          style={styles.image}
          resizeMode="cover"
        />
      )}

      {/* Difficulty badge */}
      {recipe.difficulty && (
        <View style={[styles.badge, { backgroundColor: difficultyColor(recipe.difficulty) }]}>
          <Text style={styles.badgeText}>{recipe.difficulty}</Text>
        </View>
      )}

      {/* Content */}
      <View style={styles.content}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, { flex: 1 }]} numberOfLines={2}>{recipe.title}</Text>
          {onSave && (
            <TouchableOpacity
              onPress={(e) => { e.stopPropagation(); onSave(); }}
              style={styles.saveBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons
                name={isSaved ? "bookmark" : "bookmark-outline"}
                size={20}
                color={isSaved ? "#b91c1c" : "#9ca3af"}
              />
            </TouchableOpacity>
          )}
        </View>

        <View style={styles.meta}>
          {recipe.cuisine_type && (
            <View style={styles.metaItem}>
              <Ionicons name="globe-outline" size={13} color="#9ca3af" />
              <Text style={styles.metaText}>{recipe.cuisine_type}</Text>
            </View>
          )}
          {recipe.totalTime && (
            <View style={styles.metaItem}>
              <Ionicons name="time-outline" size={13} color="#9ca3af" />
              <Text style={styles.metaText}>{recipe.totalTime}</Text>
            </View>
          )}
          {recipe.servings && (
            <View style={styles.metaItem}>
              <Ionicons name="people-outline" size={13} color="#9ca3af" />
              <Text style={styles.metaText}>Serves {recipe.servings}</Text>
            </View>
          )}
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#fff",
    borderRadius: 16,
    marginBottom: 16,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 8,
    elevation: 3,
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: 180,
    backgroundColor: "#f3f4f6",
  },
  skeleton: {
    backgroundColor: "#e5e7eb",
  },
  badge: {
    position: "absolute",
    top: 12,
    right: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 20,
  },
  badgeText: {
    color: "#fff",
    fontSize: 11,
    fontWeight: "700",
    textTransform: "capitalize",
  },
  content: {
    padding: 14,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    marginBottom: 8,
  },
  saveBtn: {
    paddingLeft: 8,
    paddingTop: 2,
  },
  title: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1f2937",
    lineHeight: 22,
  },
  meta: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontSize: 12,
    color: "#9ca3af",
    textTransform: "capitalize",
  },
});
