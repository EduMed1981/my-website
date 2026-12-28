import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import { createTanstackQueryUtils } from "@orpc/tanstack-query";
import type { AppRouterClient } from "../../api";

const TOKEN_KEY = "edumed_token";
const EXAM_TOKEN_KEY = "edumed_exam_token";
const DEVICE_KEY = "edumed_device";

/** Stabiler Gerätefingerabdruck: bleibt im Browser gespeichert, ein Zugang = ein Gerät. */
export function getDeviceId(): string {
  try {
    const saved = localStorage.getItem(DEVICE_KEY);
    if (saved && saved.length >= 8) return saved;
    const fresh = crypto.randomUUID().replaceAll("-", "");
    localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch {
    return "no-storage-device";
  }
}

/** Kurze, lesbare Gerätebezeichnung für die Verwaltung. */
export function getDeviceLabel(): string {
  const ua = navigator.userAgent;
  const browser =
    /Edg\//.test(ua) ? "Edge"
    : /OPR\//.test(ua) ? "Opera"
    : /Chrome\//.test(ua) ? "Chrome"
    : /Firefox\//.test(ua) ? "Firefox"
    : /Safari\//.test(ua) ? "Safari"
    : "Browser";
  const os =
    /Android/.test(ua) ? "Android"
    : /iPhone|iPad|iPod/.test(ua) ? "iOS"
    : /Windows/.test(ua) ? "Windows"
    : /Mac OS X/.test(ua) ? "macOS"
    : /Linux/.test(ua) ? "Linux"
    : "";
  return os ? `${browser} · ${os}` : browser;
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

/** Токен экзамена хранится отдельно от основного входа и уходит в заголовке x-exam-token. */
export function getExamToken(): string | null {
  try {
    return localStorage.getItem(EXAM_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setExamToken(token: string | null) {
  try {
    if (token) localStorage.setItem(EXAM_TOKEN_KEY, token);
    else localStorage.removeItem(EXAM_TOKEN_KEY);
  } catch {
    /* приватный режим — просто игнорируем */
  }
}

const listeners = new Set<() => void>();

/** Подписка на изменение токена — источник истины для гейта авторизации. */
export function subscribeToken(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* приватный режим — просто игнорируем */
  }
  listeners.forEach((listener) => listener());
}

const link = new RPCLink({
  url: `${window.location.origin}/api/rpc`,
  headers: () => {
    const headers: Record<string, string> = {};
    const token = getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    const examToken = getExamToken();
    if (examToken) headers["x-exam-token"] = examToken;
    return headers;
  },
});

/** Direct typed client: await client.ping() */
export const client: AppRouterClient = createORPCClient(link);

/** TanStack Query helpers: useQuery(orpc.ping.queryOptions()) */
export const orpc = createTanstackQueryUtils(client);
