import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "../lib/api";

function useAdminMutation<T extends { mutationOptions: (o?: any) => any }>(procedure: T) {
  const queryClient = useQueryClient();
  return useMutation(
    procedure.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.admin.key() }),
    }),
  );
}

export function useAdminTree(enabled: boolean) {
  return useQuery({ ...orpc.admin.tree.queryOptions(), enabled });
}

export function useAdminCodes(enabled: boolean) {
  return useQuery({ ...orpc.admin.codes.queryOptions(), enabled });
}

export function useAdminStudents(enabled: boolean) {
  return useQuery({ ...orpc.admin.students.queryOptions(), enabled });
}

export function useAdminViews(enabled: boolean) {
  return useQuery({ ...orpc.admin.views.queryOptions(), enabled });
}

export const useReleaseDevice = () => useAdminMutation(orpc.admin.releaseDevice);
export const useUnbindStudent = () => useAdminMutation(orpc.admin.unbindStudent);
export const useResetStudentExam = () => useAdminMutation(orpc.admin.resetStudentExam);
export const useCreateCourse = () => useAdminMutation(orpc.admin.createCourse);
export const useUpdateCourse = () => useAdminMutation(orpc.admin.updateCourse);
export const useDeleteCourse = () => useAdminMutation(orpc.admin.deleteCourse);
export const useCreateModule = () => useAdminMutation(orpc.admin.createModule);
export const useDeleteModule = () => useAdminMutation(orpc.admin.deleteModule);
export const useCreateLesson = () => useAdminMutation(orpc.admin.createLesson);
export const useUpdateLesson = () => useAdminMutation(orpc.admin.updateLesson);
export const useDeleteLesson = () => useAdminMutation(orpc.admin.deleteLesson);
export const useCreateCode = () => useAdminMutation(orpc.admin.createCode);
export const useSetCodeRevoked = () => useAdminMutation(orpc.admin.setCodeRevoked);
export const useDeleteCode = () => useAdminMutation(orpc.admin.deleteCode);
