import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function CompareRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ simpan?: string | string[]; mode?: string | string[] }>;
}) {
  const params = await searchParams;
  const next = new URLSearchParams({ alat: "bandingkan" });
  if (typeof params.simpan === "string" && params.simpan) next.set("simpan", params.simpan);
  if (typeof params.mode === "string" && params.mode) next.set("mode", params.mode);
  redirect(`/asisten?${next}`);
}
