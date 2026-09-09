import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";
import { authed, readToken } from "../middleware/auth";

function newToken() {
  return crypto.randomUUID().replaceAll("-", "") + crypto.randomUUID().replaceAll("-", "");
}

export function normalizeCode(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

export const auth = {
  /** Вход по инвайт-коду. Возвращает токен сессии — клиент хранит его локально. */
  login: base
    .input(
      z.object({
        code: z.string().min(3).max(64),
        name: z.string().trim().min(2).max(60),
      }),
    )
    .handler(async ({ input }) => {
      const code = normalizeCode(input.code);
      const [record] = await db
        .select()
        .from(schema.accessCodes)
        .where(eq(schema.accessCodes.code, code))
        .limit(1);

      if (!record) throw new ORPCError("NOT_FOUND", { message: "Code nicht gefunden" });
      if (record.revoked) throw new ORPCError("FORBIDDEN", { message: "Code wurde widerrufen" });
      if (record.expiresAt && record.expiresAt.getTime() < Date.now()) {
        throw new ORPCError("FORBIDDEN", { message: "Der Code ist abgelaufen" });
      }
      const name = input.name.trim();

      // Один код = один студент: код привязывается к тому, кто вошёл первым.
      // Тот же человек возвращается по своему имени, чужой с этим кодом не пройдёт.
      const existing = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.accessCodeId, record.id))
        .orderBy(asc(schema.users.id))
        .limit(1);

      let user = existing[0];

      if (user) {
        if (user.name.trim().toLowerCase() !== name.toLowerCase()) {
          throw new ORPCError("FORBIDDEN", {
            message: `Dieser Code ist bereits einem anderen Teilnehmer zugeordnet (${user.name}). Bitte fordere deinen eigenen Code beim Dozenten an.`,
          });
        }
      } else {
        if (record.uses >= record.maxUses) {
          throw new ORPCError("FORBIDDEN", { message: "Der Code wurde bereits verwendet" });
        }
        const inserted = await db
          .insert(schema.users)
          .values({ name, role: record.role, accessCodeId: record.id })
          .returning();
        user = inserted[0];

        await db
          .update(schema.accessCodes)
          .set({ uses: record.uses + 1 })
          .where(eq(schema.accessCodes.id, record.id));
      }

      // Одна активная сессия: вход с нового устройства выкидывает предыдущее.
      await db.delete(schema.sessions).where(eq(schema.sessions.userId, user.id));

      const token = newToken();
      await db.insert(schema.sessions).values({ token, userId: user.id });

      return {
        token,
        user: { id: user.id, name: user.name, role: user.role, code: record.code },
      };
    }),

  me: authed.handler(async ({ context }) => {
    await db
      .update(schema.users)
      .set({ lastSeenAt: new Date() })
      .where(eq(schema.users.id, context.user.id));
    return context.user;
  }),

  logout: base.handler(async ({ context }) => {
    const token = readToken(context.headers);
    if (token) await db.delete(schema.sessions).where(eq(schema.sessions.token, token));
    return { ok: true };
  }),

  /** Проверка кода без создания пользователя — для подсказки на форме входа. */
  checkCode: base.input(z.object({ code: z.string().min(1) })).handler(async ({ input }) => {
    const code = normalizeCode(input.code);
    const [record] = await db
      .select({ id: schema.accessCodes.id, role: schema.accessCodes.role })
      .from(schema.accessCodes)
      .where(and(eq(schema.accessCodes.code, code), eq(schema.accessCodes.revoked, false)))
      .limit(1);
    return { valid: Boolean(record), role: record?.role ?? null };
  }),
};
