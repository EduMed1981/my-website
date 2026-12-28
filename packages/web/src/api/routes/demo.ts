import { timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { asc, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";

/** Demo-Prüfung: feste Anzahl Fragen. */
export const DEMO_EXAM_COUNT = 10;
/** Gültigkeit des Demo-Tokens. */
const DEMO_TTL_MS = 3 * 60 * 60 * 1000;

/** Schlüssel kommt aus dem bestehenden BETTER_AUTH_SECRET, eigener Secret ist nicht nötig. */
function demoKey() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret) throw new Error("BETTER_AUTH_SECRET fehlt");
  return crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"],
  );
}

const b64 = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url");

async function sealDemo(payload: { ids: number[]; exp: number }) {
  const body = b64(new TextEncoder().encode(JSON.stringify(payload)));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await demoKey(), new TextEncoder().encode(body)));
  return `${body}.${b64(sig)}`;
}

/** Проверяет подпись и срок, возвращает ID вопроса по позиции. Иначе — ошибка. */
async function demoQuestionId(token: string, index: number): Promise<number> {
  const [body, sig] = token.split(".");
  if (!body || !sig) throw new ORPCError("UNAUTHORIZED", { message: "Die Demo ist ungültig" });
  const expected = new Uint8Array(
    await crypto.subtle.sign("HMAC", await demoKey(), new TextEncoder().encode(body)),
  );
  const given = Buffer.from(sig, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) {
    throw new ORPCError("UNAUTHORIZED", { message: "Die Demo ist ungültig" });
  }
  const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as { ids: number[]; exp: number };
  if (Date.now() > payload.exp) throw new ORPCError("UNAUTHORIZED", { message: "Die Demo ist abgelaufen" });
  if (index < 0 || index >= payload.ids.length) {
    throw new ORPCError("BAD_REQUEST", { message: "Diese Frage gibt es in der Demo nicht" });
  }
  return payload.ids[index];
}

/**
 * Öffentlicher Demo-Zugang ohne Login. Nichts wird gespeichert:
 * Fragen werden zufällig gezogen, Antworten nur geprüft und nicht festgehalten.
 */
export const demo = {
  /** Veröffentlichte Kurse mit Modulen und Lektionen, ohne Videolinks. */
  courses: base.handler(async () => {
    const rows = await db
      .select({
        courseId: schema.courses.id,
        courseTitle: schema.courses.title,
        courseSubject: schema.courses.subject,
        courseDescription: schema.courses.description,
        coursePosition: schema.courses.position,
        moduleId: schema.modules.id,
        moduleTitle: schema.modules.title,
        modulePosition: schema.modules.position,
        lessonId: schema.lessons.id,
        lessonTitle: schema.lessons.title,
        lessonDescription: schema.lessons.description,
        lessonDuration: schema.lessons.durationMin,
        lessonPosition: schema.lessons.position,
        lessonHasVideo: schema.lessons.youtubeId,
      })
      .from(schema.courses)
      .leftJoin(schema.modules, eq(schema.modules.courseId, schema.courses.id))
      .leftJoin(schema.lessons, eq(schema.lessons.moduleId, schema.modules.id))
      .where(eq(schema.courses.published, true))
      .orderBy(
        asc(schema.courses.position),
        asc(schema.courses.id),
        asc(schema.modules.position),
        asc(schema.modules.id),
        asc(schema.lessons.position),
        asc(schema.lessons.id),
      );

    const courses: {
      id: number;
      title: string;
      subject: string | null;
      description: string | null;
      modules: {
        id: number;
        title: string;
        lessons: { id: number; title: string; description: string | null; durationMin: number; hasVideo: boolean }[];
      }[];
    }[] = [];

    for (const row of rows) {
      let course = courses.find((c) => c.id === row.courseId);
      if (!course) {
        course = {
          id: row.courseId,
          title: row.courseTitle,
          subject: row.courseSubject,
          description: row.courseDescription,
          modules: [],
        };
        courses.push(course);
      }
      if (row.moduleId == null) continue;
      let mod = course.modules.find((m) => m.id === row.moduleId);
      if (!mod) {
        mod = { id: row.moduleId, title: row.moduleTitle ?? "", lessons: [] };
        course.modules.push(mod);
      }
      if (row.lessonId != null) {
        mod.lessons.push({
          id: row.lessonId,
          title: row.lessonTitle ?? "",
          description: row.lessonDescription,
          durationMin: row.lessonDuration ?? 0,
          hasVideo: Boolean(row.lessonHasVideo),
        });
      }
    }
    return courses;
  }),

  /** Video-ID der Lektion für den Demo-Ausschnitt. Der Ausschnitt selbst wird im Browser gesteuert. */
  trailer: base
    .input(z.object({ lessonId: z.number().int() }))
    .handler(async ({ input }) => {
      const [row] = await db
        .select({
          title: schema.lessons.title,
          youtubeId: schema.lessons.youtubeId,
          coursePublished: schema.courses.published,
        })
        .from(schema.lessons)
        .innerJoin(schema.modules, eq(schema.modules.id, schema.lessons.moduleId))
        .innerJoin(schema.courses, eq(schema.courses.id, schema.modules.courseId))
        .where(eq(schema.lessons.id, input.lessonId))
        .limit(1);
      if (!row || !row.coursePublished) {
        throw new ORPCError("NOT_FOUND", { message: "Lektion nicht gefunden" });
      }
      return { title: row.title, youtubeId: row.youtubeId || null };
    }),

  /**
   * Старт демо-экзамена: 10 случайных вопросов, запечатанных в подписанный токен.
   * Сервер ничего не хранит; токен действует 3 часа и привязан только к этим вопросам.
   */
  examStart: base.handler(async () => {
    const rows = await db.select({ id: schema.examQuestions.id }).from(schema.examQuestions);
    const ids = rows.map((r) => r.id);
    for (let i = ids.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    const picked = ids.slice(0, DEMO_EXAM_COUNT);
    if (picked.length === 0) {
      throw new ORPCError("FORBIDDEN", { message: "Die Fragenbank ist leer." });
    }
    const token = await sealDemo({ ids: picked, exp: Date.now() + DEMO_TTL_MS });
    return { token, total: picked.length };
  }),

  /** Вопрос по позиции внутри демо. Чужие ID из банка недоступны. */
  examQuestion: base
    .input(z.object({ token: z.string().max(4000), index: z.number().int().min(0) }))
    .handler(async ({ input }) => {
      const questionId = await demoQuestionId(input.token, input.index);
      const [question] = await db
        .select()
        .from(schema.examQuestions)
        .where(eq(schema.examQuestions.id, questionId))
        .limit(1);
      if (!question) throw new ORPCError("NOT_FOUND", { message: "Die Frage wurde nicht gefunden" });

      const images = (
        await db
          .select({ mime: schema.examQuestionImages.mime, data: schema.examQuestionImages.data })
          .from(schema.examQuestionImages)
          .where(eq(schema.examQuestionImages.questionId, question.id))
          .orderBy(asc(schema.examQuestionImages.position))
      ).map((r) => `data:${r.mime};base64,${r.data}`);

      const options = JSON.parse(question.options) as { letter: string; text: string }[];
      const correct = JSON.parse(question.correct) as string[];
      return {
        stem: question.stem,
        images,
        options,
        multiple: correct.length > 1,
      };
    }),

  /** Проверка ответа на вопрос из демо. Ничего не сохраняет. */
  examCheck: base
    .input(
      z.object({
        token: z.string().max(4000),
        index: z.number().int().min(0),
        chosen: z.array(z.string().regex(/^[A-H]$/)).min(1).max(8),
      }),
    )
    .handler(async ({ input }) => {
      const questionId = await demoQuestionId(input.token, input.index);
      const [question] = await db
        .select()
        .from(schema.examQuestions)
        .where(eq(schema.examQuestions.id, questionId))
        .limit(1);
      if (!question) throw new ORPCError("NOT_FOUND", { message: "Die Frage wurde nicht gefunden" });
      const correct = (JSON.parse(question.correct) as string[]).slice().sort();
      const chosen = [...new Set(input.chosen)].sort();
      const isCorrect = chosen.length === correct.length && chosen.every((l, i) => l === correct[i]);
      return { isCorrect, correct, explanation: question.explanation };
    }),
};
