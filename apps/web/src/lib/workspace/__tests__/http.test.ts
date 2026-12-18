import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { getSession, database } = vi.hoisted(() => ({ getSession: vi.fn(), database: {} }));
vi.mock("@/lib/auth", () => ({ getAuth: () => ({ api: { getSession } }) }));
vi.mock("@/db", () => ({ getDb: () => database }));

import { withUser } from "../http";

function connectionError() {
  return new Error("Session lookup failed", {
    cause: Object.assign(new Error("Error connecting to database: fetch failed"), { name: "NeonDbError" }),
  });
}

describe("workspace database connection failures", () => {
  beforeEach(() => {
    getSession.mockReset();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("retries a temporary connection failure during session lookup before running the handler once", async () => {
    getSession.mockRejectedValueOnce(connectionError()).mockResolvedValueOnce({ user: { id: "owner" } });
    const handler = vi.fn(async () => Response.json({ ok: true }));
    const response = await withUser(new Request("http://localhost/api/chat/sessions"), handler);
    expect(response.status).toBe(200);
    expect(getSession).toHaveBeenCalledTimes(2);
    expect(handler).toHaveBeenCalledExactlyOnceWith(database, "owner");
  });

  it("returns storage_unavailable after two failed session lookups without running the handler", async () => {
    getSession.mockRejectedValue(connectionError());
    const handler = vi.fn();
    const response = await withUser(new Request("http://localhost/api/chat/sessions"), handler);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ code: "storage_unavailable" });
    expect(getSession).toHaveBeenCalledTimes(2);
    expect(handler).not.toHaveBeenCalled();
  });

  it("never replays handler writes after a connection failure", async () => {
    getSession.mockResolvedValue({ user: { id: "owner" } });
    const handler = vi.fn().mockRejectedValue(connectionError());
    const response = await withUser(new Request("http://localhost/api/chat/sessions"), handler);
    expect(response.status).toBe(503);
    expect(handler).toHaveBeenCalledTimes(1);
    expect(getSession).toHaveBeenCalledTimes(1);
  });

  it("keeps non-connection errors private and does not retry them", async () => {
    getSession.mockRejectedValue(new Error("private-sql-and-token"));
    const response = await withUser(new Request("http://localhost/api/chat/sessions"), vi.fn());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ code: "internal_error" });
    expect(getSession).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain("private-sql-and-token");
  });

  it("preserves the login requirement when no session exists", async () => {
    getSession.mockResolvedValue(null);
    const handler = vi.fn();
    const response = await withUser(new Request("http://localhost/api/chat/sessions"), handler);
    expect(response.status).toBe(401);
    expect(handler).not.toHaveBeenCalled();
  });
});
