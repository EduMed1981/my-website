import { usePreventScreenCapture } from "expo-screen-capture";

/**
 * Sperrt Screenshots und Bildschirmaufnahmen, solange die App geöffnet ist.
 * Auf Android verhindert das System die Aufnahme vollständig, auf iOS werden
 * Aufnahmen erkannt und das Bild geschwärzt.
 */
export function ScreenGuard() {
  usePreventScreenCapture("edumed");
  return null;
}
