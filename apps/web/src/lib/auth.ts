import "server-only";

import { randomUUID } from "node:crypto";
import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthEndpoint, createAuthMiddleware, formCsrfMiddleware, getSessionFromCtx } from "better-auth/api";
import { setSessionCookie } from "better-auth/cookies";
import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/db";

// ponytail: custom /sign-in/demo plugin writes directly to users.is_demo so we avoid an extra is_anonymous column and client plugin.
const demoLogin = {
  id: "demo-login",
  endpoints: {
    signInDemo: createAuthEndpoint("/sign-in/demo", {
      method: "POST",
      use: [formCsrfMiddleware],
    }, async (ctx) => {
      const currentSession = await getSessionFromCtx(ctx, { disableRefresh: true });
      if (currentSession?.user.isDemo) return ctx.json({ success: true });

      const { internalAdapter } = ctx.context;
      const user = await internalAdapter.createUser({
        email: `${randomUUID()}@demo.juriscope.invalid`,
        name: "Penguji Demo",
        emailVerified: false,
        isDemo: true,
      }, { method: "anonymous" });

      try {
        const session = await internalAdapter.createSession(user.id);
        if (!session) throw APIError.fromStatus("INTERNAL_SERVER_ERROR", {
          message: "Sesi demo tidak dapat dibuat.",
        });
        await setSessionCookie(ctx, { session, user });
        return ctx.json({ success: true });
      } catch (error) {
        await internalAdapter.deleteUser(user.id).catch(() => {});
        throw error;
      }
    }),
  },
} satisfies BetterAuthPlugin;

function createAuth(database: NonNullable<ReturnType<typeof getDb>>, secret: string) {
  const { BETTER_AUTH_URL, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } = process.env;

  return betterAuth({
    appName: "Juriscope",
    baseURL: BETTER_AUTH_URL || undefined,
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
