import "server-only";

import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { safeCallbackURL } from "@/components/auth/callback-url";
import type {
  ActivityItem,
  AssistantDetailPageData,
  AssistantListPageData,
  CollectionItem,
  ProfilePageData,
  ProfileTab,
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
    email: session.user.email,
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

export async function getProfilePageData(input: {
  tab?: string;
  q?: string;
  kind?: string;
  activityKind?: string;
}): Promise<ProfilePageData> {
  const initialTab: ProfileTab =
    input.tab === "aktivitas"
      ? "aktivitas"
      : input.tab === "pengaturan"
        ? "pengaturan"
        : "koleksi";
  const params = new URLSearchParams();
  if (input.tab) params.set("tab", initialTab);
  if (input.q) params.set("q", input.q);
  if (input.kind) params.set("jenis", input.kind);
  if (input.activityKind) params.set("aktivitas", input.activityKind);

  const user = await requireWorkspaceUser(params.size ? `/profil?${params}` : "/profil");
  const kind = collectionKindSchema.safeParse(input.kind).data;
  const query = collectionQuerySchema.safeParse({ q: input.q, kind });
  const rawActKind = input.activityKind ?? (initialTab === "aktivitas" ? input.kind : undefined);
  const initialActivityKind =
    rawActKind === "draft" || rawActKind === "published" || rawActKind === "support"
      ? rawActKind
      : "all";

  const [collectionItems, allCollectionItems, activityItems] = await Promise.all([
    query.success
      ? loadSection(async () =>
          (await getWorkspaceCollection(storage(), user.id, query.data)).map(collectionItem),
        )
      : Promise.resolve({
          status: "error" as const,
          message: "Gunakan maksimal 200 karakter untuk mencari di koleksi.",
        }),
    query.success && (query.data.q || query.data.kind)
      ? loadSection(async () =>
          (await getWorkspaceCollection(storage(), user.id, {})).map(collectionItem),
        )
      : Promise.resolve(null),
    loadSection(async () => (await getWorkspaceActivity(storage(), user.id)).map(activityItem)),
  ]);

  const totalCollectionCount =
    allCollectionItems?.status === "ready"
      ? allCollectionItems.data.length
      : collectionItems.status === "ready"
        ? collectionItems.data.length
        : 0;
  const totalActivityCount = activityItems.status === "ready" ? activityItems.data.length : 0;

  return {
    user,
    initialTab,
    collection: {
      initialQuery: query.success ? (query.data.q ?? "") : (input.q ?? ""),
      initialKind: kind ?? "all",
      items: collectionItems,
      totalCount: totalCollectionCount,
    },
    activity: {
      initialKind: initialActivityKind,
      items: activityItems,
      totalCount: totalActivityCount,
    },
  };
}
