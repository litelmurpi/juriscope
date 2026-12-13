import type { Metadata } from "next";
import { CompareWorkspace } from "@/components/workspace/compare-workspace";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { requireWorkspaceUser } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Bandingkan versi | Juriscope",
};

export default async function ComparePage({
  searchParams,
}: {
  searchParams: Promise<{ simpan?: string | string[]; mode?: string | string[] }>;
}) {
  const params = await searchParams;
  const query = new URLSearchParams();
  if (typeof params.simpan === "string" && params.simpan) {
    query.set("simpan", params.simpan);
  }
  if (typeof params.mode === "string" && params.mode) {
    query.set("mode", params.mode);
  }
  const callbackRoute = query.size ? `/bandingkan?${query}` : "/bandingkan";
  const user = await requireWorkspaceUser(callbackRoute);

  const autoSaveOnMount = params.simpan === "1";
  const initialMode = params.mode === "tempel" ? "paste" : "pdf";

  return (
    <WorkspaceShell
      activeNav="compare"
      headerLabel="Bandingkan versi"
      user={user}
      loginCallbackURL={callbackRoute}
    >
      <CompareWorkspace
        user={user}
        autoSaveOnMount={autoSaveOnMount}
        initialMode={initialMode}
      />
    </WorkspaceShell>
  );
}
