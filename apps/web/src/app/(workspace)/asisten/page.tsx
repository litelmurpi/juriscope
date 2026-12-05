import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AssistantSessionListView } from "@/components/workspace/assistant-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { idSchema } from "@/lib/workspace/contract";
import { getAssistantListPageData } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Asisten hukum | Juriscope",
};

export default async function AssistantListPage({
  searchParams,
}: {
  searchParams: Promise<{ session?: string | string[] }>;
}) {
  const params = await searchParams;
  const sessionParam = typeof params.session === "string" ? params.session : undefined;
  if (sessionParam && idSchema.safeParse(sessionParam).success) {
    redirect(`/asisten/${sessionParam}`);
  }

  const data = await getAssistantListPageData();

  return (
    <WorkspaceShell
      activeNav="assistant"
      headerLabel="Asisten hukum"
      user={data.user}
      loginCallbackURL="/asisten"
    >
      <AssistantSessionListView data={data} />
    </WorkspaceShell>
  );
}
