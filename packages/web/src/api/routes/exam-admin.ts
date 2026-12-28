import { z } from "zod";
import { asc, eq, inArray, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { db } from "../database";
import * as schema from "../database/schema";
import { adminOnly } from "../middleware/auth";
import { elapsedOf, EXAM_LIMIT_MS, resultOf } from "../lib/exam-core";
import { parseExamPdf } from "../lib/exam-pdf";

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomPart(length: number) {
  let out = "";
  for (let i = 0; i < length; i += 1) out += ALPHABET[Math.floor(Math.random() * ALPHABET.length)];
  return out;
}

const questionInput = z.object({
  stem: z.string().trim().min(3).max(4000),
  options: z
    .array(z.object({ letter: z.string().regex(/^[A-H]$/), text: z.string().trim().min(1).max(1000) }))
    .min(2)
    .max(8),
  correct: z.array(z.string().regex(/^[A-H]$/)).min(1).max(8),
  explanation: z.string().trim().max(4000).default(""),
  images: z
    .array(z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(2_000_000))
    .max(6)
    .default([]),
});

/** Проверяет, что правильные буквы есть среди вариантов, и возвращает очищенную запись. */
function checkQuestion(q: z.infer<typeof questionInput>, label: string) {
  const letters = q.options.map((o) => o.letter);
  if (new Set(letters).size !== letters.length) {
    throw new ORPCError("BAD_REQUEST", { message: `${label}: doppelte Buchstaben bei den Antworten` });
  }
  const correct = [...new Set(q.correct)].sort();
  if (correct.some((l) => !letters.includes(l))) {
    throw new ORPCError("BAD_REQUEST", { message: `${label}: die richtige Antwort fehlt unter den Varianten` });
  }
  return {
    stem: q.stem,
    options: JSON.stringify([...q.options].sort((a, b) => a.letter.localeCompare(b.letter))),
    correct: JSON.stringify(correct),
    explanation: q.explanation,
    images: q.images,
  };
}

/** Lädt die Bilder einer Frage als data:-URLs in Reihenfolge. */
export async function loadQuestionImages(questionId: number): Promise<string[]> {
  const rows = await db
    .select({ mime: schema.examQuestionImages.mime, data: schema.examQuestionImages.data })
    .from(schema.examQuestionImages)
    .where(eq(schema.examQuestionImages.questionId, questionId))
    .orderBy(asc(schema.examQuestionImages.position));
  return rows.map((r) => `data:${r.mime};base64,${r.data}`);
}

export const examAdmin = {
  /** Übersicht: Fragenbank, Chargen und alle Codes mit Status und Ergebnis. */
  overview: adminOnly.handler(async () => {
    const now = Date.now();
    const [{ count }] = await db
      .select({ count: sql<number>`count(*)` })
      .from(schema.examQuestions);
    const batches = await db
      .select()
      .from(schema.examBatches)
      .orderBy(asc(schema.examBatches.id));
    const codes = await db.select().from(schema.examCodes).orderBy(asc(schema.examCodes.id));

    return {
      questionCount: Number(count),
      batches: batches.map((batch) => {
        const own = codes
          .filter((c) => c.batchId === batch.id)
          .map((c) => {
            const elapsed = Math.min(elapsedOf(c, now), EXAM_LIMIT_MS);
            return {
              id: c.id,
              code: c.code,
              status: c.status as "unused" | "active" | "finished",
              participantName: c.participantName ?? "",
              deviceLabel: c.deviceLabel ?? "",
              startedAt: c.startedAt,
              elapsedMs: c.status === "unused" ? 0 : elapsed,
              running: c.status === "active" && c.resumedAt != null,
              finishedAt: c.finishedAt,
              result: c.status === "finished" ? resultOf(c) : null,
            };
          });
        return {
          id: batch.id,
          label: batch.label ?? "",
          createdAt: batch.createdAt,
          total: own.length,
          unused: own.filter((c) => c.status === "unused").length,
          active: own.filter((c) => c.status === "active").length,
          finished: own.filter((c) => c.status === "finished").length,
          codes: own,
        };
      }),
    };
  }),

  /** Полный банк вопросов для просмотра и удаления. */
  questions: adminOnly.handler(async () => {
    const rows = await db
      .select()
      .from(schema.examQuestions)
      .orderBy(asc(schema.examQuestions.id));
    const counts = await db
      .select({
        questionId: schema.examQuestionImages.questionId,
        count: sql<number>`count(*)`,
      })
      .from(schema.examQuestionImages)
      .groupBy(schema.examQuestionImages.questionId);
    const imageCounts = new Map(counts.map((c) => [c.questionId, Number(c.count)]));
    return rows.map((q) => ({
      id: q.id,
      stem: q.stem,
      options: JSON.parse(q.options) as Array<{ letter: string; text: string }>,
      correct: JSON.parse(q.correct) as string[],
      explanation: q.explanation,
      imageCount: imageCounts.get(q.id) ?? 0,
    }));
  }),

  /** Новая партия кодов: каждый код — один участник, одно устройство, одна симуляция. */
  createBatch: adminOnly
    .input(
      z.object({
        count: z.number().int().min(1).max(300),
        label: z.string().trim().max(120).optional(),
      }),
    )
    .handler(async ({ input }) => {
      const existing = new Set(
        (await db.select({ code: schema.examCodes.code }).from(schema.examCodes)).map((r) => r.code),
      );
      const codes: string[] = [];
      while (codes.length < input.count) {
        const code = `EXM-${randomPart(4)}-${randomPart(4)}`;
        if (existing.has(code)) continue;
        existing.add(code);
        codes.push(code);
      }

      const [batch] = await db
        .insert(schema.examBatches)
        .values({ label: input.label || null })
        .returning();
      for (let i = 0; i < codes.length; i += 100) {
        await db
          .insert(schema.examCodes)
          .values(codes.slice(i, i + 100).map((code) => ({ batchId: batch.id, code })));
      }
      return { id: batch.id, codes };
    }),

  /** Удаляет партию вместе с кодами, сессиями и ответами. */
  deleteBatch: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    const codeRows = await db
      .select({ id: schema.examCodes.id })
      .from(schema.examCodes)
      .where(eq(schema.examCodes.batchId, input.id));
    const codeIds = codeRows.map((r) => r.id);
    if (codeIds.length) {
      await db.delete(schema.examAnswers).where(inArray(schema.examAnswers.codeId, codeIds));
      await db.delete(schema.examSessions).where(inArray(schema.examSessions.codeId, codeIds));
      await db.delete(schema.examCodes).where(inArray(schema.examCodes.id, codeIds));
    }
    await db.delete(schema.examBatches).where(eq(schema.examBatches.id, input.id));
    return { ok: true };
  }),

  /** Разбор PDF. Ничего не сохраняет — админ смотрит превью и подтверждает импорт. */
  parsePdf: adminOnly
    .input(z.object({ fileBase64: z.string().min(10).max(70_000_000) }))
    .handler(async ({ input }) => {
      let buffer: Buffer;
      try {
        buffer = Buffer.from(input.fileBase64, "base64");
      } catch {
        throw new ORPCError("BAD_REQUEST", { message: "Die Datei konnte nicht gelesen werden" });
      }
      if (buffer.subarray(0, 5).toString("latin1") !== "%PDF-") {
        throw new ORPCError("BAD_REQUEST", { message: "Das ist keine PDF-Datei" });
      }
      try {
        return await parseExamPdf(buffer);
      } catch {
        throw new ORPCError("BAD_REQUEST", { message: "Die PDF-Datei konnte nicht verarbeitet werden" });
      }
    }),

  /** Импорт подтверждённых вопросов (из PDF или добавленных вручную). */
  importQuestions: adminOnly
    .input(z.object({ questions: z.array(questionInput).min(1).max(1000) }))
    .handler(async ({ input }) => {
      const rows = input.questions.map((q, i) => checkQuestion(q, `Frage ${i + 1}`));
      let imageCount = 0;
      for (let i = 0; i < rows.length; i += 50) {
        const chunk = rows.slice(i, i + 50);
        const inserted = await db
          .insert(schema.examQuestions)
          .values(chunk.map(({ images: _images, ...row }) => row))
          .returning({ id: schema.examQuestions.id });
        const imageRows = inserted.flatMap((q, j) =>
          chunk[j].images.map((data, position) => ({
            questionId: q.id,
            position,
            mime: "image/jpeg",
            data: data.slice("data:image/jpeg;base64,".length),
          })),
        );
        imageCount += imageRows.length;
        for (let k = 0; k < imageRows.length; k += 50) {
          await db.insert(schema.examQuestionImages).values(imageRows.slice(k, k + 50));
        }
      }
      return { imported: rows.length, images: imageCount };
    }),

  /** Bilder einer Frage (nur bei Bedarf geladen, damit die Bank schnell bleibt). */
  questionImages: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    return loadQuestionImages(input.id);
  }),

  /** Ein Foto zu einer bestehenden Frage hinzufügen. */
  addQuestionImage: adminOnly
    .input(
      z.object({
        questionId: z.number().int(),
        image: z.string().regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/).max(2_000_000),
      }),
    )
    .handler(async ({ input }) => {
      const [question] = await db
        .select({ id: schema.examQuestions.id })
        .from(schema.examQuestions)
        .where(eq(schema.examQuestions.id, input.questionId))
        .limit(1);
      if (!question) throw new ORPCError("NOT_FOUND", { message: "Frage nicht gefunden" });
      const existing = await db
        .select({ position: schema.examQuestionImages.position })
        .from(schema.examQuestionImages)
        .where(eq(schema.examQuestionImages.questionId, input.questionId));
      if (existing.length >= 6) {
        throw new ORPCError("BAD_REQUEST", { message: "Maximal 6 Bilder pro Frage" });
      }
      const position = existing.reduce((max, r) => Math.max(max, r.position + 1), 0);
      await db.insert(schema.examQuestionImages).values({
        questionId: input.questionId,
        position,
        mime: "image/jpeg",
        data: input.image.slice("data:image/jpeg;base64,".length),
      });
      return { ok: true };
    }),

  /** Ein einzelnes Foto aus einer Frage entfernen (Index in der Reihenfolge der Bilder). */
  deleteQuestionImage: adminOnly
    .input(z.object({ questionId: z.number().int(), index: z.number().int().min(0) }))
    .handler(async ({ input }) => {
      const rows = await db
        .select({ id: schema.examQuestionImages.id })
        .from(schema.examQuestionImages)
        .where(eq(schema.examQuestionImages.questionId, input.questionId))
        .orderBy(asc(schema.examQuestionImages.position));
      const target = rows[input.index];
      if (!target) throw new ORPCError("NOT_FOUND", { message: "Bild nicht gefunden" });
      await db.delete(schema.examQuestionImages).where(eq(schema.examQuestionImages.id, target.id));
      return { ok: true };
    }),

  deleteQuestion: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    await db.delete(schema.examQuestionImages).where(eq(schema.examQuestionImages.questionId, input.id));
    await db.delete(schema.examQuestions).where(eq(schema.examQuestions.id, input.id));
    return { ok: true };
  }),

  /** Массовое удаление: выбранные вопросы вместе с их картинками. */
  deleteQuestions: adminOnly
    .input(z.object({ ids: z.array(z.number().int()).min(1).max(5000) }))
    .handler(async ({ input }) => {
      const ids = [...new Set(input.ids)];
      await db.delete(schema.examQuestionImages).where(inArray(schema.examQuestionImages.questionId, ids));
      await db.delete(schema.examQuestions).where(inArray(schema.examQuestions.id, ids));
      return { ok: true, deleted: ids.length };
    }),
};
