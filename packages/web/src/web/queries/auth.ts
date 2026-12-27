import { useEffect } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc, setToken } from "../lib/api";
import { useAuthToken } from "../hooks/use-auth-token";

/**
 * Merker dafür, dass die Sitzung serverseitig beendet wurde
 * (Anmeldung auf einem anderen Gerät oder Code getrennt).
 */
let kickedNotice: string | null = null;

export function takeKickedNotice() {
  const notice = kickedNotice;
  kickedNotice = null;
  return notice;
}

/**
 * Sitzungsprüfung im Hintergrund: alle 20 Sekunden. Wird die Sitzung
 * ungültig, fliegt das Gerät sofort heraus und das Video stoppt,
 * weil der Player mit der Seite abgebaut wird.
 */
export function useMe() {
  const token = useAuthToken();
  const queryClient = useQueryClient();

  const query = useQuery({
    ...orpc.auth.me.queryOptions(),
    enabled: Boolean(token),
    retry: false,
    staleTime: 10_000,
    refetchInterval: token ? 20_000 : false,
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
  });

  const invalid = Boolean(token) && query.isError;

  useEffect(() => {
    if (!invalid) return;
    kickedNotice =
      "Die Sitzung wurde beendet, weil dieser Zugang auf einem anderen Gerät verwendet wurde.";
    setToken(null);
    queryClient.clear();
  }, [invalid, queryClient]);

  return query;
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.auth.login.mutationOptions({
      onSuccess: (data) => {
        kickedNotice = null;
        setToken(data.token);
        queryClient.clear();
      },
    }),
  );
}

export function useLogout() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.auth.logout.mutationOptions({
      onSettled: () => {
        kickedNotice = null;
        setToken(null);
        queryClient.clear();
      },
    }),
  );
}
