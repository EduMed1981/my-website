import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "../lib/api";

/** Состояние симуляции. Запрос идёт только при наличии токена экзамена. */
export function useExamState(enabled: boolean) {
  return useQuery({
    ...orpc.exam.state.queryOptions(),
    enabled,
    retry: false,
    refetchOnWindowFocus: true,
  });
}

export function useExamQuestion(position: number, enabled: boolean) {
  return useQuery({
    ...orpc.exam.question.queryOptions({ input: { position } }),
    enabled,
    retry: false,
  });
}

function useExamMutation<T extends { mutationOptions: (o?: any) => any }>(procedure: T) {
  const queryClient = useQueryClient();
  return useMutation(
    procedure.mutationOptions({
      onSettled: () => queryClient.invalidateQueries({ queryKey: orpc.exam.key() }),
    }),
  );
}

export const useExamLogin = () => useExamMutation(orpc.exam.login);
export const useExamStartOwn = () => useExamMutation(orpc.exam.startOwn);
export const useExamAnswer = () => useExamMutation(orpc.exam.answer);
export const useExamDontKnow = () => useExamMutation(orpc.exam.dontKnow);
export const useExamPostpone = () => useExamMutation(orpc.exam.postpone);
export const useExamInterrupt = () => useExamMutation(orpc.exam.interrupt);
export const useExamFinish = () => useExamMutation(orpc.exam.finish);
