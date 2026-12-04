import type { Metadata } from "next";
import { AuthForm } from "@/components/auth/auth-form";
import { safeCallbackURL } from "@/components/auth/callback-url";

export const metadata: Metadata = {
  title: "Daftar | Juriscope",
  description: "Buat akun Juriscope untuk ikut memberi masukan pada rancangan peraturan.",
};

export default async function RegisterPage({ searchParams }: {
  searchParams: Promise<{ callbackURL?: string | string[] }>;
}) {
  const { callbackURL } = await searchParams;

  return <AuthForm mode="register" callbackURL={safeCallbackURL(callbackURL)} />;
}
