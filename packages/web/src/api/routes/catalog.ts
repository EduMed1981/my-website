import { z } from "zod";
import { and, asc, eq, like, or, sql } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { db } from "../database";
import * as schema from "../database/schema";
import { authed } from "../middleware/auth";

export const catalog = {
  /** Список курсов с прогрессом текущего пользователя. */
  courses: authed.handler(async ({ context }) => {
    const rows = await db
      .select({
        id: schema.courses.id,
        title: schema.courses.title,
        subject: schema.courses.subject,
        description: schema.courses.description,
        position: schema.courses.position,
        lessonId: schema.lessons.id,
        completedAt: schema.lessonProgress.completedAt,
        durationMin: schema.lessons.durationMin,
      })
      .from(schema.courses)
      .leftJoin(schema.modules, eq(schema.modules.courseId, schema.courses.id))
      .leftJoin(schema.lessons, eq(schema.lessons.moduleId, schema.modules.id))
      .leftJoin(
        schema.lessonProgress,
        and(
          eq(schema.lessonProgress.lessonId, schema.lessons.id),
          eq(schema.lessonProgress.userId, context.user.id),
        ),
      )
      .where(eq(schema.courses.published, true))
      .orderBy(asc(schema.courses.position), asc(schema.courses.id));

    const map = new Map<
      number,
      {
        id: number;
        title: string;
        subject: string | null;
        description: string | null;
        lessonCount: number;
        completedCount: number;
        totalMinutes: number;
      }
    >();

    for (const row of rows) {
      let course = map.get(row.id);
      if (!course) {
        course = {
          id: row.id,
          title: row.title,
          subject: row.subject,
          description: row.description,
          lessonCount: 0,
          completedCount: 0,
          totalMinutes: 0,
        };
        map.set(row.id, course);
      }
      if (row.lessonId) {
        course.lessonCount += 1;
        course.totalMinutes += row.durationMin ?? 0;
        if (row.completedAt) course.completedCount += 1;
      }
    }

    return [...map.values()];
  }),

  /** Курс с модулями, уроками и отметками прохождения. */
  course: authed
    .input(z.object({ id: z.number().int() }))
    .handler(async ({ input, context }) => {
      const [course] = await db
        .select()
        .from(schema.courses)
        .where(eq(schema.courses.id, input.id))
        .limit(1);
      if (!course) throw new ORPCError("NOT_FOUND", { message: "Kurs nicht gefunden" });

      const rows = await db
        .select({
          moduleId: schema.modules.id,
          moduleTitle: schema.modules.title,
          modulePosition: schema.modules.position,
          lessonId: schema.lessons.id,
          lessonTitle: schema.lessons.title,
          lessonDescription: schema.lessons.description,
          lessonDuration: schema.lessons.durationMin,
          lessonPosition: schema.lessons.position,
          hasVideo: schema.lessons.youtubeId,
          completedAt: schema.lessonProgress.completedAt,
        })
        .from(schema.modules)
        .leftJoin(schema.lessons, eq(schema.lessons.moduleId, schema.modules.id))
        .leftJoin(
          schema.lessonProgress,
          and(
            eq(schema.lessonProgress.lessonId, schema.lessons.id),
            eq(schema.lessonProgress.userId, context.user.id),
          ),
        )
        .where(eq(schema.modules.courseId, course.id))
        .orderBy(
          asc(schema.modules.position),
          asc(schema.modules.id),
          asc(schema.lessons.position),
          asc(schema.lessons.id),
        );

      const modules: {
        id: number;
        title: string;
        lessons: {
          id: number;
          title: string;
          description: string | null;
          durationMin: number;
          hasVideo: boolean;
          completed: boolean;
        }[];
      }[] = [];

      for (const row of rows) {
        let mod = modules.find((m) => m.id === row.moduleId);
        if (!mod) {
          mod = { id: row.moduleId, title: row.moduleTitle, lessons: [] };
          modules.push(mod);
        }
        if (row.lessonId) {
          mod.lessons.push({
            id: row.lessonId,
            title: row.lessonTitle ?? "",
            description: row.lessonDescription,
            durationMin: row.lessonDuration ?? 0,
            hasVideo: Boolean(row.hasVideo),
            completed: Boolean(row.completedAt),
          });
        }
      }

      return { course, modules };
    }),

  /** Урок + контекст курса для оглавления и навигации. */
  lesson: authed.input(z.object({ id: z.number().int() })).handler(async ({ input, context }) => {
    const [lesson] = await db
      .select({
        id: schema.lessons.id,
        title: schema.lessons.title,
        description: schema.lessons.description,
        youtubeId: schema.lessons.youtubeId,
        durationMin: schema.lessons.durationMin,
        moduleId: schema.modules.id,
        moduleTitle: schema.modules.title,
        courseId: schema.courses.id,
        courseTitle: schema.courses.title,
      })
      .from(schema.lessons)
      .innerJoin(schema.modules, eq(schema.modules.id, schema.lessons.moduleId))
      .innerJoin(schema.courses, eq(schema.courses.id, schema.modules.courseId))
      .where(eq(schema.lessons.id, input.id))
      .limit(1);

    if (!lesson) throw new ORPCError("NOT_FOUND", { message: "Lektion nicht gefunden" });

    const siblings = await db
      .select({
        id: schema.lessons.id,
        title: schema.lessons.title,
        durationMin: schema.lessons.durationMin,
        moduleId: schema.modules.id,
        moduleTitle: schema.modules.title,
        completedAt: schema.lessonProgress.completedAt,
      })
      .from(schema.lessons)
      .innerJoin(schema.modules, eq(schema.modules.id, schema.lessons.moduleId))
      .leftJoin(
        schema.lessonProgress,
        and(
          eq(schema.lessonProgress.lessonId, schema.lessons.id),
          eq(schema.lessonProgress.userId, context.user.id),
        ),
      )
      .where(eq(schema.modules.courseId, lesson.courseId))
      .orderBy(
        asc(schema.modules.position),
        asc(schema.modules.id),
        asc(schema.lessons.position),
        asc(schema.lessons.id),
      );

    const flat = siblings.map((s) => ({
      id: s.id,
      title: s.title,
      durationMin: s.durationMin,
      moduleId: s.moduleId,
      moduleTitle: s.moduleTitle,
      completed: Boolean(s.completedAt),
    }));

    const index = flat.findIndex((s) => s.id === lesson.id);

    // Журнал просмотров: фиксируем каждое открытие урока.
    await db.insert(schema.lessonViews).values({
      userId: context.user.id,
      lessonId: lesson.id,
      platform: context.user.platform === "mobile" ? "mobile" : "web",
    });

    return {
      lesson,
      outline: flat,
      completed: flat[index]?.completed ?? false,
      prev: index > 0 ? flat[index - 1] : null,
      next: index >= 0 && index < flat.length - 1 ? flat[index + 1] : null,
    };
  }),

  /** Поиск по названию и описанию уроков. */
  search: authed
    .input(z.object({ query: z.string().trim().max(120) }))
    .handler(async ({ input, context }) => {
      const q = input.query.toLowerCase();
      if (q.length < 2) return [];
      const pattern = `%${q}%`;

      const rows = await db
        .select({
          id: schema.lessons.id,
          title: schema.lessons.title,
          description: schema.lessons.description,
          durationMin: schema.lessons.durationMin,
          moduleTitle: schema.modules.title,
          courseId: schema.courses.id,
          courseTitle: schema.courses.title,
          completedAt: schema.lessonProgress.completedAt,
        })
        .from(schema.lessons)
        .innerJoin(schema.modules, eq(schema.modules.id, schema.lessons.moduleId))
        .innerJoin(schema.courses, eq(schema.courses.id, schema.modules.courseId))
        .leftJoin(
          schema.lessonProgress,
          and(
            eq(schema.lessonProgress.lessonId, schema.lessons.id),
            eq(schema.lessonProgress.userId, context.user.id),
          ),
        )
        .where(
          or(
            like(sql`lower(${schema.lessons.title})`, pattern),
            like(sql`lower(${schema.lessons.description})`, pattern),
            like(sql`lower(${schema.courses.title})`, pattern),
            like(sql`lower(${schema.modules.title})`, pattern),
          ),
        )
        .limit(40);

      return rows.map((r) => ({ ...r, completed: Boolean(r.completedAt) }));
    }),

  /** Отметить/снять отметку «урок пройден». */
  setProgress: authed
    .input(z.object({ lessonId: z.number().int(), completed: z.boolean() }))
    .handler(async ({ input, context }) => {
      if (input.completed) {
        await db
          .insert(schema.lessonProgress)
          .values({ userId: context.user.id, lessonId: input.lessonId })
          .onConflictDoNothing();
      } else {
        await db
          .delete(schema.lessonProgress)
          .where(
            and(
              eq(schema.lessonProgress.userId, context.user.id),
              eq(schema.lessonProgress.lessonId, input.lessonId),
            ),
          );
      }
      return { lessonId: input.lessonId, completed: input.completed };
    }),

  /** Сводка прогресса для шапки. */
  summary: authed.handler(async ({ context }) => {
    const [{ total }] = await db
      .select({ total: sql<number>`count(*)` })
      .from(schema.lessons);
    const [{ done }] = await db
      .select({ done: sql<number>`count(*)` })
      .from(schema.lessonProgress)
      .where(eq(schema.lessonProgress.userId, context.user.id));
    return { total: Number(total), done: Number(done) };
  }),
};
