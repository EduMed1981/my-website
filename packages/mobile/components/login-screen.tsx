import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { Colors, Fonts } from "@/constants/theme";
import { Button, Muted, styles as ui } from "@/components/ui";
import { getDeviceId, getDeviceLabel } from "@/lib/api";
import { takeKickedNotice, useLogin } from "@/queries/auth";

const c = Colors.light;

export function LoginScreen() {
  const login = useLogin();
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [notice] = useState(() => takeKickedNotice());

  useEffect(() => {
    getDeviceId().then(setDeviceId);
  }, []);

  const error = login.error as { message?: string } | null;
  const ready =
    code.trim().length >= 3 && name.trim().length >= 2 && Boolean(deviceId);

  function submit() {
    if (!deviceId) return;
    login.mutate({
      code: code.trim(),
      name: name.trim(),
      deviceId,
      deviceLabel: getDeviceLabel(),
      platform: "mobile" as const,
    });
  }

  return (
    <SafeAreaView edges={["top", "left", "right", "bottom"]} style={s.screen}>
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
          <View style={s.brand}>
            <Ionicons name="medkit-outline" size={20} color={c.primary} />
            <Text style={s.brandName}>EduMed</Text>
          </View>

          <Text style={s.heading}>Anmeldung</Text>
          <Muted style={{ marginTop: 8 }}>
            Der Zugang zu den Videolektionen erfolgt über einen Einladungscode
            vom Dozenten.
          </Muted>

          {notice ? (
            <View style={s.notice}>
              <Text style={s.noticeText}>{notice}</Text>
            </View>
          ) : null}

          <View style={[ui.card, { marginTop: 24, gap: 16 }]}>
            <View>
              <Muted style={{ marginBottom: 6 }}>Zugangscode</Muted>
              <TextInput
                value={code}
                onChangeText={(value) => setCode(value.toUpperCase())}
                placeholder="MED-XXXX-XXXX"
                placeholderTextColor={c.mutedForeground}
                autoCapitalize="characters"
                autoCorrect={false}
                spellCheck={false}
                style={[s.input, s.inputMono]}
              />
            </View>

            <View>
              <Muted style={{ marginBottom: 6 }}>Vor- und Nachname</Muted>
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Anna Schmidt"
                placeholderTextColor={c.mutedForeground}
                autoCapitalize="words"
                autoCorrect={false}
                style={s.input}
                onSubmitEditing={() => ready && submit()}
                returnKeyType="go"
              />
              <Muted style={{ marginTop: 6, fontSize: 12 }}>
                Genau so, wie der Name beim Dozenten hinterlegt ist.
              </Muted>
            </View>

            {error ? (
              <View style={s.notice}>
                <Text style={s.noticeText}>
                  {error.message ?? "Anmeldung fehlgeschlagen"}
                </Text>
              </View>
            ) : null}

            <Button
              label="Anmelden"
              onPress={submit}
              disabled={!ready}
              loading={login.isPending}
            />
          </View>

          <Muted style={{ marginTop: 20, lineHeight: 19 }}>
            Ein Zugangscode gilt für ein Mobilgerät und einen Browser. Wenn du
            das Gerät wechseln möchtest, wende dich an den Dozenten.
          </Muted>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  content: { padding: 24, paddingTop: 48, paddingBottom: 48 },
  brand: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 32,
  },
  brandName: { fontFamily: Fonts.serif, fontSize: 20, color: c.foreground },
  heading: {
    fontFamily: Fonts.serif,
    fontSize: 27,
    lineHeight: 34,
    color: c.foreground,
  },
  input: {
    height: 44,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 8,
    paddingHorizontal: 12,
    backgroundColor: c.card,
    color: c.foreground,
    fontFamily: Fonts.sans,
    fontSize: 15,
  },
  inputMono: {
    fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace",
    letterSpacing: 1,
  },
  notice: {
    backgroundColor: "#FBEEEC",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginTop: 4,
  },
  noticeText: {
    fontFamily: Fonts.sans,
    fontSize: 13,
    lineHeight: 19,
    color: c.destructive,
  },
});
