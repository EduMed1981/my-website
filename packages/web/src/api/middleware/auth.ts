import { ORPCError } from "@orpc/server";
import { eq } from "drizzle-orm";
import { base } from "../__core/app";
import { db } from "../database";
import * as schema from "../database/schema";

export interface SessionUser {
  id: number;
  name: string;
  role: string;
  /** Код доступа, по которому вошёл студент — печатается водяным знаком на видео. */
  code: string;
  /** Платформа текущей сессии: web | mobile. */
  platform: string;
}

/** Читает токен сессии из заголовка Authorization: Bearer <token>. */
export function readToken(headers: Headers): string | null {
  const raw = headers.get("authorization") ?? "";
  const match = raw.match(/^Bearer\s+(.+)$/i);
  return match ? match[1].trim() : null;
}

export async function resolveUser(headers: Headers): Promise<SessionUser | null> {
  const token = readToken(headers);
  if (!token) return null;

  const rows = await db
    .select({
      id: schema.users.id,
      name: schema.users.name,
      role: schema.users.role,
      code: schema.accessCodes.code,
      platform: schema.sessions.platform,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .leftJoin(schema.accessCodes, eq(schema.accessCodes.id, schema.users.accessCodeId))
    .where(eq(schema.sessions.token, token))
    .limit(1);

  const row = rows[0];
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    role: row.role,
    code: row.code ?? "",
    platform: row.platform ?? "web",
  };
}

/** Процедуры, доступные только после входа по коду. */
export const authed = base.use(async ({ context, next }) => {
  const user = await resolveUser(context.headers);
  if (!user) throw new ORPCError("UNAUTHORIZED", { message: "Anmeldung mit Zugangscode erforderlich" });
  return next({ context: { user } });
});

/** Процедуры админки. */
export const adminOnly = authed.use(async ({ context, next }) => {
  if (context.user.role !== "admin") {
    throw new ORPCError("FORBIDDEN", { message: "Nur für Administratoren zugänglich" });
  }
  return next({ context: { user: context.user } });
});
