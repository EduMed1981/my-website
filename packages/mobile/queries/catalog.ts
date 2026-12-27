import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "@/lib/api";

export function useCourses() {
  return useQuery(orpc.catalog.courses.queryOptions());
}

export function useCourse(id: number) {
  return useQuery({
    ...orpc.catalog.course.queryOptions({ input: { id } }),
    enabled: Number.isFinite(id) && id > 0,
  });
}

export function useLesson(id: number) {
  return useQuery({
    ...orpc.catalog.lesson.queryOptions({ input: { id } }),
    enabled: Number.isFinite(id) && id > 0,
  });
}

export function useSearch(query: string) {
  return useQuery({
    ...orpc.catalog.search.queryOptions({ input: { query } }),
    enabled: query.trim().length >= 2,
  });
}

export function useSummary() {
  return useQuery(orpc.catalog.summary.queryOptions());
}

export function useSetProgress() {
  const queryClient = useQueryClient();
  return useMutation(
    orpc.catalog.setProgress.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: orpc.catalog.key() });
      },
    }),
  );
}
