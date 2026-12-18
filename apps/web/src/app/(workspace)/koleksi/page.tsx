import { redirect } from "next/navigation";
import { requireWorkspaceUser } from "../_data";

export const dynamic = "force-dynamic";

export default async function CollectionRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; jenis?: string | string[] }>;
}) {
  const params = await searchParams;
  const next = new URLSearchParams({ tab: "koleksi" });
  if (typeof params.q === "string" && params.q) next.set("q", params.q);
  if (typeof params.jenis === "string" && params.jenis) next.set("jenis", params.jenis);
  const target = `/profil?${next}`;
  await requireWorkspaceUser(target);
  redirect(target);
}
