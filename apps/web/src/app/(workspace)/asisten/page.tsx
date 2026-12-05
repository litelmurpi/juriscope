import type { Metadata } from "next";
import { AssistantPlaceholderShell } from "@/components/workspace/placeholder-shells";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireWorkspaceUser } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Asisten hukum | Juriscope",
};

export default async function AssistantPlaceholderPage() {
  const user = await requireWorkspaceUser("/asisten");

  return (
    <WorkspaceShell activeNav="assistant" headerLabel="Asisten hukum" user={user}>
      <AssistantPlaceholderShell />
    </WorkspaceShell>
  );
}
