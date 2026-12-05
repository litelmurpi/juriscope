import type { Metadata } from "next";
import { CompareWorkspace } from "@/components/workspace/compare-workspace";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getOptionalWorkspaceUser } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bandingkan versi | Juriscope",
};

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ simpan?: string | string[]; mode?: string | string[] }>;
}) {
  const [user, params] = await Promise.all([
    getOptionalWorkspaceUser(),
    searchParams,
  ]);

  const autoSaveOnMount = params.simpan === "1";
  const initialMode = params.mode === "tempel" ? "paste" : "pdf";

  return (
    <WorkspaceShell
      activeNav="compare"
      headerLabel="Bandingkan versi"
      user={user}
      loginCallbackURL="/bandingkan"
    >
      <CompareWorkspace
        user={user}
        autoSaveOnMount={autoSaveOnMount}
        initialMode={initialMode}
      />
    </WorkspaceShell>
  );
}
