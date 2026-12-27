import { Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Fonts } from "@/constants/theme";
import { Button, Muted, ProgressBar, styles as ui } from "@/components/ui";
import { useSession } from "@/components/session";
import { useLogout } from "@/queries/auth";
import { useSummary } from "@/queries/catalog";
import { getDeviceLabel } from "@/lib/api";

const c = Colors.light;

export default function AccountScreen() {
  const session = useSession();
  const summary = useSummary();
  const logout = useLogout();

  return (
    <SafeAreaView edges={["top", "left", "right"]} style={s.screen}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <Text style={s.heading}>Zugang</Text>

        <View style={[ui.card, { marginTop: 18, gap: 14 }]}>
          <Row icon="person-outline" label="Name" value={session.name} />
          <Row icon="key-outline" label="Zugangscode" value={session.code || "—"} mono />
          <Row icon="phone-portrait-outline" label="Dieses Gerät" value={getDeviceLabel()} />
        </View>

        {summary.data && summary.data.total > 0 ? (
          <View style={[ui.card, { marginTop: 12 }]}>
            <Muted>Fortschritt</Muted>
            <Text style={s.progressValue}>
              {summary.data.done} von {summary.data.total}
            </Text>
            <View style={{ marginTop: 10 }}>
              <ProgressBar value={summary.data.done} total={summary.data.total} />
            </View>
          </View>
        ) : null}

        <View style={[ui.card, { marginTop: 12, gap: 8 }]}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Ionicons name="shield-checkmark-outline" size={17} color={c.primary} />
            <Text style={s.noteTitle}>Geschützte Inhalte</Text>
          </View>
          <Muted style={{ lineHeight: 19 }}>
            {Platform.OS === "web"
              ? "Die Videolektionen sind persönlich gekennzeichnet und nur für dich bestimmt."
              : "Screenshots und Bildschirmaufnahmen sind in der App gesperrt. Jede Lektion ist mit deinem Namen gekennzeichnet."}
          </Muted>
        </View>

        <Button
          label="Abmelden"
          variant="secondary"
          onPress={() => logout.mutate({})}
          loading={logout.isPending}
          style={{ marginTop: 20 }}
        />

        <Muted style={{ marginTop: 14, lineHeight: 19 }}>
          Nach dem Abmelden kannst du dich mit deinem Code erneut auf diesem Gerät anmelden.
        </Muted>
      </ScrollView>
    </SafeAreaView>
  );
}

function Row({
  icon,
  label,
  value,
  mono,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  mono?: boolean;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
      <Ionicons name={icon} size={17} color={c.mutedForeground} style={{ marginTop: 2 }} />
      <View style={{ flex: 1 }}>
        <Muted style={{ fontSize: 12 }}>{label}</Muted>
        <Text style={[s.rowValue, mono && s.mono]}>{value}</Text>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { padding: 20, paddingBottom: 40 },
  heading: { fontFamily: Fonts.serif, fontSize: 27, lineHeight: 34, color: c.foreground },
  rowValue: { fontFamily: Fonts.sansMedium, fontSize: 15, color: c.foreground, marginTop: 1 },
  mono: { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", letterSpacing: 1 },
  progressValue: { fontFamily: Fonts.serif, fontSize: 22, color: c.foreground, marginTop: 4 },
  noteTitle: { fontFamily: Fonts.sansMedium, fontSize: 14, color: c.foreground },
});
