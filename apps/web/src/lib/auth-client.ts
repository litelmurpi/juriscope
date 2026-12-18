"use client";

import { inferAdditionalFields } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";
import type { getAuth } from "./auth";

type AppAuth = NonNullable<ReturnType<typeof getAuth>>;

export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<AppAuth>()],
});

const baseSignOut = authClient.signOut;

export const { signIn, signUp, useSession } = authClient;

export const signOut: typeof authClient.signOut = async (...args) => {
  const result = await baseSignOut(...args);
  const failed = Boolean(
    result && typeof result === "object" && "error" in result && result.error,
  );
  if (!failed) {
    const sessionAtom = authClient.$store.atoms.session;
    if (sessionAtom) {
      const current = sessionAtom.get();
      sessionAtom.set({
        ...current,
        data: null,
        error: null,
        isPending: false,
        isRefetching: false,
      });
    }
  }
  return result;
};

export async function signInDemo(): Promise<{ error: { message?: string } | null }> {
  return authClient.$fetch("/sign-in/demo", {
    method: "POST",
    onSuccess: () => authClient.$store.notify("$sessionSignal"),
  });
}
