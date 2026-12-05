import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  AssistantSessionListView,
  type AssistantSimulationMode,
} from "@/components/workspace/assistant-view";
import type { AssistantMockContext } from "@/components/workspace/assistant-mock";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { idSchema, localHrefSchema } from "@/lib/workspace/contract";
import { getAssistantListPageData } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Asisten hukum | Juriscope",
};

function firstString(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

function parseSimulationMode(value: string | undefined): AssistantSimulationMode {
  if (value === "loading" || value === "gagal" || value === "rujukan") {
    return value;
  }
  return null;
}

export default async function AssistantListPage({
  searchParams,
}: {
  searchParams: Promise<{
    session?: string | string[];
    konteks?: string | string[];
    context?: string | string[];
    sumber?: string | string[];
    simulasi?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const sessionParam = firstString(params.session);
  if (sessionParam && idSchema.safeParse(sessionParam).success) {
    redirect(`/asisten/${sessionParam}`);
  }

  const data = await getAssistantListPageData();
  const contextLabel =
    firstString(params.konteks)?.trim() || firstString(params.context)?.trim();
  const rawHref = firstString(params.sumber)?.trim();
  const safeHref =
    rawHref && localHrefSchema.safeParse(rawHref).success ? rawHref : undefined;
  const initialContext: AssistantMockContext | null = contextLabel
    ? { label: contextLabel.slice(0, 200), href: safeHref }
    : null;
  const initialSimulation = parseSimulationMode(firstString(params.simulasi));

  return (
    <WorkspaceShell
      activeNav="assistant"
      headerLabel="Asisten hukum"
      user={data.user}
      loginCallbackURL="/asisten"
      fillViewport
    >
      <AssistantSessionListView
        data={data}
        initialContext={initialContext}
        initialSimulation={initialSimulation}
      />
    </WorkspaceShell>
  );
}
