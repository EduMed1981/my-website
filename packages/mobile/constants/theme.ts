/**
 * EduMed-Farbtokens — identisch mit der Weboberfläche (design.md):
 * warmes Weiß, ein tiefes Blaugrün als einziger Akzent, dünne Linien, keine Schatten.
 * Die App läuft bewusst nur im hellen Modus, damit beide Plattformen gleich aussehen.
 */
const palette = {
  background: "#FBFBF9",
  foreground: "#16211F",
  card: "#FFFFFF",
  cardForeground: "#16211F",
  primary: "#12564F",
  primaryForeground: "#FFFFFF",
  primarySoft: "#E6F0EE",
  secondary: "#F2F3F0",
  secondaryForeground: "#16211F",
  muted: "#F2F3F0",
  mutedForeground: "#63706D",
  accent: "#E6F0EE",
  accentForeground: "#12564F",
  border: "#E3E5E1",
  destructive: "#A33A30",
  success: "#2F7D5B",
  warning: "#B4761F",
} as const;

export const Colors = {
  light: palette,
  dark: palette,
} as const;

export type ColorScheme = keyof typeof Colors;
export type ThemeColors = (typeof Colors)[ColorScheme];

/**
 * Schriften: Source Serif 4 für Überschriften, Poppins für Text und Bedienelemente.
 * Geladen in `app/_layout.tsx` über `useFonts`.
 */
export const Fonts = {
  serif: "SourceSerif4_600SemiBold",
  serifRegular: "SourceSerif4_400Regular",
  sans: "Poppins_400Regular",
  sansMedium: "Poppins_500Medium",
  sansSemiBold: "Poppins_600SemiBold",
  mono: "monospace",
} as const;
