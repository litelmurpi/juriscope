import "server-only";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { safeCallbackURL } from "@/components/auth/callback-url";
import type {
  ActivityItem,
  ActivityPageData,
  AssistantDetailPageData,
  AssistantListPageData,
  CollectionItem,
  CollectionPageData,
  WorkspaceOverviewData,
  WorkspaceSectionState,
  WorkspaceUser,
} from "@/components/workspace/types";
import { getDb } from "@/db";
import { getAuth } from "@/lib/auth";
import {
  collectionKindSchema,
  collectionQuerySchema,
  idSchema,
  type CollectionItem as StoredCollectionItem,
  type Comment,
} from "@/lib/workspace/contract";
import {
  comparisonHref,
  getWorkspaceActivity,
  getWorkspaceChatDetail,
  getWorkspaceChatSessions,
  getWorkspaceCollection,
  getWorkspaceComparison,
  getWorkspaceSummary,
} from "@/lib/workspace/storage";

const storageError = {
  status: "error",
  message: "Penyimpanan ruang kerja sedang tidak tersedia.",
} as const;

function storage() {
  const db = getDb();
  if (!db) throw new Error(storageError.message);
  return db;
}

async function readWorkspaceUser(): Promise<WorkspaceUser | null> {
  const auth = getAuth();
  if (!auth) throw new Error(storageError.message);

  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) return null;
  const isDemo = Boolean(session.user.isDemo);
  return {
    id: session.user.id,
    name: isDemo ? session.user.email : session.user.name || "Pengguna Juriscope",
    accountLabel: isDemo ? "Sesi penguji" : "Akun pribadi",
    isDemo,
  };
}

export async function getOptionalWorkspaceUser() {
  return readWorkspaceUser().catch(() => null);
}

export async function requireWorkspaceUser(callbackRoute: string) {
  const user = await readWorkspaceUser();
  if (!user) redirect(`/masuk?callbackURL=${encodeURIComponent(safeCallbackURL(callbackRoute))}`);
  return user;
}

async function loadSection<T>(read: () => Promise<T>): Promise<WorkspaceSectionState<T>> {
  try {
    return { status: "ready", data: await read() };
  } catch {
    return storageError;
  }
}

const collectionLabels = {
  regulation: "Regulasi",
  document: "Dokumen",
  comparison: "Perbandingan",
  saved_result: "Hasil tersimpan",
};

function collectionItem({ id, kind, title, subtitle, href }: StoredCollectionItem): CollectionItem {
  return { id, kind, title, meta: subtitle || collectionLabels[kind], href };
}

function formatArticleRefLabel(articleId: string): string {
  const [frbr = "", anchor = ""] = articleId.split("#");
  const segments = frbr.replace(/^\/?akn\/id\/(?:act\/)?/i, "").split("/").filter(Boolean);
  const type = segments[0]?.toUpperCase();
  const year = segments[1];
  const number = segments[2]?.toUpperCase();
  const regLabel = type && year && number ? `${type} No. ${number} Tahun ${year}` : frbr || articleId;

  const unitMatch = /^pasal-([a-z0-9]+)(?:-ayat-([a-z0-9]+))?(?:-huruf-([a-z]))?$/i.exec(anchor);
  if (!unitMatch) return regLabel;
  const [, pasal, ayat, huruf] = unitMatch;
  const unitLabel = `Pasal ${pasal.toUpperCase()}` +
    (ayat ? ` ayat (${ayat})` : "") +
    (huruf ? ` huruf ${huruf}` : "");
  return `${regLabel} · ${unitLabel}`;
}

function activityHref(href: string, id: string, status: Comment["status"]): string {
  const [base, hash] = href.split("#");
  const params = new URLSearchParams({ tab: "diskusi" });
  if (status === "draft") params.set("draft", id);
  return `${base}?${params}${hash ? `#${hash}` : ""}`;
}

function activityItem({ id, body, articleId, status, stance, upvotes, href }: Comment): ActivityItem {
  return {
    id,
    kind: status,
    stance,
    upvotes,
    title: body,
    regulationTitle: formatArticleRefLabel(articleId),
    actionLabel: status === "draft" ? "Draf masukan · Lanjutkan sunting" : "Masukan terbit · Buka diskusi",
    href: activityHref(href, id, status),
  };
}

export async function getWorkspaceOverviewData(): Promise<WorkspaceOverviewData> {
  const user = await requireWorkspaceUser("/ruang-kerja");
  const summary = await loadSection(() => getWorkspaceSummary(storage(), user.id));
  if (summary.status === "error") {
    return { user, overview: summary, collection: summary, activity: summary };
  }

  const { lastComparison, lastChat, recentCollection, recentActivity } = summary.data;
  return {
    user,
    overview: {
      status: "ready",
      data: {
        lastComparison: lastComparison && {
          id: lastComparison.id,
          title: lastComparison.title,
          subtitle: `${lastComparison.oldLabel} / ${lastComparison.newLabel}`,
          preview: lastComparison.preview,
          href: comparisonHref(lastComparison.id),
        },
        lastAssistantSession: lastChat && { id: lastChat.id, contextLabel: lastChat.title },
      },
    },
    collection: { status: "ready", data: recentCollection.map(collectionItem) },
    activity: { status: "ready", data: recentActivity.map(activityItem) },
  };
}

export async function getCollectionPageData(input: { q?: string; kind?: string }): Promise<CollectionPageData> {
  const params = new URLSearchParams();
  if (input.q) params.set("q", input.q);
  if (input.kind) params.set("jenis", input.kind);
  const user = await requireWorkspaceUser(params.size ? `/koleksi?${params}` : "/koleksi");
  const kind = collectionKindSchema.safeParse(input.kind).data;
  const query = collectionQuerySchema.safeParse({ q: input.q, kind });
  if (!query.success) {
    return {
      user,
      initialQuery: input.q ?? "",
      initialKind: kind ?? "all",
      items: { status: "error", message: "Gunakan maksimal 200 karakter untuk mencari di koleksi." },
    };
  }

  return {
    user,
    initialQuery: query.data.q ?? "",
    initialKind: kind ?? "all",
    items: await loadSection(async () => (await getWorkspaceCollection(storage(), user.id, query.data)).map(collectionItem)),
  };
}

export async function getActivityPageData(input: { kind?: string }): Promise<ActivityPageData> {
  const user = await requireWorkspaceUser(input.kind
    ? `/aktivitas?${new URLSearchParams({ jenis: input.kind })}`
    : "/aktivitas");
  const { kind } = input;
  const initialKind = kind === "draft" || kind === "published" || kind === "support" ? kind : "all";
  return {
    user,
    initialKind,
    items: await loadSection(async () => (await getWorkspaceActivity(storage(), user.id)).map(activityItem)),
  };
}

export async function getSavedComparisonPageData(id: string) {
  if (!idSchema.safeParse(id).success) notFound();
  const user = await requireWorkspaceUser(comparisonHref(id));
  const result = await getWorkspaceComparison(storage(), user.id, id);
  if (!result) notFound();
  return { user, result };
}

export async function getAssistantListPageData(): Promise<AssistantListPageData> {
  const user = await requireWorkspaceUser("/asisten");
  return {
    user,
    sessions: await loadSection(() => getWorkspaceChatSessions(storage(), user.id)),
  };
}

export async function getAssistantDetailPageData(id: string): Promise<AssistantDetailPageData> {
  if (!idSchema.safeParse(id).success) notFound();
  const user = await requireWorkspaceUser(`/asisten/${id}`);
  const db = storage();
  const [detail, sessions] = await Promise.all([
    getWorkspaceChatDetail(db, user.id, id),
    getWorkspaceChatSessions(db, user.id),
  ]);
  if (!detail) notFound();
  return { user, detail, sessions };
}
