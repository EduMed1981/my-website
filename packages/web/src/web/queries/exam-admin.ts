import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { orpc } from "../lib/api";

export function useExamAdminOverview(enabled: boolean) {
  return useQuery({ ...orpc.examAdmin.overview.queryOptions(), enabled });
}

export function useExamAdminQuestions(enabled: boolean) {
  return useQuery({ ...orpc.examAdmin.questions.queryOptions(), enabled });
}

export function useExamQuestionImages(id: number, enabled: boolean) {
  return useQuery({ ...orpc.examAdmin.questionImages.queryOptions({ input: { id } }), enabled });
}

function useExamAdminMutation<T extends { mutationOptions: (o?: any) => any }>(procedure: T) {
  const queryClient = useQueryClient();
  return useMutation(
    procedure.mutationOptions({
      onSuccess: () => queryClient.invalidateQueries({ queryKey: orpc.examAdmin.key() }),
    }),
  );
}

export const useCreateExamBatch = () => useExamAdminMutation(orpc.examAdmin.createBatch);
export const useDeleteExamBatch = () => useExamAdminMutation(orpc.examAdmin.deleteBatch);
export const useImportExamQuestions = () => useExamAdminMutation(orpc.examAdmin.importQuestions);
export const useDeleteExamQuestion = () => useExamAdminMutation(orpc.examAdmin.deleteQuestion);
export const useDeleteExamQuestions = () => useExamAdminMutation(orpc.examAdmin.deleteQuestions);

/** Разбор PDF не меняет данные, поэтому без инвалидации. */
export function useParseExamPdf() {
  return useMutation(orpc.examAdmin.parsePdf.mutationOptions());
}

export const useAddExamQuestionImage = () => useExamAdminMutation(orpc.examAdmin.addQuestionImage);
export const useDeleteExamQuestionImage = () => useExamAdminMutation(orpc.examAdmin.deleteQuestionImage);
