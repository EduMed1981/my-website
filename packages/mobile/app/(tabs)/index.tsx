import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Fonts } from "@/constants/theme";
import { Loader, Muted, ProgressBar, styles as ui } from "@/components/ui";
import { useSession } from "@/components/session";
import { useCourses, useSummary } from "@/queries/catalog";

const c = Colors.light;

export default function CoursesScreen() {
  const router = useRouter();
  const session = useSession();
  const courses = useCourses();
  const summary = useSummary();

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={s.screen}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.brand}>
          <Ionicons name="medkit-outline" size={18} color={c.primary} />
          <Text style={s.brandName}>EduMed</Text>
        </View>

        <Text style={s.heading}>Hallo, {session.name.split(" ")[0]}</Text>
        <Muted style={{ marginTop: 6 }}>
          Videolektionen aus den medizinischen Fächern. Markiere abgeschlossene Lektionen — dein
          Fortschritt wird gespeichert.
        </Muted>

        {summary.data && summary.data.total > 0 ? (
          <View style={{ marginTop: 18 }}>
            <ProgressBar value={summary.data.done} total={summary.data.total} />
            <Muted style={{ marginTop: 6 }}>
              {summary.data.done} von {summary.data.total} Lektionen abgeschlossen
            </Muted>
          </View>
        ) : null}

        {courses.isLoading ? <Loader /> : null}

        {courses.isError ? (
          <Text style={s.error}>
            Die Kurse konnten nicht geladen werden. Bitte prüfe deine Internetverbindung.
          </Text>
        ) : null}

        {courses.data?.length === 0 ? (
          <Muted style={{ marginTop: 28 }}>
            Es wurden noch keine Kurse angelegt. Schau später wieder vorbei.
          </Muted>
        ) : null}

        <View style={{ marginTop: 22, gap: 12 }}>
          {courses.data?.map((course) => {
            return (
              <Pressable
                key={course.id}
                onPress={() => router.push(`/courses/${course.id}`)}
                style={({ pressed }) => [ui.card, pressed && s.pressed]}
              >
                {course.subject ? <Text style={s.subject}>{course.subject}</Text> : null}
                <Text style={s.cardTitle}>{course.title}</Text>
                {course.description ? (
                  <Muted style={{ marginTop: 6 }} numberOfLines={2}>
                    {course.description}
                  </Muted>
                ) : null}

                <View style={s.metaRow}>
                  <Ionicons name="play-circle-outline" size={15} color={c.mutedForeground} />
                  <Muted>{course.lessonCount} Lektionen</Muted>
                  {course.totalMinutes > 0 ? (
                    <>
                      <Text style={s.dot}>·</Text>
                      <Muted>{course.totalMinutes} Min.</Muted>
                    </>
                  ) : null}
                </View>

                <View style={{ marginTop: 12 }}>
                  <ProgressBar value={course.completedCount} total={course.lessonCount} />
                  <Muted style={{ marginTop: 6 }}>
                    {course.completedCount} von {course.lessonCount} abgeschlossen
                  </Muted>
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { padding: 20, paddingBottom: 40 },
  brand: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 22 },
  brandName: { fontFamily: Fonts.serif, fontSize: 16, color: c.foreground },
  heading: { fontFamily: Fonts.serif, fontSize: 27, lineHeight: 34, color: c.foreground },
  subject: {
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: c.primary,
    marginBottom: 4,
  },
  cardTitle: { fontFamily: Fonts.serif, fontSize: 19, lineHeight: 26, color: c.foreground },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 6, marginTop: 12 },
  dot: { color: c.mutedForeground, fontSize: 13 },
  pressed: { opacity: 0.7 },
  error: { fontFamily: Fonts.sans, fontSize: 13, color: c.destructive, marginTop: 24 },
});
