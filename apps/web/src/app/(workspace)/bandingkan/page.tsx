import type { Metadata } from "next";
import { ComparePlaceholderShell } from "@/components/workspace/placeholder-shells";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getOptionalWorkspaceUser } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bandingkan versi | Juriscope",
};

export default async function ComparePlaceholderPage() {
  const user = await getOptionalWorkspaceUser();

  return (
    <WorkspaceShell
      activeNav="compare"
      headerLabel="Bandingkan versi"
      user={user}
      loginCallbackURL="/bandingkan"
    >
      <ComparePlaceholderShell />
    </WorkspaceShell>
  );
}
