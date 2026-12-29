import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";
import { authed } from "../middleware/auth";
import { examAuthed, examSession } from "../middleware/exam";
import {
  EXAM_LIMIT_MS,
  EXAM_QUESTION_COUNT,
  type ExamCodeRow,
  type ExamOption,
  elapsedOf,
  finalizeCode,
  isExactMatch,
  ownBatchId,
  ownCodeOf,
  questionIdsOf,
  resultOf,
  settleExpiry,
} from "../lib/exam-core";

/** Приводит ввод к виду EXM-XXXX-XXXX, с дефисами или без, в любом регистре. */
export function normalizeExamCode(value: string) {
  const compact = value.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const match = compact.match(/^EXM([A-Z0-9]{4})([A-Z0-9]{4})$/);
  return match ? `EXM-${match[1]}-${match[2]}` : value.trim().toUpperCase();
}

type AnswerRow = typeof schema.examAnswers.$inferSelect;

async function loadAnswers(codeId: number) {
  return db.select().from(schema.examAnswers).where(eq(schema.examAnswers.codeId, codeId));
}

async function pickQuestionIds(): Promise<number[]> {
  const rows = await db.select({ id: schema.examQuestions.id }).from(schema.examQuestions);
  const ids = rows.map((r) => r.id);
  // Перемешивание Фишера–Йейтса: 300 случайных из банка, а если банк меньше — весь банк.
  for (let i = ids.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, EXAM_QUESTION_COUNT);
}

async function stateView(code: ExamCodeRow, now: number) {
  const ids = questionIdsOf(code);
  const answers = await loadAnswers(code.id);
  const byPos = new Map<number, AnswerRow>(answers.map((a) => [a.position, a]));
  const items = ids.map((_, position) => {
    const a = byPos.get(position);
    const status = a ? a.status : "open";
    return { position, status: status as "open" | "answered" | "dontKnow" | "postponed" };
  });
  const remainingMs =
    code.status === "active" ? Math.max(0, EXAM_LIMIT_MS - elapsedOf(code, now)) : 0;
  return {
    status: code.status as "active" | "finished",
    participantName: code.participantName ?? "",
    total: ids.length,
    remainingMs,
    running: code.status === "active" && code.resumedAt != null,
    items,
    result: code.status === "finished" ? resultOf(code) : null,
  };
}

async function questionView(code: ExamCodeRow, position: number) {
  const ids = questionIdsOf(code);
  if (position < 0 || position >= ids.length) {
    throw new ORPCError("BAD_REQUEST", { message: "Diese Frage gibt es in der Simulation nicht" });
  }
  const [question] = await db
    .select()
    .from(schema.examQuestions)
    .where(eq(schema.examQuestions.id, ids[position]))
    .limit(1);
  if (!question) {
    throw new ORPCError("NOT_FOUND", { message: "Die Frage wurde aus der Bank entfernt" });
  }
  const [answer] = await db
    .select()
    .from(schema.examAnswers)
    .where(and(eq(schema.examAnswers.codeId, code.id), eq(schema.examAnswers.position, position)))
    .limit(1);

  const options = JSON.parse(question.options) as ExamOption[];
  const correct = JSON.parse(question.correct) as string[];
  const status = (answer?.status ?? "open") as "open" | "answered" | "dontKnow" | "postponed";
  const chosen = answer ? (JSON.parse(answer.chosen) as string[]) : [];
  const revealed = status === "answered" || status === "dontKnow";

  const images = (
    await db
      .select({ mime: schema.examQuestionImages.mime, data: schema.examQuestionImages.data })
      .from(schema.examQuestionImages)
      .where(eq(schema.examQuestionImages.questionId, question.id))
      .orderBy(asc(schema.examQuestionImages.position))
  ).map((r) => `data:${r.mime};base64,${r.data}`);

  return {
    position,
    total: ids.length,
    stem: question.stem,
    images,
    options,
    multiple: correct.length > 1,
    status,
    chosen,
    reveal: revealed
      ? {
          correct,
          explanation: question.explanation,
          isCorrect: status === "answered" && isExactMatch(chosen, correct),
        }
      : null,
  };
}

/** Общая часть для «Nicht wissen» и «Markieren»: запись нельзя менять, если ответ уже окончательный. */
async function setStatus(
  code: ExamCodeRow,
  position: number,
  status: "dontKnow" | "postponed",
  chosen: string[],
) {
  const ids = questionIdsOf(code);
  if (position < 0 || position >= ids.length) {
    throw new ORPCError("BAD_REQUEST", { message: "Diese Frage gibt es in der Simulation nicht" });
  }
  const [existing] = await db
    .select()
    .from(schema.examAnswers)
    .where(and(eq(schema.examAnswers.codeId, code.id), eq(schema.examAnswers.position, position)))
    .limit(1);
  if (existing && (existing.status === "answered" || existing.status === "dontKnow")) {
    throw new ORPCError("CONFLICT", { message: "Diese Frage ist bereits beantwortet" });
  }
  const values = { status, chosen: JSON.stringify(chosen), answeredAt: Date.now() };
  if (existing) {
    await db.update(schema.examAnswers).set(values).where(eq(schema.examAnswers.id, existing.id));
  } else {
    await db.insert(schema.examAnswers).values({ codeId: code.id, position, ...values });
  }
}

export const exam = {
  /**
   * Вход по коду экзамена. Первый вход привязывает код к устройству и запускает симуляцию;
   * повторный вход с того же устройства продолжает её с места остановки.
   */
  login: base
    .input(
      z.object({
        code: z.string().min(3).max(40),
        name: z.string().trim().max(60).optional(),
        deviceId: z.string().trim().min(8).max(64),
        deviceLabel: z.string().trim().max(120).optional(),
      }),
    )
    .handler(async ({ input }) => {
      const value = normalizeExamCode(input.code);
      // Коды студентов с видео-доступом выдаются автоматически и не вводятся вручную.
      if (value.startsWith("STU-")) throw new ORPCError("NOT_FOUND", { message: "Prüfungscode nicht gefunden" });
      const [row] = await db
        .select()
        .from(schema.examCodes)
        .where(eq(schema.examCodes.code, value))
        .limit(1);
      if (!row) throw new ORPCError("NOT_FOUND", { message: "Prüfungscode nicht gefunden" });

      const now = Date.now();
      let current: ExamCodeRow = row;
      const name = input.name?.trim() || null;

      if (row.status === "unused") {
        const questionIds = await pickQuestionIds();
        if (questionIds.length === 0) {
          throw new ORPCError("FORBIDDEN", { message: "Die Fragenbank ist leer. Bitte wende dich an den Dozenten." });
        }
        const [started] = await db
          .update(schema.examCodes)
          .set({
            status: "active",
            deviceId: input.deviceId,
            deviceLabel: input.deviceLabel ?? null,
            participantName: name,
            questionIds: JSON.stringify(questionIds),
            startedAt: now,
            elapsedMs: 0,
            resumedAt: now,
          })
          .where(and(eq(schema.examCodes.id, row.id), eq(schema.examCodes.status, "unused")))
          .returning();
        if (!started) throw new ORPCError("CONFLICT", { message: "Der Code wurde gerade verwendet. Bitte versuche es erneut." });
        current = started;
      } else {
        current = await settleExpiry(row, now);
        if (current.status === "active") {
          if (current.deviceId !== input.deviceId) {
            throw new ORPCError("FORBIDDEN", {
              message: "Dieser Prüfungscode ist auf einem anderen Gerät aktiv.",
            });
          }
          const patch: Partial<typeof schema.examCodes.$inferInsert> = {};
          if (current.resumedAt == null) patch.resumedAt = now;
          if (name && !current.participantName) patch.participantName = name;
          if (Object.keys(patch).length) {
            const [updated] = await db
              .update(schema.examCodes)
              .set(patch)
              .where(eq(schema.examCodes.id, current.id))
              .returning();
            current = updated;
          }
        } else if (name && !current.participantName) {
          const [updated] = await db
            .update(schema.examCodes)
            .set({ participantName: name })
            .where(eq(schema.examCodes.id, current.id))
            .returning();
          current = updated;
        }
      }

      // Одна сессия на код: прежние токены (другая вкладка, прерванная сессия) перестают работать.
      await db.delete(schema.examSessions).where(eq(schema.examSessions.codeId, current.id));
      const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
      await db.insert(schema.examSessions).values({ token, codeId: current.id });

      return { token, state: await stateView(current, Date.now()) };
    }),

  /**
   * Симуляция для студента с видео-доступом: без кода, одна на пользователя.
   * Повторный вызов продолжает незавершённую симуляцию; завершённая отдаётся как результат.
   */
  startOwn: authed.handler(async ({ context }) => {
    const user = context.user;
    if (user.role !== "student") {
      throw new ORPCError("FORBIDDEN", { message: "Die Prüfung steht nur Studierenden mit Zugang zur Verfügung." });
    }
    const codeValue = ownCodeOf(user.id);
    const findCode = async () => {
      const [row] = await db
        .select()
        .from(schema.examCodes)
        .where(eq(schema.examCodes.code, codeValue))
        .limit(1);
      return row;
    };

    let row = await findCode();
    if (!row) {
      const batchId = await ownBatchId();
      await db
        .insert(schema.examCodes)
        .values({ batchId, code: codeValue, status: "unused", participantName: user.name })
        .onConflictDoNothing();
      row = await findCode();
      if (!row) throw new ORPCError("CONFLICT", { message: "Die Simulation konnte nicht angelegt werden. Bitte versuche es erneut." });
    }

    const now = Date.now();
    let current: ExamCodeRow = await settleExpiry(row, now);
    if (current.status === "unused") {
      const questionIds = await pickQuestionIds();
      if (questionIds.length === 0) {
        throw new ORPCError("FORBIDDEN", { message: "Die Fragenbank ist leer. Bitte wende dich an den Dozenten." });
      }
      const [started] = await db
        .update(schema.examCodes)
        .set({
          status: "active",
          participantName: user.name,
          questionIds: JSON.stringify(questionIds),
          startedAt: now,
          elapsedMs: 0,
          resumedAt: now,
        })
        .where(and(eq(schema.examCodes.id, current.id), eq(schema.examCodes.status, "unused")))
        .returning();
      if (started) current = started;
    } else if (current.status === "active" && current.resumedAt == null) {
      const [resumed] = await db
        .update(schema.examCodes)
        .set({ resumedAt: now })
        .where(eq(schema.examCodes.id, current.id))
        .returning();
      if (resumed) current = resumed;
    }

    // Одна сессия на симуляцию: прежние токены (другая вкладка, прерванная сессия) перестают работать.
    await db.delete(schema.examSessions).where(eq(schema.examSessions.codeId, current.id));
    const token = crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
    await db.insert(schema.examSessions).values({ token, codeId: current.id });

    return { token, state: await stateView(current, Date.now()) };
  }),

  /** Текущее состояние: таймер, карта вопросов, результат после завершения. */
  state: examSession.handler(async ({ context }) => {
    return stateView(context.exam, Date.now());
  }),

  /** Вопрос по позиции. Правильный ответ и пояснение открываются только после ответа или «Nicht wissen». */
  question: examAuthed
    .input(z.object({ position: z.number().int().min(0) }))
    .handler(async ({ input, context }) => {
      return questionView(context.exam, input.position);
    }),

  /** Ответ. Для вопроса с несколькими правильными вариантами — набор букв целиком. */
  answer: examAuthed
    .input(
      z.object({
        position: z.number().int().min(0),
        chosen: z.array(z.string().regex(/^[A-H]$/)).min(1).max(8),
      }),
    )
    .handler(async ({ input, context }) => {
      const code = context.exam;
      const view = await questionView(code, input.position);
      if (view.status === "answered" || view.status === "dontKnow") {
        throw new ORPCError("CONFLICT", { message: "Diese Frage ist bereits beantwortet" });
      }
      const letters = new Set(view.options.map((o) => o.letter));
      const chosen = [...new Set(input.chosen)].sort();
      if (chosen.some((l) => !letters.has(l))) {
        throw new ORPCError("BAD_REQUEST", { message: "Diese Antwortmöglichkeit gibt es nicht" });
      }

      const [existing] = await db
        .select()
        .from(schema.examAnswers)
        .where(and(eq(schema.examAnswers.codeId, code.id), eq(schema.examAnswers.position, input.position)))
        .limit(1);
      const values = { status: "answered", chosen: JSON.stringify(chosen), answeredAt: Date.now() };
      if (existing) {
        await db.update(schema.examAnswers).set(values).where(eq(schema.examAnswers.id, existing.id));
      } else {
        await db.insert(schema.examAnswers).values({ codeId: code.id, position: input.position, ...values });
      }
      return questionView(code, input.position);
    }),

  /** «Nicht wissen»: окончательно неверно, но пояснение показываем. */
  dontKnow: examAuthed
    .input(z.object({ position: z.number().int().min(0) }))
    .handler(async ({ input, context }) => {
      await setStatus(context.exam, input.position, "dontKnow", []);
      return questionView(context.exam, input.position);
    }),

  /** «Als unbeantwortet markieren»: вопрос можно вернуть позже. */
  postpone: examAuthed
    .input(z.object({ position: z.number().int().min(0) }))
    .handler(async ({ input, context }) => {
      await setStatus(context.exam, input.position, "postponed", []);
      return { ok: true };
    }),

  /** «Prüfung unterbrechen»: таймер останавливается, сессия закрывается, состояние сохраняется. */
  interrupt: examAuthed.handler(async ({ context }) => {
    const code = context.exam;
    const now = Date.now();
    await db
      .update(schema.examCodes)
      .set({
        elapsedMs: Math.min(elapsedOf(code, now), EXAM_LIMIT_MS),
        resumedAt: null,
      })
      .where(eq(schema.examCodes.id, code.id));
    await db.delete(schema.examSessions).where(eq(schema.examSessions.codeId, code.id));
    return { ok: true };
  }),

  /** «Prüfung beenden»: завершает симуляцию в любой момент и возвращает результат. */
  finish: examSession.handler(async ({ context }) => {
    const finished = await finalizeCode(context.exam, Date.now());
    return { result: resultOf(finished) };
  }),
};
