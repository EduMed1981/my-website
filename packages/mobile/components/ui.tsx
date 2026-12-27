import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  type TextProps,
  View,
  type ViewProps,
} from "react-native";
import { Colors, Fonts } from "@/constants/theme";

const c = Colors.light;

export function Card({ style, children, ...rest }: ViewProps & { children?: ReactNode }) {
  return (
    <View style={[styles.card, style]} {...rest}>
      {children}
    </View>
  );
}

export function Title({ style, children, ...rest }: TextProps & { children?: ReactNode }) {
  return (
    <Text style={[styles.title, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Subtitle({ style, children, ...rest }: TextProps & { children?: ReactNode }) {
  return (
    <Text style={[styles.subtitle, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Body({ style, children, ...rest }: TextProps & { children?: ReactNode }) {
  return (
    <Text style={[styles.body, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Muted({ style, children, ...rest }: TextProps & { children?: ReactNode }) {
  return (
    <Text style={[styles.muted, style]} {...rest}>
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  variant = "primary",
  disabled,
  loading,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: "primary" | "secondary";
  disabled?: boolean;
  loading?: boolean;
  style?: ViewProps["style"];
}) {
  const isPrimary = variant === "primary";
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        isPrimary ? styles.buttonPrimary : styles.buttonSecondary,
        (disabled || loading) && { opacity: 0.6 },
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={isPrimary ? c.primaryForeground : c.primary} size="small" />
      ) : (
        <Text style={[styles.buttonLabel, { color: isPrimary ? c.primaryForeground : c.primary }]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** Dünner Fortschrittsbalken im Stil der Weboberfläche. */
export function ProgressBar({ value, total }: { value: number; total: number }) {
  const ratio = total > 0 ? Math.min(value / total, 1) : 0;
  return (
    <View style={styles.progressTrack}>
      <View style={[styles.progressFill, { width: `${ratio * 100}%` }]} />
    </View>
  );
}

export function Loader() {
  return (
    <View style={{ paddingVertical: 48, alignItems: "center" }}>
      <ActivityIndicator color={c.primary} />
    </View>
  );
}

export const styles = StyleSheet.create({
  card: {
    backgroundColor: c.card,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 10,
    padding: 16,
  },
  title: { fontFamily: Fonts.serif, fontSize: 26, lineHeight: 34, color: c.foreground },
  subtitle: { fontFamily: Fonts.serif, fontSize: 18, lineHeight: 26, color: c.foreground },
  body: { fontFamily: Fonts.sans, fontSize: 15, lineHeight: 23, color: c.foreground },
  muted: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20, color: c.mutedForeground },
  button: {
    height: 44,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  buttonPrimary: { backgroundColor: c.primary },
  buttonSecondary: { borderWidth: 1, borderColor: c.border, backgroundColor: "transparent" },
  buttonLabel: { fontFamily: Fonts.sansMedium, fontSize: 15 },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    backgroundColor: c.primarySoft,
    overflow: "hidden",
  },
  progressFill: { height: 4, borderRadius: 2, backgroundColor: c.primary },
});
