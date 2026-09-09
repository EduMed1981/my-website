import { z } from "zod";
import { and, eq } from "drizzle-orm";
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

      if (!record) throw new ORPCError("NOT_FOUND", { message: "Код не найден" });
      if (record.revoked) throw new ORPCError("FORBIDDEN", { message: "Код отозван" });
      if (record.expiresAt && record.expiresAt.getTime() < Date.now()) {
        throw new ORPCError("FORBIDDEN", { message: "Срок действия кода истёк" });
      }
      if (record.uses >= record.maxUses) {
        throw new ORPCError("FORBIDDEN", { message: "Код уже использован" });
      }

      const [user] = await db
        .insert(schema.users)
        .values({ name: input.name.trim(), role: record.role, accessCodeId: record.id })
        .returning();

      await db
        .update(schema.accessCodes)
        .set({ uses: record.uses + 1 })
        .where(eq(schema.accessCodes.id, record.id));

      const token = newToken();
      await db.insert(schema.sessions).values({ token, userId: user.id });

      return { token, user: { id: user.id, name: user.name, role: user.role } };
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
