import { and, eq, inArray } from "drizzle-orm";
import { db } from "../database";
import * as schema from "../database/schema";

/** Лимит симуляции: 3 часа, считается только пока экзамен не на паузе. */
export const EXAM_LIMIT_MS = 6 * 60 * 60 * 1000;
/** Сколько вопросов выдаётся в одной симуляции. */
export const EXAM_QUESTION_COUNT = 300;

export type ExamCodeRow = typeof schema.examCodes.$inferSelect;

export interface ExamOption {
  letter: string;
  text: string;
}

/** Фактически прошедшее время в миллисекундах, с учётом текущего запуска таймера. */
export function elapsedOf(code: ExamCodeRow, now: number) {
  const running = code.resumedAt != null ? Math.max(0, now - code.resumedAt) : 0;
  return code.elapsedMs + running;
}

export function questionIdsOf(code: ExamCodeRow): number[] {
  try {
    const parsed = JSON.parse(code.questionIds ?? "[]");
    return Array.isArray(parsed) ? parsed.map(Number) : [];
  } catch {
    return [];
  }
}

/** Правильно ли выбран ровно правильный набор (ни больше, ни меньше). */
export function isExactMatch(chosen: string[], correct: string[]) {
  const a = [...new Set(chosen)].sort();
  const b = [...new Set(correct)].sort();
  return a.length === b.length && a.every((letter, i) => letter === b[i]);
}

/**
 * Фиксирует результат: подсчёт по всем позициям симуляции, остановка таймера, статус finished.
 * Идемпотентно — повторный вызов ничего не меняет.
 */
export async function finalizeCode(code: ExamCodeRow, now: number): Promise<ExamCodeRow> {
  if (code.status === "finished") return code;

  const ids = questionIdsOf(code);
  const answers = await db
    .select()
    .from(schema.examAnswers)
    .where(eq(schema.examAnswers.codeId, code.id));
  const questions = ids.length
    ? await db
        .select()
        .from(schema.examQuestions)
        .where(inArray(schema.examQuestions.id, ids))
    : [];
  const questionById = new Map(questions.map((q) => [q.id, q]));
  const answerByPos = new Map(answers.map((a) => [a.position, a]));

  let score = 0;
  ids.forEach((qid, position) => {
    const answer = answerByPos.get(position);
    const question = questionById.get(qid);
    if (!answer || answer.status !== "answered" || !question) return;
    const chosen = JSON.parse(answer.chosen) as string[];
    const correct = JSON.parse(question.correct) as string[];
    if (isExactMatch(chosen, correct)) score += 1;
  });

  const elapsed = Math.min(elapsedOf(code, now), EXAM_LIMIT_MS);
  const [updated] = await db
    .update(schema.examCodes)
    .set({
      status: "finished",
      elapsedMs: elapsed,
      resumedAt: null,
      finishedAt: now,
      score,
    })
    .where(and(eq(schema.examCodes.id, code.id), eq(schema.examCodes.status, code.status)))
    .returning();
  return updated ?? { ...code, status: "finished", finishedAt: now, score };
}

/** Если время вышло — завершает экзамен. Возвращает актуальную строку кода. */
export async function settleExpiry(code: ExamCodeRow, now: number): Promise<ExamCodeRow> {
  if (code.status === "active" && elapsedOf(code, now) >= EXAM_LIMIT_MS) {
    return finalizeCode(code, now);
  }
  return code;
}

export function resultOf(code: ExamCodeRow) {
  const total = questionIdsOf(code).length;
  const correct = code.score ?? 0;
  const percent = total > 0 ? Math.round((correct / total) * 100) : 0;
  return { correct, total, percent };
}

/** Служебная партия для симуляций студентов с видео-доступом (создаётся по требованию). */
export const OWN_BATCH_LABEL = "Studierende mit Zugang";

/** Код симуляции студента: один на пользователя, на вход не выдаётся. Префикс STU- не принимает /pruefung. */
export function ownCodeOf(userId: number) {
  return `STU-${userId}`;
}

export async function ownBatchId(): Promise<number> {
  const [found] = await db
    .select({ id: schema.examBatches.id })
    .from(schema.examBatches)
    .where(eq(schema.examBatches.label, OWN_BATCH_LABEL))
    .limit(1);
  if (found) return found.id;
  const [created] = await db
    .insert(schema.examBatches)
    .values({ label: OWN_BATCH_LABEL })
    .returning({ id: schema.examBatches.id });
  return created.id;
}

/** Удаляет попытку студента (код, ответы, сессии). Следующий старт создаст новую симуляцию. */
export async function deleteOwnAttempt(userId: number) {
  const [row] = await db
    .select({ id: schema.examCodes.id })
    .from(schema.examCodes)
    .where(eq(schema.examCodes.code, ownCodeOf(userId)))
    .limit(1);
  if (!row) return;
  await db.delete(schema.examAnswers).where(eq(schema.examAnswers.codeId, row.id));
  await db.delete(schema.examSessions).where(eq(schema.examSessions.codeId, row.id));
  await db.delete(schema.examCodes).where(eq(schema.examCodes.id, row.id));
}
