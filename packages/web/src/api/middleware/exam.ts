import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";
import { type ExamCodeRow, settleExpiry } from "../lib/exam-core";

/** Токен экзамена: заголовок x-exam-token. Основной токен (Authorization) сюда не подходит. */
export function readExamToken(headers: Headers): string | null {
  const value = headers.get("x-exam-token")?.trim() ?? "";
  return value || null;
}

/**
 * Любая процедура экзамена с токеном сессии. Не требует статуса active,
 * поэтому state и finish работают и для завершённой симуляции.
 */
export const examSession = base.use(async ({ context, next }) => {
  const token = readExamToken(context.headers);
  if (!token) throw new ORPCError("UNAUTHORIZED", { message: "Anmeldung mit Prüfungscode erforderlich" });

  const rows = await db
    .select({ code: schema.examCodes })
    .from(schema.examSessions)
    .innerJoin(schema.examCodes, eq(schema.examCodes.id, schema.examSessions.codeId))
    .where(eq(schema.examSessions.token, token))
    .limit(1);

  const row = rows[0];
  if (!row) throw new ORPCError("UNAUTHORIZED", { message: "Die Sitzung ist abgelaufen. Bitte melde dich erneut an." });

  const code: ExamCodeRow = await settleExpiry(row.code, Date.now());
  return next({ context: { exam: code, examToken: token } });
});

/**
 * Процедуры, которые меняют состояние симуляции. Завершённая или просроченная
 * симуляция их не принимает — клиент после ошибки перечитывает exam.state.
 */
export const examAuthed = examSession.use(async ({ context, next }) => {
  if (context.exam.status !== "active") {
    throw new ORPCError("FORBIDDEN", { message: "Die Prüfung ist bereits beendet." });
  }
  return next({ context });
});
