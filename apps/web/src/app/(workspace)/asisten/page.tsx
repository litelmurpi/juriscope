import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  AssistantSessionListView,
  type AssistantSimulationMode,
} from "@/components/workspace/assistant-view";
import type { AssistantMockContext } from "@/components/workspace/assistant-mock";
import { idSchema, localHrefSchema } from "@/lib/workspace/contract";
import {
  getAssistantListPageData,
  getOptionalWorkspaceUser,
  requireWorkspaceUser,
} from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tanya Juris | Juriscope",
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
    alat?: string | string[];
    simpan?: string | string[];
    mode?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const sessionParam = firstString(params.session);
  if (sessionParam && idSchema.safeParse(sessionParam).success) {
    redirect(`/asisten/${sessionParam}`);
  }

  const initialTool = firstString(params.alat) === "bandingkan" ? "compare" : "chat";
  const rawSimpan = firstString(params.simpan);
  const rawMode = firstString(params.mode);
  const compareAutoSave = rawSimpan === "1";
  const compareInitialMode = rawMode === "tempel" ? "paste" : "pdf";

  let data:
    | Awaited<ReturnType<typeof getAssistantListPageData>>
    | { user: null; sessions: { status: "ready"; data: [] } };

  if (initialTool === "compare") {
    const callbackQuery = new URLSearchParams({ alat: "bandingkan" });
    if (rawSimpan) callbackQuery.set("simpan", rawSimpan);
    if (rawMode) callbackQuery.set("mode", rawMode);
    await requireWorkspaceUser(`/asisten?${callbackQuery}`);
    data = await getAssistantListPageData();
  } else {
    const optionalUser = await getOptionalWorkspaceUser();
    data = optionalUser
      ? await getAssistantListPageData()
      : { user: null, sessions: { status: "ready" as const, data: [] } };
  }

  const contextLabel =
    firstString(params.konteks)?.trim() || firstString(params.context)?.trim();
  const rawHref = firstString(params.sumber)?.trim();
  const safeHref =
    rawHref && localHrefSchema.safeParse(rawHref).success ? rawHref : undefined;
  const initialContext: AssistantMockContext | null = contextLabel
    ? { label: contextLabel.slice(0, 200), href: safeHref }
    : null;
  const initialSimulation = process.env.NODE_ENV === "development"
    ? parseSimulationMode(firstString(params.simulasi)) : null;

  return (
    <AssistantSessionListView
      data={data}
      initialContext={initialContext}
      initialSimulation={initialSimulation}
      initialTool={initialTool}
      compareAutoSave={compareAutoSave}
      compareInitialMode={compareInitialMode}
    />
  );
}
