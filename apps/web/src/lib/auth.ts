import "server-only";

import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthEndpoint, createAuthMiddleware, formCsrfMiddleware } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/db";

const demoLogin = {
  id: "demo-login",
  endpoints: {
    signInDemo: createAuthEndpoint("/sign-in/demo", {
      method: "POST",
      use: [formCsrfMiddleware],
    }, async (ctx) => {
      const email = process.env.DEMO_LOGIN_EMAIL?.trim();
      const { internalAdapter } = ctx.context;
      const account = email ? await internalAdapter.findUserByEmail(email) : null;
      const user = account?.user;
      if (!user || !("isDemo" in user) || user.isDemo !== true || !("role" in user) || user.role !== "citizen") {
        throw APIError.fromStatus("SERVICE_UNAVAILABLE", { code: "demo_unavailable" });
      }

      const session = await internalAdapter.createSession(user.id);
      if (!session) throw APIError.fromStatus("INTERNAL_SERVER_ERROR", {
        message: "Sesi demo tidak dapat dibuat.",
      });
      await setSessionCookie(ctx, { session, user });
      return ctx.json({ success: true });
    }),
  },
} satisfies BetterAuthPlugin;

function createAuth(database: NonNullable<ReturnType<typeof getDb>>, secret: string) {
  const { BETTER_AUTH_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;
  const trustedOrigins = process.env.NODE_ENV !== "production"
    ? Array.from(new Set([
        "http://localhost:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3000",
        "http://127.0.0.1:3001",
        ...(BETTER_AUTH_URL ? [BETTER_AUTH_URL] : []),
      ]))
    : undefined;

  return betterAuth({
    appName: "Juriscope",
    baseURL: BETTER_AUTH_URL || undefined,
    trustedOrigins,
    secret,
    logger: { disabled: true },
    database: drizzleAdapter(database, { provider: "pg", usePlural: true }),
    advanced: { database: { generateId: "uuid" } },
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
    socialProviders: GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET
      ? { google: { clientId: GOOGLE_CLIENT_ID, clientSecret: GOOGLE_CLIENT_SECRET } }
      : {},
    user: {
      additionalFields: {
        role: { type: "string", defaultValue: "citizen", input: false },
        isDemo: { type: "boolean", defaultValue: false, input: false },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (ctx.path !== "/sign-up/email" && ctx.path !== "/update-user") return;
        if (typeof ctx.body?.name !== "string") return;

        const name = ctx.body.name.trim();
        if (name.length < 2 || name.length > 80) {
          throw APIError.fromStatus("BAD_REQUEST", { message: "Nama harus terdiri dari 2–80 karakter." });
        }
        return { context: { body: { ...ctx.body, name } } };
      }),
    },
    rateLimit: { customRules: { "/sign-in/demo": { window: 60, max: 5 } } },
    plugins: [demoLogin, nextCookies()],
  });
}

let auth: ReturnType<typeof createAuth> | undefined;

export function getAuth() {
  if (auth) return auth;

  const secret = process.env.BETTER_AUTH_SECRET;
  if (!secret || secret.length < 32) return;

  const database = getDb();
  if (database) return (auth = createAuth(database, secret));
}
