import { useMutation, useQuery } from "@tanstack/react-query";
import { client, orpc } from "../lib/api";

/** Öffentlicher Demo-Kursbaum, ohne Login. */
export function useDemoCourses() {
  return useQuery(orpc.demo.courses.queryOptions({ staleTime: 60_000 }));
}

export function useDemoTrailer(lessonId: number | null) {
  return useQuery(
    orpc.demo.trailer.queryOptions({
      input: { lessonId: lessonId ?? 0 },
      enabled: lessonId != null,
      retry: false,
    }),
  );
}

export function useDemoExamStart() {
  return useMutation({ mutationFn: () => client.demo.examStart() });
}

export function useDemoExamQuestion(token: string, index: number) {
  return useQuery(
    orpc.demo.examQuestion.queryOptions({
      input: { token, index },
      retry: false,
      staleTime: Infinity,
    }),
  );
}

export function useDemoExamCheck() {
  return useMutation({
    mutationFn: (input: { token: string; index: number; chosen: string[] }) => client.demo.examCheck(input),
  });
}
