import type { Metadata } from "next";
import { WorkspaceOverview } from "@/components/workspace/workspace-overview";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getWorkspaceOverviewData } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Ruang kerja saya | Juriscope",
};

export default async function WorkspaceOverviewPage() {
  const data = await getWorkspaceOverviewData();

  return (
    <WorkspaceShell activeNav="overview" headerLabel="Ruang kerja" user={data.user}>
      <WorkspaceOverview data={data} />
    </WorkspaceShell>
  );
}
