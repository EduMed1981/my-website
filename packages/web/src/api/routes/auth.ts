import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { ORPCError } from "@orpc/server";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";
import { authed, readToken } from "../middleware/auth";

function newToken() {
  return (
    crypto.randomUUID().replaceAll("-", "") +
    crypto.randomUUID().replaceAll("-", "")
  );
}

export function normalizeCode(value: string) {
  return value.trim().toUpperCase().replace(/\s+/g, "");
}

/**
 * Имя для сравнения: без регистра, без диакритики, без лишних знаков.
 * Слова сортируются, поэтому «Leyla Ali» и «Ali Leyla» — одно и то же имя.
 */
export function normalizeName(value: string) {
  return value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean)
    .sort()
    .join(" ");
}

/** Совпадает ли введённое имя с тем, на кого выписан код. */
export function namesMatch(a: string, b: string) {
  return normalizeName(a) === normalizeName(b) && normalizeName(a).length > 0;
}

export const auth = {
  /** Вход по инвайт-коду. Возвращает токен сессии — клиент хранит его локально. */
  login: base
    .input(
      z.object({
        code: z.string().min(3).max(64),
        name: z.string().trim().min(2).max(60),
        deviceId: z.string().trim().min(8).max(64),
        deviceLabel: z.string().trim().max(120).optional(),
        /** Платформа клиента: браузер или приложение. По коду разрешено одно устройство на платформу. */
        platform: z.enum(["web", "mobile"]).default("web"),
      }),
    )
    .handler(async ({ input }) => {
      const code = normalizeCode(input.code);
      const [record] = await db
        .select()
        .from(schema.accessCodes)
        .where(eq(schema.accessCodes.code, code))
        .limit(1);

      if (!record)
        throw new ORPCError("NOT_FOUND", { message: "Code nicht gefunden" });
      if (record.revoked)
        throw new ORPCError("FORBIDDEN", { message: "Code wurde widerrufen" });
      if (record.expiresAt && record.expiresAt.getTime() < Date.now()) {
        throw new ORPCError("FORBIDDEN", {
          message: "Der Code ist abgelaufen",
        });
      }
      const name = input.name.trim();

      // Персональный код (одна выдача) выписан на конкретного человека:
      // войти можно только под тем именем, которое указано в админке.
      const personalOwner =
        record.maxUses === 1 ? (record.label?.trim() ?? "") : "";
      if (personalOwner && !namesMatch(personalOwner, name)) {
        throw new ORPCError("FORBIDDEN", {
          message:
            "Dieser Zugangscode ist auf einen anderen Namen ausgestellt. Bitte gib deinen Namen genau so ein, wie er beim Dozenten hinterlegt ist.",
        });
      }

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
        if (!namesMatch(user.name, name)) {
          throw new ORPCError("FORBIDDEN", {
            message: `Dieser Code ist bereits einem anderen Teilnehmer zugeordnet (${user.name}). Bitte fordere deinen eigenen Code beim Dozenten an.`,
          });
        }
      } else {
        if (record.uses >= record.maxUses) {
          throw new ORPCError("FORBIDDEN", {
            message: "Der Code wurde bereits verwendet",
          });
        }
        const inserted = await db
          .insert(schema.users)
          // Персональный код: сохраняем имя в написании из админки,
          // чтобы водяной знак и списки выглядели одинаково.
          .values({
            name: personalOwner || name,
            role: record.role,
            accessCodeId: record.id,
          })
          .returning();
        user = inserted[0];

        await db
          .update(schema.accessCodes)
          .set({ uses: record.uses + 1 })
          .where(eq(schema.accessCodes.id, record.id));
      }

      // Одно устройство на платформу: браузер и приложение независимы,
      // но третье устройство той же платформы не пройдёт.
      const [device] = await db
        .select()
        .from(schema.userDevices)
        .where(
          and(
            eq(schema.userDevices.userId, user.id),
            eq(schema.userDevices.platform, input.platform),
          ),
        )
        .limit(1);

      if (device && device.deviceId !== input.deviceId) {
        throw new ORPCError("FORBIDDEN", {
          message:
            input.platform === "mobile"
              ? "Dieser Zugang ist bereits an ein anderes Mobilgerät gebunden. Bitte wende dich an den Dozenten."
              : "Dieser Zugang ist bereits an einen anderen Browser bzw. Computer gebunden. Bitte wende dich an den Dozenten.",
        });
      }

      if (device) {
        await db
          .update(schema.userDevices)
          .set({
            lastSeenAt: new Date(),
            deviceLabel: input.deviceLabel ?? device.deviceLabel,
          })
          .where(eq(schema.userDevices.id, device.id));
      } else {
        await db.insert(schema.userDevices).values({
          userId: user.id,
          platform: input.platform,
          deviceId: input.deviceId,
          deviceLabel: input.deviceLabel ?? null,
        });
      }

      // Одна активная сессия на платформу: повторный вход в браузере
      // выкидывает прежний браузер, но не приложение, и наоборот.
      await db
        .delete(schema.sessions)
        .where(
          and(
            eq(schema.sessions.userId, user.id),
            eq(schema.sessions.platform, input.platform),
          ),
        );

      const token = newToken();
      await db
        .insert(schema.sessions)
        .values({ token, userId: user.id, platform: input.platform });

      return {
        token,
        user: {
          id: user.id,
          name: user.name,
          role: user.role,
          code: record.code,
        },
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
    if (token)
      await db.delete(schema.sessions).where(eq(schema.sessions.token, token));
    return { ok: true };
  }),

  /** Проверка кода без создания пользователя — для подсказки на форме входа. */
  checkCode: base
    .input(z.object({ code: z.string().min(1) }))
    .handler(async ({ input }) => {
      const code = normalizeCode(input.code);
      const [record] = await db
        .select({ id: schema.accessCodes.id, role: schema.accessCodes.role })
        .from(schema.accessCodes)
        .where(
          and(
            eq(schema.accessCodes.code, code),
            eq(schema.accessCodes.revoked, false),
          ),
        )
        .limit(1);
      return { valid: Boolean(record), role: record?.role ?? null };
    }),
};
