"use client";

import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient();
export const { signIn, signUp, signOut, useSession } = authClient;

export async function signInDemo(): Promise<{ error: { message?: string } | null }> {
  return authClient.$fetch("/sign-in/demo", {
    method: "POST",
    onSuccess: () => authClient.$store.notify("$sessionSignal"),
  });
}
