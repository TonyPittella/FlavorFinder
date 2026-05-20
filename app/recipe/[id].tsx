import {
  ScrollView, View, Text, Pressable, ImageBackground,
  StyleSheet, Modal, FlatList
} from "react-native";
import { useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";

interface Ingredient {
  id: string;
  name: string;
  amount: string;
  checked: boolean;
  alternatives?: string[];
}

interface RecipeStep {
  id: string;
  number: number;
  instruction: string;
  detailedInstruction: string;
  tips?: string;
}

const mockRecipe = {
  id: "1",
  title: "Creamy Garlic Parmesan Chicken Pasta",
  image: "https://images.unsplash.com/photo-1676300185004-c31cf62d3bc8?w=1200",
  description: "A rich and indulgent pasta dish featuring tender chicken breast in a velvety garlic parmesan cream sauce. Perfect for a comforting weeknight dinner.",
  prepTime: "10 min",
  cookTime: "20 min",
  servings: 4,
  difficulty: "Medium",
};

const mockIngredients: Ingredient[] = [
  { id: "1", name: "Olive Oil", amount: "2 tbsp", checked: false, alternatives: ["Avocado Oil", "Butter"] },
  { id: "2", name: "Garlic", amount: "3 cloves", checked: false, alternatives: ["Garlic Powder (1 tsp)"] },
  { id: "3", name: "Chicken Breast", amount: "1 lb", checked: false, alternatives: ["Tofu", "Chickpeas"] },
  { id: "4", name: "Heavy Cream", amount: "1 cup", checked: false, alternatives: ["Coconut Cream"] },
  { id: "5", name: "Parmesan Cheese", amount: "1/2 cup", checked: false, alternatives: ["Nutritional Yeast"] },
  { id: "6", name: "Pasta", amount: "12 oz", checked: false, alternatives: ["Gluten-Free Pasta", "Zucchini Noodles"] },
];

const mockSteps: RecipeStep[] = [
  { id: "1", number: 1, instruction: "Cook pasta according to package directions", detailedInstruction: "Fill a large pot with water and add salt. Bring to a boil. Add pasta and cook, stirring occasionally. Reserve 1 cup pasta water before draining.", tips: "Salt the water well — it should taste like the sea!" },
  { id: "2", number: 2, instruction: "Sauté garlic in olive oil", detailedInstruction: "Heat olive oil in a large skillet over medium heat. Add minced garlic and stir for 30-60 seconds until fragrant.", tips: "Watch carefully! Garlic burns quickly." },
  { id: "3", number: 3, instruction: "Cook chicken until golden", detailedInstruction: "Season chicken with salt and pepper. Cook 6-7 min per side until internal temp reaches 165°F.", tips: "Don't move the chicken too much — let it develop a golden crust." },
  { id: "4", number: 4, instruction: "Add cream and simmer", detailedInstruction: "Remove chicken. Pour cream into the same skillet, scraping browned bits. Simmer 3-4 min until slightly thickened.", tips: "Don't let the cream boil rapidly — it can separate." },
  { id: "5", number: 5, instruction: "Stir in parmesan until melted", detailedInstruction: "Reduce heat to low. Add parmesan gradually, stirring constantly until smooth.", tips: "Fresh grated parmesan melts better than pre-shredded." },
  { id: "6", number: 6, instruction: "Combine pasta with sauce and serve", detailedInstruction: "Add drained pasta to cream sauce and toss. Slice chicken and place on top.", tips: "Add reserved pasta water if sauce is too thick." },
];

export default function Recipe() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const [isFavorited, setIsFavorited] = useState(false);
  const [ingredients, setIngredients] = useState(mockIngredients);
  const [selectedStep, setSelectedStep] = useState<RecipeStep | null>(null);
  const [showAlternatives, setShowAlternatives] = useState<string | null>(null);

  const toggleIngredient = (ingId: string) =>
    setIngredients(ingredients.map((i) => (i.id === ingId ? { ...i, checked: !i.checked } : i)));

  const diffColor =
    mockRecipe.difficulty === "Easy" ? "#16a34a" :
    mockRecipe.difficulty === "Medium" ? "#d97706" : "#dc2626";

  return (
    <View style={styles.container}>
      {/* Back Button */}
      <Pressable onPress={() => router.back()} style={styles.backBtn}>
        <Ionicons name="arrow-back" size={22} color="#374151" />
      </Pressable>

      <ScrollView>
        {/* Hero */}
        <ImageBackground source={{ uri: mockRecipe.image }} style={styles.hero}>
          <LinearGradient
            colors={["transparent", "rgba(0,0,0,0.7)"]}
            style={StyleSheet.absoluteFillObject}
          />
          {/* Favorite */}
          <Pressable onPress={() => setIsFavorited(!isFavorited)} style={styles.favoriteBtn}>
            <Ionicons
              name={isFavorited ? "heart" : "heart-outline"}
              size={24}
              color={isFavorited ? "#dc2626" : "#374151"}
            />
          </Pressable>

          {/* Title & Meta */}
          <View style={styles.heroContent}>
            <Text style={styles.heroTitle}>{mockRecipe.title}</Text>
            <View style={styles.metaRow}>
              {[
                { icon: "time-outline", label: `Prep: ${mockRecipe.prepTime}` },
                { icon: "restaurant-outline", label: `Cook: ${mockRecipe.cookTime}` },
                { icon: "people-outline", label: `${mockRecipe.servings} Servings` },
              ].map((m) => (
                <View key={m.label} style={styles.metaBadge}>
                  <Ionicons name={m.icon as any} size={14} color="white" />
                  <Text style={styles.metaText}>{m.label}</Text>
                </View>
              ))}
            </View>
          </View>

          {/* Difficulty Badge */}
          <View style={[styles.diffBadge, { backgroundColor: diffColor + "dd" }]}>
            <Text style={styles.diffText}>{mockRecipe.difficulty}</Text>
          </View>
        </ImageBackground>

        <View style={styles.body}>
          {/* Description */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>About This Recipe</Text>
            <Text style={styles.description}>{mockRecipe.description}</Text>
          </View>

          {/* Ingredients */}
          <View style={styles.card}>
            <View style={styles.cardHeader}>
              <Text style={styles.sectionTitle}>Ingredients</Text>
              <Text style={styles.checked}>
                {ingredients.filter((i) => i.checked).length}/{ingredients.length} checked
              </Text>
            </View>
            {ingredients.map((ing) => (
              <View key={ing.id}>
                <View style={styles.ingredientRow}>
                  <Pressable
                    onPress={() => toggleIngredient(ing.id)}
                    style={[styles.checkbox, ing.checked && styles.checkboxChecked]}
                  >
                    {ing.checked && <Ionicons name="checkmark" size={14} color="white" />}
                  </Pressable>
                  <Text style={[styles.ingText, ing.checked && styles.ingTextChecked]}>
                    <Text style={{ fontWeight: "700" }}>{ing.amount}</Text> {ing.name}
                  </Text>
                  {ing.alternatives && (
                    <Pressable onPress={() => setShowAlternatives(showAlternatives === ing.id ? null : ing.id)}>
                      <Text style={styles.altBtn}>Alt</Text>
                    </Pressable>
                  )}
                </View>
                {showAlternatives === ing.id && ing.alternatives && (
                  <View style={styles.altBox}>
                    <Text style={styles.altTitle}>Alternatives:</Text>
                    {ing.alternatives.map((a, i) => (
                      <Text key={i} style={styles.altItem}>• {a}</Text>
                    ))}
                  </View>
                )}
              </View>
            ))}
          </View>

          {/* Steps */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Instructions</Text>
            {mockSteps.map((step) => (
              <Pressable key={step.id} onPress={() => setSelectedStep(step)} style={styles.stepRow}>
                <LinearGradient
                  colors={["#7f1d1d", "#eab308"]}
                  style={styles.stepNumber}
                >
                  <Text style={styles.stepNumberText}>{step.number}</Text>
                </LinearGradient>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stepInstruction}>{step.instruction}</Text>
                  <Text style={styles.stepHint}>
                    <Ionicons name="information-circle-outline" size={12} color="#dc2626" /> Tap for details
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>

      {/* Step Modal */}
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
              <Text style={styles.modalSectionLabel}>Quick Summary</Text>
              <View style={styles.modalSummaryBox}>
                <Text style={styles.modalSummaryText}>{selectedStep?.instruction}</Text>
              </View>

              <Text style={styles.modalSectionLabel}>Detailed Instructions</Text>
              <Text style={styles.modalDetailText}>{selectedStep?.detailedInstruction}</Text>

              {selectedStep?.tips && (
                <View style={styles.tipsBox}>
                  <Text style={styles.tipsTitle}>
                    <Ionicons name="information-circle-outline" size={16} color="#d97706" /> Pro Tips
                  </Text>
                  <Text style={styles.tipsText}>{selectedStep.tips}</Text>
                </View>
              )}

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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fef9f0" },
  backBtn: { position: "absolute", top: 52, left: 16, zIndex: 40, backgroundColor: "white", borderRadius: 24, padding: 10, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.15, shadowRadius: 6, elevation: 4 },
  hero: { height: 340, justifyContent: "flex-end" },
  favoriteBtn: { position: "absolute", top: 52, right: 16, backgroundColor: "rgba(255,255,255,0.9)", borderRadius: 24, padding: 10 },
  heroContent: { padding: 20 },
  heroTitle: { color: "white", fontSize: 26, fontWeight: "800", marginBottom: 12, textShadowColor: "rgba(0,0,0,0.4)", textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 },
  metaRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  metaBadge: { flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20 },
  metaText: { color: "white", fontSize: 13, fontWeight: "600" },
  diffBadge: { position: "absolute", bottom: 20, left: 20, paddingHorizontal: 14, paddingVertical: 6, borderRadius: 20 },
  diffText: { color: "white", fontWeight: "700", fontSize: 13 },
  body: { padding: 16, gap: 16 },
  card: { backgroundColor: "white", borderRadius: 16, padding: 20, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 },
  cardHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 16 },
  sectionTitle: { fontSize: 20, fontWeight: "800", color: "#111827", marginBottom: 12 },
  description: { fontSize: 15, color: "#374151", lineHeight: 24 },
  checked: { fontSize: 13, color: "#9ca3af" },
  ingredientRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  checkbox: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: "#d1d5db", alignItems: "center", justifyContent: "center" },
  checkboxChecked: { backgroundColor: "#16a34a", borderColor: "#16a34a" },
  ingText: { flex: 1, fontSize: 15, color: "#111827" },
  ingTextChecked: { color: "#9ca3af", textDecorationLine: "line-through" },
  altBtn: { color: "#dc2626", fontWeight: "700", fontSize: 13 },
  altBox: { marginLeft: 36, marginBottom: 8, backgroundColor: "#fefce8", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "#fde68a" },
  altTitle: { fontWeight: "700", color: "#111827", marginBottom: 4 },
  altItem: { fontSize: 13, color: "#374151", lineHeight: 22 },
  stepRow: { flexDirection: "row", gap: 14, padding: 14, borderRadius: 14, borderWidth: 2, borderColor: "#e5e7eb", marginBottom: 10 },
  stepNumber: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  stepNumberText: { color: "white", fontWeight: "800", fontSize: 16 },
  stepInstruction: { fontSize: 15, fontWeight: "500", color: "#111827", marginBottom: 4 },
  stepHint: { fontSize: 12, color: "#dc2626" },
  modalOverlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end" },
  modalContent: { backgroundColor: "white", borderTopLeftRadius: 24, borderTopRightRadius: 24, maxHeight: "85%", overflow: "hidden" },
  modalHeader: { flexDirection: "row", alignItems: "center", gap: 16, padding: 20 },
  modalStepNum: { width: 44, height: 44, borderRadius: 22, backgroundColor: "rgba(255,255,255,0.2)", alignItems: "center", justifyContent: "center" },
  modalStepNumText: { color: "white", fontWeight: "800", fontSize: 18 },
  modalHeaderTitle: { flex: 1, color: "white", fontSize: 20, fontWeight: "700" },
  modalBody: { padding: 20 },
  modalSectionLabel: { fontSize: 16, fontWeight: "700", color: "#111827", marginBottom: 8, marginTop: 8 },
  modalSummaryBox: { backgroundColor: "#f3f4f6", borderRadius: 12, padding: 14, marginBottom: 16, borderWidth: 1, borderColor: "#e5e7eb" },
  modalSummaryText: { fontSize: 15, color: "#374151" },
  modalDetailText: { fontSize: 15, color: "#374151", lineHeight: 24, marginBottom: 16 },
  tipsBox: { backgroundColor: "#fefce8", borderRadius: 12, padding: 14, borderWidth: 1, borderColor: "#fde68a", marginBottom: 16 },
  tipsTitle: { fontSize: 15, fontWeight: "700", color: "#111827", marginBottom: 8 },
  tipsText: { fontSize: 14, color: "#374151", lineHeight: 22 },
  gotItWrap: { borderRadius: 14, overflow: "hidden", marginBottom: 32 },
  gotItBtn: { paddingVertical: 14, alignItems: "center" },
  gotItText: { color: "white", fontWeight: "700", fontSize: 16 },
});
