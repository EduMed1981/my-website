import type { RouterClient } from "@orpc/server";
import { createApp } from "./__core/app";
import { ping } from "./routes/ping";
import { auth } from "./routes/auth";
import { catalog } from "./routes/catalog";
import { admin } from "./routes/admin";
import { exam } from "./routes/exam";
import { examAdmin } from "./routes/exam-admin";
import { demo } from "./routes/demo";

// API features are oRPC procedures, one file per feature in ./routes/,
// composed into this router — typed end-to-end via the clients
// (web: src/web/lib/api.ts, mobile: lib/api.ts).
export const router = {
  ping,
  auth,
  catalog,
  admin,
  exam,
  examAdmin,
  demo,
};

export type AppRouter = typeof router;
/** Typed client for the router — used by the web and mobile api clients. */
export type AppRouterClient = RouterClient<AppRouter>;

const app = createApp(router);

/**
 * HSTS auf jede API-Antwort, die über HTTPS kommt. Der Browser merkt sich damit
 * die Domain und ruft sie nie wieder über http auf — sonst zeigt er beim
 * Eintippen von „www.edu-med.net“ kurz „Nicht sicher“ an.
 */
const forwardFetch = app.fetch.bind(app);
app.fetch = (async (request: Request, ...rest: unknown[]) => {
  const response = await forwardFetch(request, ...(rest as []));
  try {
    const proto = request.headers.get("x-forwarded-proto") ?? new URL(request.url).protocol;
    if (proto.startsWith("https")) {
      const headers = new Headers(response.headers);
      headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
      return new Response(response.body, {
        status: response.status,
        statusText: response.statusText,
        headers,
      });
    }
  } catch {
    /* Header ist nur eine Härtung — niemals die Antwort verlieren */
  }
  return response;
}) as typeof app.fetch;

export default app;
