import {
  ScrollView, View, Text, Pressable, ImageBackground,
  StyleSheet, Modal, ActivityIndicator,
} from "react-native";
import { useState, useEffect } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { supabase } from "@/lib/supabase";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Ingredient {
  id: string;
  name: string;
  amount: string;
  checked: boolean;
}

interface RecipeStep {
  id: string;
  number: number;
  instruction: string;
}

interface RecipeData {
  id: string;
  title: string;
  image_url?: string;
  cuisine_type?: string;
  total_time?: number;
  cook_time?: number;
  servings?: number;
  difficulty?: string;
  description?: string;
  instructions?: string | string[];
  ingredients?: string[] | string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function parseIngredients(raw: string[] | string | null | undefined): Ingredient[] {
  if (!raw) return [];
  const list: string[] = Array.isArray(raw)
    ? raw
    : raw.split(/\n|,/).map((s) => s.trim()).filter(Boolean);
  return list.map((item, i) => ({ id: String(i), name: item, amount: "", checked: false }));
}

function parseSteps(instructions: string | string[] | null | undefined): RecipeStep[] {
  if (!instructions) return [];
  const list: string[] = Array.isArray(instructions)
    ? instructions.map((s) => String(s).trim()).filter(Boolean)
    : instructions
        .split(/\n+|\r\n+/)
        .map((s) => s.replace(/^(\d+[\.\)]|Step\s*\d+[\.\)]?)\s*/i, "").trim())
        .filter(Boolean);
  return list.map((instruction, i) => ({ id: String(i), number: i + 1, instruction }));
}

// ─── Component ───────────────────────────────────────────────────────────────

export default function RecipeDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [recipe, setRecipe] = useState<RecipeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [steps, setSteps] = useState<RecipeStep[]>([]);
  const [selectedStep, setSelectedStep] = useState<RecipeStep | null>(null);
  const [isFavorited, setIsFavorited] = useState(false);

  useEffect(() => {
    async function load() {
      const { data, error } = await supabase
        .from("public_recipes")
        .select("*")
        .eq("id", id)
        .single();

      if (error) {
        console.error("[RecipeDetail] fetch error:", error.message);
      } else if (data) {
        setRecipe(data as RecipeData);
        setIngredients(parseIngredients((data as any).ingredients));
        setSteps(parseSteps((data as any).instructions));
      }
      setLoading(false);
    }
    if (id) load();
  }, [id]);

  const toggleIngredient = (ingId: string) =>
    setIngredients((prev) =>
      prev.map((i) => (i.id === ingId ? { ...i, checked: !i.checked } : i))
    );

  const diffColor =
    recipe?.difficulty?.toLowerCase() === "easy" ? "#16a34a" :
    recipe?.difficulty?.toLowerCase() === "medium" ? "#d97706" : "#dc2626";

  // ─── Loading ───────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#b91c1c" />
      </View>
    );
  }

  if (!recipe) {
    return (
      <View style={styles.loadingContainer}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color="#374151" />
        </Pressable>
        <Text style={{ color: "#6b7280", fontSize: 16 }}>Recipe not found.</Text>
      </View>
    );
  }

  // ─── Render ────────────────────────────────────────────────────────────────

  return (
    <View style={styles.container}>
      <Pressable onPress={() => router.back()} style={styles.backBtn}>
        <Ionicons name="arrow-back" size={22} color="#374151" />
      </Pressable>

      <ScrollView>
        {/* Hero */}
        <ImageBackground
          source={
            recipe.image_url
              ? { uri: recipe.image_url }
              : require("@/assets/images/react-logo.png")
          }
          style={styles.hero}
        >
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.75)"]}
            style={StyleSheet.absoluteFillObject}
          />
          <Pressable onPress={() => setIsFavorited(!isFavorited)} style={styles.favoriteBtn}>
            <Ionicons
              name={isFavorited ? "heart" : "heart-outline"}
              size={24}
              color={isFavorited ? "#dc2626" : "#374151"}
            />
          </Pressable>

          <View style={styles.heroContent}>
            <Text style={styles.heroTitle}>{recipe.title}</Text>
            <View style={styles.metaRow}>
              {recipe.total_time && (
                <View style={styles.metaBadge}>
                  <Ionicons name="time-outline" size={14} color="white" />
                  <Text style={styles.metaText}>Total: {recipe.total_time} min</Text>
                </View>
              )}
              {recipe.cook_time && (
                <View style={styles.metaBadge}>
                  <Ionicons name="restaurant-outline" size={14} color="white" />
                  <Text style={styles.metaText}>Cook: {recipe.cook_time} min</Text>
                </View>
              )}
              {recipe.servings && (
                <View style={styles.metaBadge}>
                  <Ionicons name="people-outline" size={14} color="white" />
                  <Text style={styles.metaText}>{recipe.servings} Servings</Text>
                </View>
              )}
            </View>
          </View>

          {recipe.difficulty && (
            <View style={[styles.diffBadge, { backgroundColor: diffColor + "dd" }]}>
              <Text style={styles.diffText}>{recipe.difficulty}</Text>
            </View>
          )}
        </ImageBackground>

        <View style={styles.body}>
          {/* Description / cuisine */}
          {(recipe.description || recipe.cuisine_type) && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>About This Recipe</Text>
              {recipe.cuisine_type && (
                <Text style={styles.cuisineTag}>{recipe.cuisine_type}</Text>
              )}
              {recipe.description && recipe.description.trim().split(/\s+/).length > 3 && (
                <Text style={styles.description}>{recipe.description}</Text>
              )}
            </View>
          )}

          {/* Ingredients */}
          {ingredients.length > 0 && (
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <Text style={styles.sectionTitle}>Ingredients</Text>
                <Text style={styles.checked}>
                  {ingredients.filter((i) => i.checked).length}/{ingredients.length} checked
                </Text>
              </View>
              {ingredients.map((ing) => (
                <Pressable
                  key={ing.id}
                  onPress={() => toggleIngredient(ing.id)}
                  style={styles.ingredientRow}
                >
                  <View style={[styles.checkbox, ing.checked && styles.checkboxChecked]}>
                    {ing.checked && <Ionicons name="checkmark" size={14} color="white" />}
                  </View>
                  <Text style={[styles.ingText, ing.checked && styles.ingTextChecked]}>
                    {ing.amount ? <Text style={{ fontWeight: "700" }}>{ing.amount} </Text> : null}
                    {ing.name}
                  </Text>
                </Pressable>
              ))}
            </View>
          )}

          {/* Steps */}
          {steps.length > 0 && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Instructions</Text>
              {steps.map((step) => (
                <Pressable
                  key={step.id}
                  onPress={() => setSelectedStep(step)}
                  style={styles.stepRow}
                >
                  <LinearGradient
                    colors={["#7f1d1d", "#eab308"]}
                    style={styles.stepNumber}
                  >
                    <Text style={styles.stepNumberText}>{step.number}</Text>
                  </LinearGradient>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.stepInstruction} numberOfLines={2}>
                      {step.instruction}
                    </Text>
                    <Text style={styles.stepHint}>
                      <Ionicons name="information-circle-outline" size={12} color="#dc2626" /> Tap for full step
                    </Text>
                  </View>
                </Pressable>
              ))}
            </View>
          )}

          {/* Fallback if no structured data */}
          {ingredients.length === 0 && steps.length === 0 && recipe.instructions && (
            <View style={styles.card}>
              <Text style={styles.sectionTitle}>Instructions</Text>
              <Text style={styles.description}>
                {Array.isArray(recipe.instructions)
                  ? recipe.instructions.join("\n\n")
                  : recipe.instructions}
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      {/* Step detail modal */}
      <Modal visible={!!selectedStep} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <LinearGradient
              colors={["#7f1d1d", "#eab308"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={styles.modalHeader}
            >
              <View style={styles.modalStepNum}>
                <Text style={styles.modalStepNumText}>{selectedStep?.number}</Text>
              </View>
              <Text style={styles.modalHeaderTitle}>Step {selectedStep?.number}</Text>
              <Pressable onPress={() => setSelectedStep(null)}>
                <Ionicons name="close" size={24} color="white" />
              </Pressable>
            </LinearGradient>

            <ScrollView style={styles.modalBody}>
              <Text style={styles.modalDetailText}>{selectedStep?.instruction}</Text>
              <Pressable onPress={() => setSelectedStep(null)} style={styles.gotItWrap}>
                <LinearGradient
                  colors={["#7f1d1d", "#eab308"]}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.gotItBtn}
                >
                  <Text style={styles.gotItText}>Got it!</Text>
                </LinearGradient>
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fef9f0" },
  loadingContainer: { flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#fef9f0" },
  backBtn: { position: "absolute", top: 52, left: 16, zIndex: 40, backgroundColor: "white", borderRadius: 24, padding: 10, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 6, elevation: 4 },
  hero: { height: 320, justifyContent: "flex-end" },
  favoriteBtn: { position: "absolute", top: 52, right: 16, backgroundColor: "rgba(255,255,255,0.9)", borderRadius: 24, padding: 10 },
  heroContent: { padding: 20 },
  heroTitle: { color: "white", fontSize: 24, fontWeight: "800", marginBottom: 10, textShadowColor: "rgba(0,0,0,0.4)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metaBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  metaText: { color: "white", fontSize: 13, fontWeight: "600" },
  diffBadge: { position: "absolute", bottom: 20, left: 20, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  diffText: { color: "white", fontWeight: "700", fontSize: 13 },
  body: { padding: 16, gap: 16 },
  card: { backgroundColor: "white", borderRadius: 16, padding: 20, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: "#111827", marginBottom: 12 },
  cuisineTag: { color: "#b91c1c", fontWeight: "600", fontSize: 13, marginBottom: 8, textTransform: "capitalize" },
  description: { fontSize: 15, color: "#374151", lineHeight: 24 },
  checked: { fontSize: 13, color: "#9ca3af" },
  ingredientRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  checkbox: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: "#d1d5db", alignItems: "center", justifyContent: "center" },
  checkboxChecked: { backgroundColor: "#16a34a", borderColor: "#16a34a" },
  ingText: { flex: 1, fontSize: 15, color: "#111827" },
  ingTextChecked: { color: "#9ca3af", textDecorationLine: "line-through" },
  stepRow: { flexDirection: "row", gap: 14, padding: 14, borderRadius: 14, borderWidth: 2, borderColor: "#e5e7eb", marginBottom: 10 },
  stepNumber: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  stepNumberText: { color: "white", fontWeight: "800", fontSize: 16 },
  stepInstruction: { fontSize: 15, fontWeight: "500", color: "#111827", marginBottom: 4 },
  stepHint: { fontSize: 12, color: "#dc2626" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContent: { backgroundColor: "white", borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "80%", overflow: "hidden" },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20 },
  modalStepNum: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  modalStepNumText: { color: "white", fontWeight: "800", fontSize: 18 },
  modalHeaderTitle: { flex: 1, color: "white", fontSize: 20, fontWeight: "700" },
  modalBody: { padding: 20 },
  modalDetailText: { fontSize: 16, color: "#374151", lineHeight: 26, marginBottom: 24 },
  gotItWrap: { borderRadius: 14, overflow: "hidden", marginBottom: 32 },
  gotItBtn: { paddingVertical: 14, alignItems: "center" },
  gotItText: { color: "white", fontWeight: "700", fontSize: 16 },
});
