import { createContext, useContext, type ReactNode } from "react";
import { ActivityIndicator, Platform, View } from "react-native";
import { Colors } from "@/constants/theme";
import { LoginScreen } from "@/components/login-screen";
import { ScreenGuard } from "@/components/screen-guard";
import { useAuthToken, useMe } from "@/queries/auth";

const c = Colors.light;

export interface Session {
  id: number;
  name: string;
  role: string;
  code: string;
  platform: string;
}

const SessionContext = createContext<Session | null>(null);

/** Angemeldeter Teilnehmer — nur innerhalb des geschützten Bereichs verfügbar. */
export function useSession(): Session {
  const value = useContext(SessionContext);
  if (!value) throw new Error("useSession außerhalb des angemeldeten Bereichs verwendet");
  return value;
}

function Splash() {
  return (
    <View
      style={{
        flex: 1,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: c.background,
      }}
    >
      <ActivityIndicator color={c.primary} />
    </View>
  );
}

/**
 * Zugangsschutz: ohne gültige Sitzung erscheint ausschließlich der Anmeldebildschirm.
 * Die Sitzung wird alle 20 Sekunden geprüft (siehe `useMe`).
 */
export function SessionProvider({ children }: { children: ReactNode }) {
  const { token, ready } = useAuthToken();
  const me = useMe(Boolean(token));

  if (!ready) return <Splash />;
  if (!token) return <LoginScreen />;
  if (!me.data) return <Splash />;

  return (
    <SessionContext.Provider value={me.data}>
      {Platform.OS === "web" ? null : <ScreenGuard />}
      {children}
    </SessionContext.Provider>
  );
}
