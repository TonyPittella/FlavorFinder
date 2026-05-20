import { View, ScrollView, Text, TextInput, Pressable, StyleSheet } from "react-native";
import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { AppHeader } from "../../components/AppHeader";

interface Item { id: string; name: string; quantity: string; category: string; checked: boolean; }

const initial: Item[] = [
  { id: "1", name: "Tomatoes", quantity: "4", category: "Produce", checked: false },
  { id: "2", name: "Olive Oil", quantity: "1 bottle", category: "Pantry", checked: false },
  { id: "3", name: "Chicken Breast", quantity: "2 lbs", category: "Meat", checked: true },
  { id: "4", name: "Basil", quantity: "1 bunch", category: "Herbs", checked: false },
  { id: "5", name: "Mozzarella", quantity: "8 oz", category: "Dairy", checked: false },
];

export default function Shopping() {
  const [items, setItems] = useState<Item[]>(initial);
  const [name, setName] = useState("");
  const [qty, setQty] = useState("");

  const toggle = (id: string) => setItems(items.map(i => i.id === id ? { ...i, checked: !i.checked } : i));
  const remove = (id: string) => setItems(items.filter(i => i.id !== id));
  const add = () => {
    if (!name.trim()) return;
    setItems([...items, { id: Date.now().toString(), name, quantity: qty || "1", category: "Other", checked: false }]);
    setName(""); setQty("");
  };
  const categories = Array.from(new Set(items.map(i => i.category)));

  return (
    <View style={styles.container}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.addCard}>
          <View style={styles.addRow}><Ionicons name="cart-outline" size={20} color="#b91c1c" /><Text style={styles.addTitle}>Add Item</Text></View>
          <TextInput placeholder="Item name..." value={name} onChangeText={setName} style={styles.input} placeholderTextColor="#9ca3af" />
          <TextInput placeholder="Quantity..." value={qty} onChangeText={setQty} style={styles.input} placeholderTextColor="#9ca3af" />
          <Pressable onPress={add} style={styles.addBtnWrap}>
            <LinearGradient colors={["#f59e0b", "#b91c1c"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.addBtn}>
              <Ionicons name="add" size={20} color="white" /><Text style={styles.addBtnText}>Add</Text>
            </LinearGradient>
          </Pressable>
        </View>

        <LinearGradient colors={["#f59e0b", "#b91c1c"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.listHeader}>
          <View><Text style={styles.listTitle}>My Shopping List</Text><Text style={styles.listSub}>{items.filter(i => !i.checked).length} items remaining</Text></View>
          <Pressable onPress={() => setItems(items.filter(i => !i.checked))} style={styles.clearBtn}><Text style={styles.clearText}>Clear Done</Text></Pressable>
        </LinearGradient>

        {categories.map(cat => (
          <View key={cat} style={styles.catSection}>
            <View style={styles.catHeader}><View style={styles.catDot} /><Text style={styles.catTitle}>{cat}</Text></View>
            {items.filter(i => i.category === cat).map(item => (
              <View key={item.id} style={[styles.itemRow, item.checked && styles.itemRowDone]}>
                <Pressable onPress={() => toggle(item.id)} style={[styles.check, item.checked && styles.checkDone]}>
                  {item.checked && <Ionicons name="checkmark" size={14} color="white" />}
                </Pressable>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.itemName, item.checked && styles.itemDone]}>{item.name}</Text>
                  <Text style={[styles.itemQty, item.checked && styles.itemDone]}>{item.quantity}</Text>
                </View>
                <Pressable onPress={() => remove(item.id)}><Ionicons name="trash-outline" size={18} color="#b91c1c" /></Pressable>
              </View>
            ))}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fef9f0" },
  content: { padding: 16, paddingBottom: 32 },
  addCard: { backgroundColor: "#fff", borderRadius: 16, padding: 16, marginBottom: 16, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 },
  addRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 12 },
  addTitle: { fontSize: 17, fontWeight: "700", color: "#111827" },
  input: { borderWidth: 2, borderColor: "#e5e7eb", borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 15, color: "#111827", marginBottom: 10 },
  addBtnWrap: { borderRadius: 12, overflow: "hidden" },
  addBtn: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 12 },
  addBtnText: { color: "white", fontWeight: "700", fontSize: 15 },
  listHeader: { borderRadius: 16, padding: 20, flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  listTitle: { color: "white", fontSize: 20, fontWeight: "700" },
  listSub: { color: "rgba(255,255,255,0.85)", fontSize: 13 },
  clearBtn: { backgroundColor: "rgba(255,255,255,0.2)", borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
  clearText: { color: "white", fontWeight: "600", fontSize: 13 },
  catSection: { marginBottom: 20 },
  catHeader: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 8 },
  catDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#b91c1c" },
  catTitle: { fontSize: 16, fontWeight: "700", color: "#111827" },
  itemRow: { flexDirection: "row", alignItems: "center", gap: 12, backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 8, borderWidth: 1, borderColor: "#fca5a5" },
  itemRowDone: { backgroundColor: "#f9fafb", borderColor: "#e5e7eb" },
  check: { width: 24, height: 24, borderRadius: 8, borderWidth: 2, borderColor: "#d1d5db", alignItems: "center", justifyContent: "center" },
  checkDone: { backgroundColor: "#16a34a", borderColor: "#16a34a" },
  itemName: { fontSize: 15, fontWeight: "600", color: "#111827" },
  itemQty: { fontSize: 13, color: "#6b7280" },
  itemDone: { color: "#9ca3af", textDecorationLine: "line-through" },
});
