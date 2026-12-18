import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { state } = vi.hoisted(() => ({
  state: {
    authed: true,
    selectRows: [] as unknown[],
    updateRows: [] as unknown[],
    updateSet: undefined as Record<string, unknown> | undefined,
    whereArgs: [] as unknown[],
    deletedTables: [] as string[],
  },
}));

const ownerId = "00000000-0000-4000-8000-000000000001";
const sessionId = "00000000-0000-4000-8000-000000000002";

vi.mock("drizzle-orm", () => ({
  and: (...conds: unknown[]) => ({ and: conds }),
  eq: (column: unknown, value: unknown) => ({ eq: [column, value] }),
  asc: (column: unknown) => column,
}));

vi.mock("@/db/schema", () => ({
  chatMessages: { __table: "chat_messages", id: "messages.id", ownerId: "messages.ownerId", sessionId: "messages.sessionId", createdAt: "messages.createdAt" },
  chatSessions: { __table: "chat_sessions", id: "sessions.id", ownerId: "sessions.ownerId", updatedAt: "sessions.updatedAt" },
}));

vi.mock("@/lib/workspace/http", () => {
  return {
    parseJson: async (request: Request, schema: { safeParse: (v: unknown) => { success: boolean; data?: unknown } }) => {
      if (request.headers.get("content-type") !== "application/json") {
        return Response.json({ code: "invalid_request" }, { status: 400 });
      }
      const result = schema.safeParse(await request.json().catch(() => undefined));
      return result.success ? result.data : Response.json({ code: "invalid_request" }, { status: 400 });
    },
    workspaceError: (code: string, status: number) => Response.json({ code }, { status }),
    workspaceJson: (body: unknown, status = 200) => Response.json(body, { status }),
    withUser: (
      _request: Request,
      handler: (db: unknown, userId: string) => Promise<Response>,
    ) => {
      if (!state.authed) return Promise.resolve(Response.json({ code: "auth_required" }, { status: 401 }));
      const db = {
        select: () => ({
          from: () => ({
            where: (cond: unknown) => {
              state.whereArgs.push(cond);
              return Promise.resolve(state.selectRows);
            },
          }),
        }),
        update: () => ({
          set: (values: Record<string, unknown>) => {
            state.updateSet = values;
            return {
              where: (cond: unknown) => {
                state.whereArgs.push(cond);
                return { returning: () => Promise.resolve(state.updateRows) };
              },
            };
          },
        }),
        delete: (table: { __table: string }) => ({
          where: (cond: unknown) => {
            state.whereArgs.push(cond);
            state.deletedTables.push(table.__table);
            return Promise.resolve();
          },
        }),
      };
      return handler(db, ownerId);
    },
  };
});

vi.mock("@/lib/workspace/storage", () => ({
  serializeChatMessage: (row: unknown) => row,
  serializeChatSession: (row: { id: string; title: string; updatedAt: Date }) => ({
    id: row.id,
    title: row.title,
    updatedAt: row.updatedAt.toISOString(),
  }),
}));

vi.mock("@/lib/workspace/contract", async () => vi.importActual("../contract"));

import { DELETE, PATCH } from "../../../app/api/chat/sessions/[id]/route";

function params(id: string) {
  return { params: Promise.resolve({ id }) };
}

function patchRequest(body: unknown, contentType = "application/json") {
  return new Request(`http://localhost/api/chat/sessions/${sessionId}`, {
    method: "PATCH",
    headers: { "Content-Type": contentType },
    body: JSON.stringify(body),
  });
}

function deleteRequest() {
  return new Request(`http://localhost/api/chat/sessions/${sessionId}`, { method: "DELETE" });
}

function ownerScoped(cond: unknown) {
  const json = JSON.stringify(cond);
  return json.includes(ownerId) && json.includes(sessionId);
}

beforeEach(() => {
  state.authed = true;
  state.selectRows = [];
  state.updateRows = [];
  state.updateSet = undefined;
  state.whereArgs = [];
  state.deletedTables = [];
});

describe("PATCH /api/chat/sessions/[id]", () => {
  it("rejects unauthenticated requests", async () => {
    state.authed = false;
    const response = await PATCH(patchRequest({ title: "Baru" }), params(sessionId));
    expect(response.status).toBe(401);
    expect(state.updateSet).toBeUndefined();
  });

  it("returns 404 for a malformed id without touching the DB", async () => {
    const response = await PATCH(patchRequest({ title: "Baru" }), params("bukan-uuid"));
    expect(response.status).toBe(404);
    expect(state.updateSet).toBeUndefined();
  });

  it.each([
    ["empty title", { title: "   " }],
    ["title too long", { title: "a".repeat(121) }],
    ["missing title", {}],
  ])("rejects %s with 400", async (_label, body) => {
    const response = await PATCH(patchRequest(body), params(sessionId));
    expect(response.status).toBe(400);
    expect(state.updateSet).toBeUndefined();
  });

  it("rejects non-JSON bodies", async () => {
    const response = await PATCH(patchRequest({ title: "Baru" }, "text/plain"), params(sessionId));
    expect(response.status).toBe(400);
  });

  it("returns 404 when the session belongs to someone else", async () => {
    state.updateRows = [];
    const response = await PATCH(patchRequest({ title: "Baru" }), params(sessionId));
    expect(response.status).toBe(404);
    expect(ownerScoped(state.whereArgs[0])).toBe(true);
  });

  it("trims and saves the title, scoped to the owner", async () => {
    const updatedAt = new Date("2026-12-14T00:00:00.000Z");
    state.updateRows = [{ id: sessionId, ownerId, title: "Judul baru", updatedAt }];
    const response = await PATCH(patchRequest({ title: "  Judul baru  " }), params(sessionId));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: sessionId, title: "Judul baru", updatedAt: updatedAt.toISOString() });
    expect(state.updateSet?.title).toBe("Judul baru");
    expect(state.updateSet?.updatedAt).toBeInstanceOf(Date);
    expect(ownerScoped(state.whereArgs[0])).toBe(true);
  });
});

describe("DELETE /api/chat/sessions/[id]", () => {
  it("rejects unauthenticated requests", async () => {
    state.authed = false;
    const response = await DELETE(deleteRequest(), params(sessionId));
    expect(response.status).toBe(401);
    expect(state.deletedTables).toEqual([]);
  });

  it("returns 404 for a malformed id", async () => {
    const response = await DELETE(deleteRequest(), params("bukan-uuid"));
    expect(response.status).toBe(404);
    expect(state.deletedTables).toEqual([]);
  });

  it("returns 404 and deletes nothing when the session is not owned", async () => {
    state.selectRows = [];
    const response = await DELETE(deleteRequest(), params(sessionId));
    expect(response.status).toBe(404);
    expect(ownerScoped(state.whereArgs[0])).toBe(true);
    expect(state.deletedTables).toEqual([]);
  });

  it("deletes messages then the session, both scoped to the owner", async () => {
    state.selectRows = [{ id: sessionId }];
    const response = await DELETE(deleteRequest(), params(sessionId));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ deleted: true, id: sessionId });
    expect(state.deletedTables).toEqual(["chat_messages", "chat_sessions"]);
    expect(state.whereArgs.every(ownerScoped)).toBe(true);
  });
});
