import type { Metadata } from "next";
import { getAssistantDetailPageData } from "@/app/(workspace)/_data";
import { AssistantChatView } from "@/components/workspace/assistant-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";

// Keep this route outside the workspace loading boundary so notFound() can return HTTP 404.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Percakapan asisten hukum | Juriscope",
};

export default async function AssistantDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const data = await getAssistantDetailPageData(id);

  return (
    <WorkspaceShell
      activeNav="assistant"
      headerLabel="Asisten hukum"
      user={data.user}
      loginCallbackURL={`/asisten/${id}`}
      fillViewport
    >
      <AssistantChatView data={data} />
    </WorkspaceShell>
  );
}
