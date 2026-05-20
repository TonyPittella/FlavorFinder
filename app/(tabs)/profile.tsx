import { View, ScrollView, Text, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { AppHeader } from "../../components/AppHeader";

export default function Profile() {
  return (
    <View style={styles.container}>
      <AppHeader />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.profileCard}>
          <LinearGradient colors={["#f59e0b", "#b91c1c"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.banner} />
          <View style={styles.avatarRow}>
            <View style={styles.avatarWrap}>
              <View style={styles.avatar}><Ionicons name="person-outline" size={48} color="#9ca3af" /></View>
              <Pressable style={styles.editAvatar}><Ionicons name="pencil" size={12} color="white" /></Pressable>
            </View>
            <Pressable style={styles.editBtnWrap}>
              <LinearGradient colors={["#f59e0b", "#b91c1c"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.editBtn}>
                <Text style={styles.editBtnText}>Edit Profile</Text>
              </LinearGradient>
            </Pressable>
          </View>
          <View style={styles.userInfo}>
            <Text style={styles.userName}>John Doe</Text>
            <Text style={styles.userBio}>Home Chef & Food Enthusiast</Text>
          </View>
          <View style={styles.contactGrid}>
            {[
              { icon: "mail-outline", label: "Email", value: "john.doe@example.com", colors: ["#f59e0b", "#b91c1c"] as const },
              { icon: "call-outline", label: "Phone", value: "+1 (555) 123-4567", colors: ["#f59e0b", "#b91c1c"] as const },
              { icon: "location-outline", label: "Location", value: "San Francisco, CA", colors: ["#f59e0b", "#b91c1c"] as const },
            ].map(item => (
              <View key={item.label} style={styles.contactItem}>
                <LinearGradient colors={item.colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.contactIcon}>
                  <Ionicons name={item.icon as any} size={16} color="white" />
                </LinearGradient>
                <View><Text style={styles.contactLabel}>{item.label}</Text><Text style={styles.contactValue}>{item.value}</Text></View>
              </View>
            ))}
          </View>
        </View>

        <View style={styles.prefCard}>
          <Text style={styles.prefTitle}>Preferences</Text>
          {[
            { label: "Dietary Restrictions", value: "None set" },
            { label: "Cuisine Preferences", value: "Italian, Asian, Mexican" },
            { label: "Skill Level", value: "Intermediate" },
          ].map(p => (
            <View key={p.label} style={styles.prefRow}>
              <View><Text style={styles.prefLabel}>{p.label}</Text><Text style={styles.prefValue}>{p.value}</Text></View>
              <Pressable><Text style={styles.prefEdit}>Edit</Text></Pressable>
            </View>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fef9f0" },
  content: { padding: 16, paddingBottom: 32 },
  profileCard: { backgroundColor: "#fff", borderRadius: 20, overflow: "hidden", marginBottom: 16, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, shadowRadius: 8, elevation: 4 },
  banner: { height: 100 },
  avatarRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", paddingHorizontal: 20, marginTop: -48, marginBottom: 16 },
  avatarWrap: { position: "relative" },
  avatar: { width: 96, height: 96, borderRadius: 48, backgroundColor: "#f3f4f6", borderWidth: 4, borderColor: "white", alignItems: "center", justifyContent: "center" },
  editAvatar: { position: "absolute", bottom: 0, right: 0, backgroundColor: "#b91c1c", borderRadius: 12, padding: 6 },
  editBtnWrap: { borderRadius: 24, overflow: "hidden", marginBottom: 8 },
  editBtn: { paddingHorizontal: 20, paddingVertical: 10 },
  editBtnText: { color: "white", fontWeight: "700", fontSize: 14 },
  userInfo: { paddingHorizontal: 20, marginBottom: 16 },
  userName: { fontSize: 22, fontWeight: "800", color: "#111827" },
  userBio: { fontSize: 14, color: "#9ca3af", marginTop: 2 },
  contactGrid: { padding: 16, gap: 12 },
  contactItem: { flexDirection: "row", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, backgroundColor: "#fef9f0", borderWidth: 1, borderColor: "#fde68a" },
  contactIcon: { padding: 8, borderRadius: 10 },
  contactLabel: { fontSize: 12, color: "#9ca3af" },
  contactValue: { fontSize: 14, fontWeight: "600", color: "#111827", marginTop: 2 },
  prefCard: { backgroundColor: "#fff", borderRadius: 20, padding: 20, shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, shadowRadius: 8, elevation: 3 },
  prefTitle: { fontSize: 18, fontWeight: "700", color: "#111827", marginBottom: 16 },
  prefRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  prefLabel: { fontSize: 15, fontWeight: "600", color: "#111827" },
  prefValue: { fontSize: 13, color: "#9ca3af", marginTop: 2 },
  prefEdit: { color: "#b91c1c", fontWeight: "600", fontSize: 14 },
});
