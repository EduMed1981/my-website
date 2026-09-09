import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "../lib/api";

export function useCourses() {
  return useQuery(orpc.catalog.courses.queryOptions({ staleTime: 15_000 }));
}

export function useCourse(id: number) {
  return useQuery(
    orpc.catalog.course.queryOptions({ input: { id }, enabled: Number.isFinite(id) }),
  );
}

export function useLesson(id: number) {
  return useQuery(
    orpc.catalog.lesson.queryOptions({ input: { id }, enabled: Number.isFinite(id) }),
  );
}

export function useSearchLessons(query: string) {
  return useQuery(
    orpc.catalog.search.queryOptions({
      input: { query },
      enabled: query.trim().length >= 2,
      staleTime: 10_000,
    }),
  );
}

export function useProgressSummary() {
  return useQuery(orpc.catalog.summary.queryOptions({ staleTime: 15_000 }));
}

export function useSetProgress() {
  const queryClient = useQueryClient();
  const lessonKey = orpc.catalog.lesson.key();
  return useMutation(
    orpc.catalog.setProgress.mutationOptions({
      onMutate: async ({ lessonId, completed }) => {
        await queryClient.cancelQueries({ queryKey: lessonKey });
        const previous = queryClient.getQueriesData({ queryKey: lessonKey });
        queryClient.setQueriesData({ queryKey: lessonKey }, (old: any) => {
          if (!old?.lesson) return old;
          return {
            ...old,
            completed: old.lesson.id === lessonId ? completed : old.completed,
            outline: old.outline?.map((item: any) =>
              item.id === lessonId ? { ...item, completed } : item,
            ),
          };
        });
        return { previous };
      },
      onError: (_err, _input, ctx) => {
        ctx?.previous?.forEach(([key, data]: [readonly unknown[], unknown]) =>
          queryClient.setQueryData(key, data),
        );
      },
      onSettled: () => {
        queryClient.invalidateQueries({ queryKey: orpc.catalog.key() });
      },
    }),
  );
}
