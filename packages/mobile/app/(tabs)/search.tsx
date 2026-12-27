import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Fonts } from "@/constants/theme";
import { Loader, Muted, styles as ui } from "@/components/ui";
import { useSearch } from "@/queries/catalog";

const c = Colors.light;

export default function SearchScreen() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const results = useSearch(query);
  const active = query.trim().length >= 2;

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={s.screen}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={0}
      >
        <ScrollView
          contentContainerStyle={s.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Text style={s.heading}>Suche</Text>
          <Muted style={{ marginTop: 6 }}>
            Suche nach Lektionen, Modulen und Kursen — mindestens zwei Zeichen.
          </Muted>

          <View style={s.inputRow}>
            <Ionicons name="search-outline" size={17} color={c.mutedForeground} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="z. B. Herz, Anatomie, EKG"
              placeholderTextColor={c.mutedForeground}
              autoCorrect={false}
              style={s.input}
              returnKeyType="search"
            />
            {query.length > 0 ? (
              <Pressable onPress={() => setQuery("")} hitSlop={8}>
                <Ionicons name="close-circle" size={18} color={c.mutedForeground} />
              </Pressable>
            ) : null}
          </View>

          {active && results.isLoading ? <Loader /> : null}

          {active && results.data?.length === 0 ? (
            <Muted style={{ marginTop: 28 }}>Keine Treffer für „{query.trim()}“.</Muted>
          ) : null}

          <View style={{ marginTop: 18, gap: 10 }}>
            {results.data?.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => router.push(`/lessons/${item.id}`)}
                style={({ pressed }) => [ui.card, pressed && { opacity: 0.7 }]}
              >
                <Muted style={s.crumbs}>
                  {item.courseTitle} · {item.moduleTitle}
                </Muted>
                <View style={s.titleRow}>
                  <Text style={s.itemTitle}>{item.title}</Text>
                  {item.completed ? (
                    <Ionicons name="checkmark-circle" size={17} color={c.success} />
                  ) : null}
                </View>
                {item.description ? (
                  <Muted style={{ marginTop: 4 }} numberOfLines={2}>
                    {item.description}
                  </Muted>
                ) : null}
                {item.durationMin > 0 ? (
                  <Muted style={{ marginTop: 8 }}>{item.durationMin} Min.</Muted>
                ) : null}
              </Pressable>
            ))}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { padding: 20, paddingBottom: 40 },
  heading: { fontFamily: Fonts.serif, fontSize: 27, lineHeight: 34, color: c.foreground },
  inputRow: {
    marginTop: 18,
    height: 44,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 8,
    backgroundColor: c.card,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
  },
  input: {
    flex: 1,
    color: c.foreground,
    fontFamily: Fonts.sans,
    fontSize: 15,
    height: 44,
  },
  crumbs: { fontSize: 12 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 2 },
  itemTitle: {
    flex: 1,
    fontFamily: Fonts.serif,
    fontSize: 17,
    lineHeight: 24,
    color: c.foreground,
  },
});
