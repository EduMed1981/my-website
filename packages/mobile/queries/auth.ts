import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc, getToken, setToken, subscribeToken, restoreToken } from "@/lib/api";

/** Aktueller Sitzungstoken als React-State (Quelle der Wahrheit für den Zugangsschutz). */
export function useAuthToken() {
  const [token, setTokenState] = useState<string | null>(getToken());
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeToken(() => setTokenState(getToken()));
    restoreToken().then(() => {
      setTokenState(getToken());
      setReady(true);
    });
    return unsubscribe;
  }, []);

  return { token, ready };
}

/** Meldung, die nach einem erzwungenen Abmelden auf dem Login-Bildschirm erscheint. */
let kickedNotice: string | null = null;

export function setKickedNotice(message: string | null) {
  kickedNotice = message;
}

export function takeKickedNotice() {
  const value = kickedNotice;
  kickedNotice = null;
  return value;
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.auth.login.mutationOptions({
      onSuccess: async (data) => {
        await setToken(data.token);
        queryClient.clear();
      },
    }),
  );
}

/**
 * Laufende Sitzungsprüfung: alle 20 Sekunden. Wird der Zugang vom Dozenten
 * freigegeben oder von einem anderen Gerät übernommen, fliegt die App sofort raus.
 */
export function useMe(enabled: boolean) {
  const queryClient = useQueryClient();
  const query = useQuery({
    ...orpc.auth.me.queryOptions(),
    enabled,
    retry: false,
    refetchInterval: 20_000,
    refetchIntervalInBackground: true,
  });

  useEffect(() => {
    if (query.isError) {
      setKickedNotice(
        "Die Sitzung wurde beendet. Möglicherweise wurde der Zugang auf einem anderen Gerät verwendet.",
      );
      setToken(null).then(() => queryClient.clear());
    }
  }, [query.isError, queryClient]);

  return query;
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.auth.logout.mutationOptions({
      onSettled: async () => {
        await setToken(null);
        queryClient.clear();
      },
    }),
  );
}
