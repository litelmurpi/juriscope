import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { safeCallbackURL } from "@/components/auth/callback-url";

export const metadata: Metadata = {
  title: "Masuk | Juriscope",
  description: "Masuk ke Juriscope untuk ikut memberi masukan pada rancangan peraturan.",
};

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ callbackURL?: string | string[] }>;
}) {
  const { callbackURL } = await searchParams;

  return <AuthForm mode="login" callbackURL={safeCallbackURL(callbackURL)} />;
}
