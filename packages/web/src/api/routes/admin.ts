import { z } from "zod";
import { and, asc, desc, eq, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { db } from "../database";
import * as schema from "../database/schema";
import { adminOnly } from "../middleware/auth";
import { normalizeCode } from "./auth";
import { deleteOwnAttempt } from "../lib/exam-core";

/** Принимает как ID, так и любую ссылку на YouTube. */
export function parseYoutubeId(value: string) {
  const raw = value.trim();
  if (!raw) return "";
  if (/^[\w-]{11}$/.test(raw)) return raw;
  const patterns = [
    /youtu\.be\/([\w-]{11})/,
    /[?&]v=([\w-]{11})/,
    /youtube\.com\/embed\/([\w-]{11})/,
    /youtube\.com\/shorts\/([\w-]{11})/,
    /youtube\.com\/live\/([\w-]{11})/,
  ];
  for (const p of patterns) {
    const m = raw.match(p);
    if (m) return m[1];
  }
  throw new ORPCError("BAD_REQUEST", { message: "Die YouTube-Video-ID konnte nicht erkannt werden" });
}

function randomCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
    if (i === 3) out += "-";
  }
  return `MED-${out}`;
}

export const admin = {
  /** Полное дерево курсов для админки. */
  tree: adminOnly.handler(async () => {
    const courses = await db
      .select()
      .from(schema.courses)
      .orderBy(asc(schema.courses.position), asc(schema.courses.id));
    const modules = await db
      .select()
      .from(schema.modules)
      .orderBy(asc(schema.modules.position), asc(schema.modules.id));
    const lessons = await db
      .select()
      .from(schema.lessons)
      .orderBy(asc(schema.lessons.position), asc(schema.lessons.id));

    return courses.map((course) => ({
      ...course,
      modules: modules
        .filter((m) => m.courseId === course.id)
        .map((m) => ({ ...m, lessons: lessons.filter((l) => l.moduleId === m.id) })),
    }));
  }),

  createCourse: adminOnly
    .input(
      z.object({
        title: z.string().trim().min(2).max(120),
        subject: z.string().trim().max(60).optional(),
        description: z.string().trim().max(600).optional(),
      }),
    )
    .handler(async ({ input }) => {
      const [{ maxPos }] = await db
        .select({ maxPos: sql<number>`coalesce(max(${schema.courses.position}), 0)` })
        .from(schema.courses);
      const [course] = await db
        .insert(schema.courses)
        .values({ ...input, position: Number(maxPos) + 1 })
        .returning();
      return course;
    }),

  updateCourse: adminOnly
    .input(
      z.object({
        id: z.number().int(),
        title: z.string().trim().min(2).max(120).optional(),
        subject: z.string().trim().max(60).optional(),
        description: z.string().trim().max(600).optional(),
        published: z.boolean().optional(),
      }),
    )
    .handler(async ({ input }) => {
      const { id, ...values } = input;
      const [course] = await db
        .update(schema.courses)
        .set(values)
        .where(eq(schema.courses.id, id))
        .returning();
      if (!course) throw new ORPCError("NOT_FOUND", { message: "Kurs nicht gefunden" });
      return course;
    }),

  deleteCourse: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    const mods = await db
      .select({ id: schema.modules.id })
      .from(schema.modules)
      .where(eq(schema.modules.courseId, input.id));
    for (const m of mods) {
      await db.delete(schema.lessons).where(eq(schema.lessons.moduleId, m.id));
      await db.delete(schema.modules).where(eq(schema.modules.id, m.id));
    }
    await db.delete(schema.courses).where(eq(schema.courses.id, input.id));
    return { ok: true };
  }),

  createModule: adminOnly
    .input(z.object({ courseId: z.number().int(), title: z.string().trim().min(2).max(120) }))
    .handler(async ({ input }) => {
      const [{ maxPos }] = await db
        .select({ maxPos: sql<number>`coalesce(max(${schema.modules.position}), 0)` })
        .from(schema.modules)
        .where(eq(schema.modules.courseId, input.courseId));
      const [mod] = await db
        .insert(schema.modules)
        .values({ ...input, position: Number(maxPos) + 1 })
        .returning();
      return mod;
    }),

  updateModule: adminOnly
    .input(z.object({ id: z.number().int(), title: z.string().trim().min(2).max(120) }))
    .handler(async ({ input }) => {
      const [mod] = await db
        .update(schema.modules)
        .set({ title: input.title })
        .where(eq(schema.modules.id, input.id))
        .returning();
      if (!mod) throw new ORPCError("NOT_FOUND", { message: "Modul nicht gefunden" });
      return mod;
    }),

  deleteModule: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    await db.delete(schema.lessons).where(eq(schema.lessons.moduleId, input.id));
    await db.delete(schema.modules).where(eq(schema.modules.id, input.id));
    return { ok: true };
  }),

  createLesson: adminOnly
    .input(
      z.object({
        moduleId: z.number().int(),
        title: z.string().trim().min(2).max(160),
        description: z.string().trim().max(1000).optional(),
        youtube: z.string().trim().max(200).optional(),
        durationMin: z.number().int().min(0).max(600).optional(),
      }),
    )
    .handler(async ({ input }) => {
      const [{ maxPos }] = await db
        .select({ maxPos: sql<number>`coalesce(max(${schema.lessons.position}), 0)` })
        .from(schema.lessons)
        .where(eq(schema.lessons.moduleId, input.moduleId));

      const [lesson] = await db
        .insert(schema.lessons)
        .values({
          moduleId: input.moduleId,
          title: input.title,
          description: input.description,
          youtubeId: parseYoutubeId(input.youtube ?? ""),
          durationMin: input.durationMin ?? 0,
          position: Number(maxPos) + 1,
        })
        .returning();
      return lesson;
    }),

  updateLesson: adminOnly
    .input(
      z.object({
        id: z.number().int(),
        title: z.string().trim().min(2).max(160).optional(),
        description: z.string().trim().max(1000).optional(),
        youtube: z.string().trim().max(200).optional(),
        durationMin: z.number().int().min(0).max(600).optional(),
      }),
    )
    .handler(async ({ input }) => {
      const { id, youtube, ...rest } = input;
      const values: Record<string, unknown> = { ...rest };
      if (youtube !== undefined) values.youtubeId = parseYoutubeId(youtube);
      const [lesson] = await db
        .update(schema.lessons)
        .set(values)
        .where(eq(schema.lessons.id, id))
        .returning();
      if (!lesson) throw new ORPCError("NOT_FOUND", { message: "Lektion nicht gefunden" });
      return lesson;
    }),

  deleteLesson: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    await db.delete(schema.lessonProgress).where(eq(schema.lessonProgress.lessonId, input.id));
    await db.delete(schema.lessons).where(eq(schema.lessons.id, input.id));
    return { ok: true };
  }),

  /** Коды доступа. */
  codes: adminOnly.handler(async () => {
    return db
      .select()
      .from(schema.accessCodes)
      .orderBy(desc(schema.accessCodes.createdAt), desc(schema.accessCodes.id));
  }),

  createCode: adminOnly
    .input(
      z.object({
        label: z.string().trim().max(80).optional(),
        role: z.enum(["student", "admin"]).default("student"),
        maxUses: z.number().int().min(1).max(500).default(1),
        code: z.string().trim().max(40).optional(),
      }),
    )
    .handler(async ({ input }) => {
      const code = input.code ? normalizeCode(input.code) : randomCode();
      const [existing] = await db
        .select({ id: schema.accessCodes.id })
        .from(schema.accessCodes)
        .where(eq(schema.accessCodes.code, code))
        .limit(1);
      if (existing) throw new ORPCError("CONFLICT", { message: "Dieser Code existiert bereits" });

      const [created] = await db
        .insert(schema.accessCodes)
        .values({ code, label: input.label, role: input.role, maxUses: input.maxUses })
        .returning();
      return created;
    }),

  setCodeRevoked: adminOnly
    .input(z.object({ id: z.number().int(), revoked: z.boolean() }))
    .handler(async ({ input }) => {
      const [updated] = await db
        .update(schema.accessCodes)
        .set({ revoked: input.revoked })
        .where(eq(schema.accessCodes.id, input.id))
        .returning();
      if (!updated) throw new ORPCError("NOT_FOUND", { message: "Code nicht gefunden" });
      return updated;
    }),

  deleteCode: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    await db.delete(schema.accessCodes).where(eq(schema.accessCodes.id, input.id));
    return { ok: true };
  }),

  /** Пользователи и их прогресс. */
  students: adminOnly.handler(async () => {
    const rows = await db
      .select({
        id: schema.users.id,
        name: schema.users.name,
        role: schema.users.role,
        createdAt: schema.users.createdAt,
        lastSeenAt: schema.users.lastSeenAt,
        code: schema.accessCodes.code,
        completed: sql<number>`(select count(*) from lesson_progress lp where lp.user_id = ${schema.users.id})`,
      })
      .from(schema.users)
      .leftJoin(schema.accessCodes, eq(schema.accessCodes.id, schema.users.accessCodeId))
      .orderBy(desc(schema.users.lastSeenAt))
      .limit(200);

    const devices = await db.select().from(schema.userDevices);

    return rows.map((r) => {
      const web = devices.find((d) => d.userId === r.id && d.platform === "web");
      const mobile = devices.find((d) => d.userId === r.id && d.platform === "mobile");
      return {
        ...r,
        completed: Number(r.completed),
        webDevice: web ? (web.deviceLabel ?? "Browser") : null,
        mobileDevice: mobile ? (mobile.deviceLabel ?? "App") : null,
      };
    });
  }),

  /**
   * Освободить привязку к устройству: студент, его прогресс и код остаются,
   * но он сможет войти заново с любого устройства (например, сменил телефон).
   * Активные сессии при этом сбрасываются.
   */
  releaseDevice: adminOnly
    .input(z.object({ id: z.number().int(), platform: z.enum(["web", "mobile"]) }))
    .handler(async ({ input }) => {
      const [user] = await db
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.id, input.id))
        .limit(1);

      if (!user) throw new ORPCError("NOT_FOUND", { message: "Teilnehmer nicht gefunden" });

      await db
        .delete(schema.sessions)
        .where(and(eq(schema.sessions.userId, user.id), eq(schema.sessions.platform, input.platform)));
      await db
        .delete(schema.userDevices)
        .where(
          and(
            eq(schema.userDevices.userId, user.id),
            eq(schema.userDevices.platform, input.platform),
          ),
        );

      return { ok: true };
    }),

  /**
   * Отвязать код от студента: удаляет запись студента вместе с сессиями,
   * прогрессом и журналом, счётчик использований кода обнуляется.
   * Нужно, когда студент сменил имя или код нужно выдать другому человеку.
   */
  unbindStudent: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    const [user] = await db
      .select({ id: schema.users.id, accessCodeId: schema.users.accessCodeId })
      .from(schema.users)
      .where(eq(schema.users.id, input.id))
      .limit(1);

    if (!user) throw new ORPCError("NOT_FOUND", { message: "Teilnehmer nicht gefunden" });

    await deleteOwnAttempt(user.id);
    await db.delete(schema.users).where(eq(schema.users.id, user.id));

    if (user.accessCodeId) {
      await db
        .update(schema.accessCodes)
        .set({ uses: 0 })
        .where(eq(schema.accessCodes.id, user.accessCodeId));
    }

    return { ok: true };
  }),

  /** Сбрасывает симуляцию студента с видео-доступом: следующий старт начнётся заново. */
  resetStudentExam: adminOnly.input(z.object({ id: z.number().int() })).handler(async ({ input }) => {
    const [user] = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.id, input.id))
      .limit(1);
    if (!user) throw new ORPCError("NOT_FOUND", { message: "Teilnehmer nicht gefunden" });
    await deleteOwnAttempt(user.id);
    return { ok: true };
  }),

  /** Журнал просмотров: кто какой урок открывал и когда. */
  views: adminOnly.handler(async () => {
    const rows = await db
      .select({
        id: schema.lessonViews.id,
        viewedAt: schema.lessonViews.viewedAt,
        platform: schema.lessonViews.platform,
        studentName: schema.users.name,
        code: schema.accessCodes.code,
        lessonTitle: schema.lessons.title,
        courseTitle: schema.courses.title,
      })
      .from(schema.lessonViews)
      .innerJoin(schema.users, eq(schema.users.id, schema.lessonViews.userId))
      .leftJoin(schema.accessCodes, eq(schema.accessCodes.id, schema.users.accessCodeId))
      .innerJoin(schema.lessons, eq(schema.lessons.id, schema.lessonViews.lessonId))
      .innerJoin(schema.modules, eq(schema.modules.id, schema.lessons.moduleId))
      .innerJoin(schema.courses, eq(schema.courses.id, schema.modules.courseId))
      .orderBy(desc(schema.lessonViews.viewedAt))
      .limit(300);
    return rows;
  }),
};
