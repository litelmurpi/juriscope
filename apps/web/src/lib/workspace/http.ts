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

export async function requireUser(request: Request) {
  const auth = getAuth();
  if (!auth) return workspaceError("storage_unavailable", 503);

  const session = await auth.api.getSession({ headers: request.headers });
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
  } catch {
    return workspaceError("internal_error", 500);
  }
}

export async function parseJson<T>(request: Request, schema: ZodType<T, ZodTypeDef, unknown>) {
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return workspaceError("invalid_request", 400);
  }
  const result = schema.safeParse(await request.json().catch(() => undefined));
  return result.success ? result.data : workspaceError("invalid_request", 400);
}
