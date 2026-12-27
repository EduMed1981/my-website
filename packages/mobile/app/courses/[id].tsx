import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Fonts } from "@/constants/theme";
import { Loader, Muted, ProgressBar, styles as ui } from "@/components/ui";
import { useCourse } from "@/queries/catalog";

const c = Colors.light;

export default function CourseScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const query = useCourse(Number(id));

  const modules = query.data?.modules ?? [];
  const lessons = modules.flatMap((m) => m.lessons);
  const done = lessons.filter((l) => l.completed).length;

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={s.screen}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => router.back()} style={s.back} hitSlop={6}>
          <Ionicons name="chevron-back" size={16} color={c.mutedForeground} />
          <Muted>Kurse</Muted>
        </Pressable>

        {query.isLoading ? <Loader /> : null}

        {query.isError ? <Text style={s.error}>Kurs nicht gefunden.</Text> : null}

        {query.data ? (
          <>
            {query.data.course.subject ? (
              <Text style={s.subject}>{query.data.course.subject}</Text>
            ) : null}
            <Text style={s.heading}>{query.data.course.title}</Text>
            {query.data.course.description ? (
              <Muted style={{ marginTop: 8, lineHeight: 21 }}>
                {query.data.course.description}
              </Muted>
            ) : null}

            <View style={{ marginTop: 18 }}>
              <ProgressBar value={done} total={lessons.length} />
              <Muted style={{ marginTop: 6 }}>
                {done} von {lessons.length} Lektionen abgeschlossen
              </Muted>
            </View>

            <View style={{ marginTop: 26, gap: 18 }}>
              {modules.map((mod) => (
                <View key={mod.id}>
                  <Text style={s.moduleTitle}>{mod.title}</Text>
                  <View style={[ui.card, { marginTop: 8, padding: 0, overflow: "hidden" }]}>
                    {mod.lessons.length === 0 ? (
                      <Muted style={{ padding: 14 }}>Noch keine Lektionen in diesem Modul.</Muted>
                    ) : null}
                    {mod.lessons.map((lesson, index) => (
                      <Pressable
                        key={lesson.id}
                        onPress={() => router.push(`/lessons/${lesson.id}`)}
                        style={({ pressed }) => [
                          s.lessonRow,
                          index > 0 && s.lessonDivider,
                          pressed && { backgroundColor: c.muted },
                        ]}
                      >
                        <Ionicons
                          name={lesson.completed ? "checkmark-circle" : "play-circle-outline"}
                          size={19}
                          color={lesson.completed ? c.success : c.primary}
                          style={{ marginTop: 1 }}
                        />
                        <View style={{ flex: 1 }}>
                          <Text style={s.lessonTitle}>{lesson.title}</Text>
                          <View style={s.lessonMeta}>
                            {lesson.durationMin > 0 ? (
                              <Muted style={{ fontSize: 12 }}>{lesson.durationMin} Min.</Muted>
                            ) : null}
                            {!lesson.hasVideo ? (
                              <Muted style={{ fontSize: 12 }}>· Video folgt</Muted>
                            ) : null}
                          </View>
                        </View>
                        <Ionicons name="chevron-forward" size={15} color={c.mutedForeground} />
                      </Pressable>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { padding: 20, paddingBottom: 40 },
  back: { flexDirection: "row", alignItems: "center", gap: 2, marginBottom: 18 },
  subject: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: c.primary,
    marginBottom: 4,
  },
  heading: { fontFamily: Fonts.serif, fontSize: 26, lineHeight: 33, color: c.foreground },
  moduleTitle: {
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: c.mutedForeground,
  },
  lessonRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    backgroundColor: c.card,
  },
  lessonDivider: { borderTopWidth: 1, borderTopColor: c.border },
  lessonTitle: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 21, color: c.foreground },
  lessonMeta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 2 },
  error: { fontFamily: Fonts.sans, fontSize: 13, color: c.destructive, marginTop: 20 },
});
