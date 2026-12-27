import { useEffect, useState } from "react";
import {
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as ScreenOrientation from "expo-screen-orientation";
import * as NavigationBar from "expo-navigation-bar";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Fonts } from "@/constants/theme";
import { Button, Loader, Muted, styles as ui } from "@/components/ui";
import { LessonPlayer } from "@/components/lesson-player";
import { useSession } from "@/components/session";
import { useLesson, useSetProgress } from "@/queries/catalog";

const c = Colors.light;

export default function LessonScreen() {
  const router = useRouter();
  const session = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const lessonId = Number(id);
  const query = useLesson(lessonId);
  const setProgress = useSetProgress();
  const [fullscreen, setFullscreen] = useState(false);

  // Vollbild: quer drehen und beim Verlassen wieder freigeben.
  useEffect(() => {
    if (Platform.OS === "web") return;
    const apply = async () => {
      try {
        if (fullscreen) {
          await ScreenOrientation.lockAsync(
            ScreenOrientation.OrientationLock.LANDSCAPE,
          );
        } else {
          await ScreenOrientation.unlockAsync();
        }
      } catch {
        /* Ausrichtung nicht verfügbar — Wiedergabe läuft trotzdem weiter. */
      }
    };
    void apply();
  }, [fullscreen]);

  // Android zeichnet edge-to-edge: im Vollbild die Systemleiste ausblenden,
  // damit sie die Zeitleiste des Spielers nicht überdeckt.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    const apply = async () => {
      try {
        if (fullscreen) {
          await NavigationBar.setVisibilityAsync("hidden");
        } else {
          await NavigationBar.setVisibilityAsync("visible");
        }
      } catch {
        /* Systemleiste nicht steuerbar — die Leiste bleibt dank Safe-Area sichtbar. */
      }
    };
    void apply();
  }, [fullscreen]);

  useEffect(() => {
    return () => {
      if (Platform.OS !== "android") return;
      void NavigationBar.setVisibilityAsync("visible").catch(() => undefined);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (Platform.OS === "web") return;
      void ScreenOrientation.unlockAsync().catch(() => undefined);
    };
  }, []);

  // Hardware-Zurück beendet zuerst das Vollbild.
  useEffect(() => {
    if (!fullscreen || Platform.OS !== "android") return;
    const subscription = BackHandler.addEventListener(
      "hardwareBackPress",
      () => {
        setFullscreen(false);
        return true;
      },
    );
    return () => subscription.remove();
  }, [fullscreen]);

  // Lektionswechsel beendet das Vollbild.
  useEffect(() => {
    setFullscreen(false);
  }, [lessonId]);

  const data = query.data;
  const mark = `${session.name} · ${session.code}`;

  const grouped: {
    moduleId: number;
    moduleTitle: string;
    items: NonNullable<typeof data>["outline"];
  }[] = [];
  for (const item of data?.outline ?? []) {
    let group = grouped.find((g) => g.moduleId === item.moduleId);
    if (!group) {
      group = {
        moduleId: item.moduleId,
        moduleTitle: item.moduleTitle,
        items: [],
      };
      grouped.push(group);
    }
    group.items.push(item);
  }

  return (
    <SafeAreaView
      edges={fullscreen ? [] : ["top", "left", "right", "bottom"]}
      style={[s.screen, fullscreen && s.screenFull]}
    >
      <StatusBar hidden={fullscreen} style="dark" />
      <ScrollView
        contentContainerStyle={fullscreen ? s.contentFull : s.content}
        showsVerticalScrollIndicator={false}
        scrollEnabled={!fullscreen}
      >
        {fullscreen ? null : (
          <Pressable onPress={() => router.back()} style={s.back} hitSlop={6}>
            <Ionicons name="chevron-back" size={16} color={c.mutedForeground} />
            <Muted numberOfLines={1}>
              {data?.lesson.courseTitle ?? "Zurück"}
            </Muted>
          </Pressable>
        )}

        {query.isLoading ? <Loader /> : null}
        {query.isError ? (
          <Text style={s.error}>Lektion nicht gefunden.</Text>
        ) : null}

        {data ? (
          <>
            {data.lesson.youtubeId ? (
              <LessonPlayer
                videoId={data.lesson.youtubeId}
                mark={mark}
                onEnded={() => {
                  if (!data.completed) {
                    setProgress.mutate({
                      lessonId: data.lesson.id,
                      completed: true,
                    });
                  }
                }}
                fullscreen={fullscreen}
                onToggleFullscreen={() => setFullscreen((value) => !value)}
              />
            ) : (
              <View style={s.noVideo}>
                <Ionicons
                  name="videocam-off-outline"
                  size={22}
                  color={c.mutedForeground}
                />
                <Muted style={{ marginTop: 8 }}>
                  Für diese Lektion ist noch kein Video hinterlegt.
                </Muted>
              </View>
            )}

            {fullscreen ? null : (
              <>
                <Text style={s.module}>{data.lesson.moduleTitle}</Text>
                <Text style={s.heading}>{data.lesson.title}</Text>
                {data.lesson.description ? (
                  <Muted style={{ marginTop: 10, lineHeight: 21 }}>
                    {data.lesson.description}
                  </Muted>
                ) : null}

                <Button
                  label={
                    data.completed
                      ? "Lektion abgeschlossen"
                      : "Als abgeschlossen markieren"
                  }
                  variant={data.completed ? "secondary" : "primary"}
                  loading={setProgress.isPending}
                  onPress={() =>
                    setProgress.mutate({
                      lessonId: data.lesson.id,
                      completed: !data.completed,
                    })
                  }
                  style={{ marginTop: 18 }}
                />

                <View style={s.navRow}>
                  {data.prev ? (
                    <Pressable
                      onPress={() =>
                        router.replace(`/lessons/${data.prev!.id}`)
                      }
                      style={({ pressed }) => [
                        s.navButton,
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Ionicons
                        name="chevron-back"
                        size={15}
                        color={c.primary}
                      />
                      <Text style={s.navLabel}>Zurück</Text>
                    </Pressable>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                  {data.next ? (
                    <Pressable
                      onPress={() =>
                        router.replace(`/lessons/${data.next!.id}`)
                      }
                      style={({ pressed }) => [
                        s.navButton,
                        pressed && { opacity: 0.7 },
                      ]}
                    >
                      <Text style={s.navLabel}>Nächste Lektion</Text>
                      <Ionicons
                        name="chevron-forward"
                        size={15}
                        color={c.primary}
                      />
                    </Pressable>
                  ) : (
                    <View style={{ flex: 1 }} />
                  )}
                </View>

                <Text style={s.outlineHeading}>Kursinhalt</Text>
                <View
                  style={[
                    ui.card,
                    { marginTop: 8, padding: 0, overflow: "hidden" },
                  ]}
                >
                  {grouped.map((group, groupIndex) => (
                    <View key={group.moduleId}>
                      <Text style={[s.groupTitle, groupIndex > 0 && s.divider]}>
                        {group.moduleTitle}
                      </Text>
                      {group.items.map((item) => {
                        const current = item.id === data.lesson.id;
                        return (
                          <Pressable
                            key={item.id}
                            onPress={() =>
                              !current && router.replace(`/lessons/${item.id}`)
                            }
                            style={({ pressed }) => [
                              s.outlineRow,
                              current && s.outlineRowCurrent,
                              pressed &&
                                !current && { backgroundColor: c.muted },
                            ]}
                          >
                            <Ionicons
                              name={
                                item.completed
                                  ? "checkmark-circle"
                                  : "ellipse-outline"
                              }
                              size={15}
                              color={
                                item.completed ? c.success : c.mutedForeground
                              }
                              style={{ marginTop: 3 }}
                            />
                            <Text
                              style={[
                                s.outlineTitle,
                                current && { color: c.primary },
                              ]}
                              numberOfLines={2}
                            >
                              {item.title}
                            </Text>
                            {item.durationMin > 0 ? (
                              <Muted style={{ fontSize: 12 }}>
                                {item.durationMin} Min.
                              </Muted>
                            ) : null}
                          </Pressable>
                        );
                      })}
                    </View>
                  ))}
                </View>
              </>
            )}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  screenFull: { backgroundColor: "#000" },
  content: { padding: 20, paddingBottom: 40 },
  contentFull: { flexGrow: 1, padding: 0, backgroundColor: "#000" },
  back: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    marginBottom: 14,
  },
  noVideo: {
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    backgroundColor: c.muted,
    paddingVertical: 40,
    alignItems: "center",
  },
  module: {
    marginTop: 18,
    fontFamily: Fonts.sansMedium,
    fontSize: 11,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: c.primary,
  },
  heading: {
    marginTop: 4,
    fontFamily: Fonts.serif,
    fontSize: 24,
    lineHeight: 31,
    color: c.foreground,
  },
  navRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 14,
  },
  navButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 8,
  },
  navLabel: { fontFamily: Fonts.sansMedium, fontSize: 14, color: c.primary },
  outlineHeading: {
    marginTop: 26,
    fontFamily: Fonts.sansMedium,
    fontSize: 12,
    letterSpacing: 0.6,
    textTransform: "uppercase",
    color: c.mutedForeground,
  },
  groupTitle: {
    backgroundColor: c.muted,
    paddingHorizontal: 14,
    paddingVertical: 8,
    fontFamily: Fonts.sans,
    fontSize: 11,
    letterSpacing: 0.5,
    textTransform: "uppercase",
    color: c.mutedForeground,
  },
  divider: { borderTopWidth: 1, borderTopColor: c.border },
  outlineRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    paddingHorizontal: 14,
    paddingVertical: 11,
    backgroundColor: c.card,
    borderLeftWidth: 2,
    borderLeftColor: "transparent",
  },
  outlineRowCurrent: {
    backgroundColor: c.primarySoft,
    borderLeftColor: c.primary,
  },
  outlineTitle: {
    flex: 1,
    fontFamily: Fonts.sans,
    fontSize: 14,
    lineHeight: 20,
    color: c.foreground,
  },
  error: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    color: c.destructive,
    marginTop: 20,
  },
});
