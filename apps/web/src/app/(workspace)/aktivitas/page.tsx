import type { Metadata } from "next";
import { ActivityView } from "@/components/workspace/activity-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getActivityPageData } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Aktivitas saya | Juriscope",
};

export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ jenis?: string | string[] }>;
}) {
  const params = await searchParams;
  const kind = typeof params.jenis === "string" ? params.jenis : undefined;
  const data = await getActivityPageData({ kind });

  return (
    <WorkspaceShell activeNav="activity" headerLabel="Aktivitas saya" user={data.user}>
      <ActivityView data={data} />
    </WorkspaceShell>
  );
}
