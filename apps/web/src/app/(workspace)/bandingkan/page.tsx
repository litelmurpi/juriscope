import { redirect } from "next/navigation";
import { requireWorkspaceUser } from "../_data";

export const dynamic = "force-dynamic";

export default async function CompareRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ simpan?: string | string[]; mode?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams({ alat: "bandingkan" });
  if (typeof params.simpan === "string" && params.simpan) {
    query.set("simpan", params.simpan);
  }
  if (typeof params.mode === "string" && params.mode) {
    query.set("mode", params.mode);
  }
  const target = `/asisten?${query}`;
  await requireWorkspaceUser(target);
  redirect(target);
}
