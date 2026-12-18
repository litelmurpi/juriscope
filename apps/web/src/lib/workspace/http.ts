import "server-only";

import { getDb } from "@/db";
import { getAuth } from "@/lib/auth";
import { type ZodType, type ZodTypeDef } from "zod";
import { type WorkspaceError, type WorkspaceErrorCode } from "./contract";

export function workspaceJson<T>(body: T, status = 200) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export function workspaceError(code: WorkspaceErrorCode, status: number, details?: Omit<WorkspaceError, "code">) {
  return workspaceJson<WorkspaceError>({ code, ...details }, status);
}

function isStorageConnectionError(error: unknown) {
  let current = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const code = "code" in current ? current.code : undefined;
    if (typeof code === "string" && /^(?:ENOTFOUND|EAI_AGAIN|ECONNRESET|ECONNREFUSED|ETIMEDOUT|UND_ERR_CONNECT_TIMEOUT)$/.test(code)) return true;
    if (current.name === "NeonDbError" && /fetch failed|connecting to database|connection.*(?:closed|timeout)/i.test(current.message)) return true;
    current = current.cause;
  }
  return false;
}

export async function requireUser(request: Request) {
  const auth = getAuth();
  if (!auth) return workspaceError("storage_unavailable", 503);

  const readSession = () => auth.api.getSession({ headers: request.headers });
  const session = await readSession().catch((error: unknown) => {
    if (!isStorageConnectionError(error)) throw error;
    // Retry only the session lookup, never the handler's writes or AI calls.
    return readSession();
  });
  return session?.user ?? workspaceError("auth_required", 401);
}

export async function withUser(
  request: Request,
  handler: (db: NonNullable<ReturnType<typeof getDb>>, ownerId: string) => Promise<Response>,
) {
  try {
    const user = await requireUser(request);
    if (user instanceof Response) return user;

    const db = getDb();
    if (!db) return workspaceError("storage_unavailable", 503);
    return await handler(db, user.id);
  } catch (error) {
    // Do not log SQL, parameters, cookies, or user text from database errors.
    const failure = error instanceof Error ? error : undefined;
    const cause = failure?.cause instanceof Error ? failure.cause : undefined;
    console.error("Workspace request failed", {
      path: new URL(request.url).pathname,
      name: failure?.name,
      cause: cause?.name,
      code: cause && "code" in cause ? cause.code : undefined,
      frames: failure?.stack?.split("\n").filter((line) => /^\s+at /.test(line)).slice(0, 4),
    });
    return isStorageConnectionError(error)
      ? workspaceError("storage_unavailable", 503)
      : workspaceError("internal_error", 500);
  }
}

export async function parseJson<T>(request: Request, schema: ZodType<T, ZodTypeDef, unknown>) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return workspaceError("invalid_request", 400);
  }
  const result = schema.safeParse(await request.json().catch(() => undefined));
  return result.success ? result.data : workspaceError("invalid_request", 400);
}
