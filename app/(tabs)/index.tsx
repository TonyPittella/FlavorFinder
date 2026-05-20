import { ScrollView, View, Text, ImageBackground, Pressable, StyleSheet } from "react-native";
import { Link } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { AppHeader } from "../../components/AppHeader";

const categoryTiles = [
  { id: "explore", title: "Explore", description: "Browse all recipes", icon: "compass-outline", path: "/explore", gradient: ["#f59e0b", "#b91c1c"], image: "https://images.unsplash.com/photo-1676300185004-c31cf62d3bc8?w=600" },
  { id: "30min", title: "30 Minutes or Less", description: "Quick meals for busy days", icon: "time-outline", path: "/quick", gradient: ["#f59e0b", "#b91c1c"], image: "https://images.unsplash.com/photo-1611009619837-679415822717?w=600" },
  { id: "saved", title: "Saved Recipes", description: "Your favorites in one place", icon: "bookmark-outline", path: "/saved", gradient: ["#f59e0b", "#b91c1c"], image: "https://images.unsplash.com/photo-1530536476203-d77e573bc524?w=600" },
  { id: "popular", title: "Popular", description: "Most loved by our community", icon: "trending-up-outline", path: "/popular", gradient: ["#f59e0b", "#b91c1c"], image: "https://images.unsplash.com/photo-1775807678153-dfad84f3dd04?w=600" },
  { id: "recommended", title: "For You", description: "Personalized recommendations", icon: "sparkles-outline", path: "/recommended", gradient: ["#f59e0b", "#b91c1c"], image: "https://images.unsplash.com/photo-1513772457252-c0417654a2a0?w=600" },
  { id: "surprise", title: "Surprise Me!", description: "Get a random recipe adventure", icon: "shuffle-outline", path: "/surprise", gradient: ["#f59e0b", "#b91c1c"], image: "https://images.unsplash.com/photo-1554908081-267299e53de8?w=600" },
];

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>What's Cooking Today?</Text>
          <Text style={styles.heroSubtitle}>Discover delicious recipes that'll make your taste buds dance</Text>
        </View>

        {categoryTiles.map((tile) => (
          <Link key={tile.id} href={tile.path as any} asChild>
            <Pressable style={styles.tileWrapper}>
              <ImageBackground source={{ uri: tile.image }} style={styles.tile} imageStyle={styles.tileImage}>
                <LinearGradient colors={tile.gradient as any} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFillObject} />
                <View style={styles.tileContent}>
                  <View style={styles.tileHeader}>
                    <View style={styles.iconWrapper}>
                      <Ionicons name={tile.icon as any} size={28} color="white" />
                    </View>
                    <Text style={styles.tileTitle}>{tile.title}</Text>
                  </View>
                  <Text style={styles.tileDescription}>{tile.description}</Text>
                </View>
              </ImageBackground>
            </Pressable>
          </Link>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fef9f0" },
  content: { padding: 16, paddingBottom: 32, gap: 16 },
  hero: { alignItems: "center", paddingVertical: 16 },
  heroTitle: { fontSize: 32, fontWeight: "800", color: "#7f1d1d", textAlign: "center", marginBottom: 8 },
  heroSubtitle: { fontSize: 15, color: "#6b7280", textAlign: "center", maxWidth: 280 },
  tileWrapper: { borderRadius: 16, overflow: "hidden", shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.2, shadowRadius: 8, elevation: 5 },
  tile: { height: 160, width: "100%" },
  tileImage: { borderRadius: 16 },
  tileContent: { flex: 1, padding: 20, justifyContent: "space-between" },
  tileHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  iconWrapper: { padding: 10, borderRadius: 12, backgroundColor: "rgba(255,255,255,0.2)", borderWidth: 1, borderColor: "rgba(255,255,255,0.3)" },
  tileTitle: { flex: 1, color: "white", fontSize: 20, fontWeight: "800", textShadowColor: "rgba(0,0,0,0.3)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
  tileDescription: { color: "rgba(255,255,255,0.95)", fontSize: 14, fontWeight: "500", textShadowColor: "rgba(0,0,0,0.3)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 3 },
});
