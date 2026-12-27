import Constants from "expo-constants";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Device from "expo-device";
import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { AppRouterClient } from "@template/web";

/**
 * Produktion: die App spricht immer mit dem Live-Server von EduMed.
 * In der Entwicklung (Expo-Vorschau) wird der Vorschau-Server verwendet,
 * damit neue API-Änderungen getestet werden können, bevor sie live sind.
 */
const PROD_API_URL = "https://www.edu-med.net";
const devApiUrl = Constants.expoConfig?.extra?.apiUrl ?? process.env.EXPO_PUBLIC_API_URL;

export const API_BASE_URL = String(
  (__DEV__ && devApiUrl ? devApiUrl : PROD_API_URL) ?? PROD_API_URL,
).replace(/\/+$/, "");

const TOKEN_KEY = "edumed_token";
const DEVICE_KEY = "edumed_device";

let tokenCache: string | null = null;
let deviceCache: string | null = null;

const listeners = new Set<() => void>();

export function subscribeToken(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getToken(): string | null {
  return tokenCache;
}

export async function setToken(token: string | null) {
  tokenCache = token;
  try {
    if (token) await AsyncStorage.setItem(TOKEN_KEY, token);
    else await AsyncStorage.removeItem(TOKEN_KEY);
  } catch {
    /* Speicher nicht verfügbar — Sitzung bleibt nur im Arbeitsspeicher */
  }
  listeners.forEach((listener) => listener());
}

/** Beim Start einmal aus dem Speicher laden. */
export async function restoreToken(): Promise<string | null> {
  try {
    const saved = await AsyncStorage.getItem(TOKEN_KEY);
    tokenCache = saved;
  } catch {
    tokenCache = null;
  }
  listeners.forEach((listener) => listener());
  return tokenCache;
}

function randomId() {
  let out = "";
  const alphabet = "abcdef0123456789";
  for (let i = 0; i < 32; i += 1) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

/** Stabiler Gerätefingerabdruck: ein Zugang = ein Mobilgerät. */
export async function getDeviceId(): Promise<string> {
  if (deviceCache) return deviceCache;
  try {
    const saved = await AsyncStorage.getItem(DEVICE_KEY);
    if (saved && saved.length >= 8) {
      deviceCache = saved;
      return saved;
    }
    const fresh = randomId();
    await AsyncStorage.setItem(DEVICE_KEY, fresh);
    deviceCache = fresh;
    return fresh;
  } catch {
    deviceCache = randomId();
    return deviceCache;
  }
}

/** Kurze, lesbare Gerätebezeichnung für die Verwaltung. */
export function getDeviceLabel(): string {
  const model = Device.modelName ?? Device.deviceName ?? "Mobilgerät";
  const os =
    Device.osName ?? (Platform.OS === "android" ? "Android" : Platform.OS === "ios" ? "iOS" : "App");
  return `${model} · ${os} (App)`;
}

const link = new RPCLink({
  url: `${API_BASE_URL}/api/rpc`,
  headers: () => (tokenCache ? { authorization: `Bearer ${tokenCache}` } : {}),
});

/** Direct typed client: await client.ping() */
export const client: AppRouterClient = createORPCClient(link);

/** TanStack Query helpers: useQuery(orpc.ping.queryOptions()) */
export const orpc = createTanstackQueryUtils(client);
