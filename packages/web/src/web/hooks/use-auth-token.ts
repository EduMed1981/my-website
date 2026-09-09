import { useSyncExternalStore } from "react";
import { getToken, subscribeToken } from "../lib/api";

/** Текущий токен сессии как реактивное значение. */
export function useAuthToken() {
  return useSyncExternalStore(
    subscribeToken,
    () => getToken(),
    () => null,
  );
}
