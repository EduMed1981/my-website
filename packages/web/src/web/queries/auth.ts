import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc, setToken } from "../lib/api";
import { useAuthToken } from "../hooks/use-auth-token";

export function useMe() {
  const token = useAuthToken();
  return useQuery({
    ...orpc.auth.me.queryOptions(),
    enabled: Boolean(token),
    retry: false,
    staleTime: 60_000,
  });
}

export function useLogin() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.auth.login.mutationOptions({
      onSuccess: (data) => {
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
        setToken(null);
        queryClient.clear();
      },
    }),
  );
}
