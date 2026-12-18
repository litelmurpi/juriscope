import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth/auth-form";
import { safeCallbackURL } from "@/components/auth/callback-url";
import { getAuth } from "@/lib/auth";

export const metadata: Metadata = {
  title: "Masuk | Juriscope",
  description: "Masuk ke Juriscope untuk ikut memberi masukan pada rancangan peraturan.",
};

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ callbackURL?: string | string[] }>;
}) {
  const callbackURL = safeCallbackURL((await searchParams).callbackURL);
  const session = await getAuth()?.api.getSession({ headers: await headers(), query: { disableRefresh: true } });
  if (session?.user) redirect(callbackURL);

  return <AuthForm mode="login" callbackURL={callbackURL} />;
}
