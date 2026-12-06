import type { ChatDetailResponse, ChatSession, WorkspaceSummaryResponse } from "@/lib/workspace/contract";

export type WorkspaceNavKey =
  | "overview"
  | "collection"
  | "compare"
  | "assistant"
  | "activity";

export type WorkspaceUser = {
  id: string;
  name: string;
  accountLabel: string;
  isDemo: boolean;
};

export type ComparisonSummary = {
  id: string;
  title: string;
  subtitle: string;
  preview: NonNullable<WorkspaceSummaryResponse["lastComparison"]>["preview"];
  href: string;
};

export type AssistantSessionSummary = {
  id: string;
  contextLabel: string;
};

export type CollectionKind =
  | "regulation"
  | "document"
  | "comparison"
  | "saved_result";

export type CollectionItem = {
  id: string;
  kind: CollectionKind;
  title: string;
  meta: string;
  href: string;
};

export type ActivityKind = "draft" | "published" | "support";
export type ActivityStance = "support" | "suggestion" | "oppose";

export type ActivityItem = {
  id: string;
  kind: ActivityKind;
  stance?: ActivityStance;
  upvotes?: number;
  title: string;
  regulationTitle: string;
  actionLabel: string;
  href: string;
};

export type WorkspaceSectionState<T> =
  | { status: "ready"; data: T }
  | { status: "error"; message: string };

export type WorkspaceOverviewData = {
  user: WorkspaceUser;
  overview: WorkspaceSectionState<{
    lastComparison: ComparisonSummary | null;
    lastAssistantSession: AssistantSessionSummary | null;
  }>;
  collection: WorkspaceSectionState<CollectionItem[]>;
  activity: WorkspaceSectionState<ActivityItem[]>;
};

export type CollectionPageData = {
  user: WorkspaceUser;
  initialQuery: string;
  initialKind: CollectionKind | "all";
  items: WorkspaceSectionState<CollectionItem[]>;
};

export type ActivityPageData = {
  user: WorkspaceUser;
  initialKind: ActivityKind | "all";
  items: WorkspaceSectionState<ActivityItem[]>;
};

export type AssistantListPageData = {
  user: WorkspaceUser;
  sessions: WorkspaceSectionState<ChatSession[]>;
};

export type AssistantDetailPageData = {
  user: WorkspaceUser;
  detail: ChatDetailResponse;
  sessions: ChatSession[];
};
