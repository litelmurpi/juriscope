import { redirect } from "next/navigation";
import { requireWorkspaceUser } from "../_data";

export const dynamic = "force-dynamic";

export default async function ActivityRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ jenis?: string | string[] }>;
}) {
  const params = await searchParams;
  const next = new URLSearchParams({ tab: "aktivitas" });
  if (typeof params.jenis === "string" && params.jenis) next.set("aktivitas", params.jenis);
  const target = `/profil?${next}`;
  await requireWorkspaceUser(target);
  redirect(target);
}
