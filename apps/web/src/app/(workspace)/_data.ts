import "server-only";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { safeCallbackURL } from "@/components/auth/callback-url";
import type {
  ActivityKind,
  ActivityPageData,
  CollectionKind,
  CollectionPageData,
  WorkspaceOverviewData,
  WorkspaceUser,
} from "@/components/workspace/types";
import { getAuth } from "@/lib/auth";

const COLLECTION_KINDS: readonly CollectionKind[] = [
  "regulation",
  "document",
  "comparison",
  "saved_result",
];

const ACTIVITY_KINDS: readonly ActivityKind[] = [
  "draft",
  "published",
  "support",
];

export async function getOptionalWorkspaceUser(): Promise<WorkspaceUser | null> {
  const auth = getAuth();
  if (!auth) return null;

  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) return null;

    const isDemo = Boolean((session.user as { isDemo?: boolean }).isDemo);
    return {
      id: session.user.id,
      name: session.user.name || "Pengguna Juriscope",
      accountLabel: isDemo ? "Sesi penguji" : "Akun pribadi",
      isDemo,
    };
  } catch {
    return null;
  }
}

export async function requireWorkspaceUser(callbackRoute: string): Promise<WorkspaceUser> {
  const user = await getOptionalWorkspaceUser();
  if (!user) {
    const target = safeCallbackURL(callbackRoute);
    redirect(`/masuk?callbackURL=${encodeURIComponent(target)}`);
  }
  return user;
}

export async function getWorkspaceOverviewData(): Promise<WorkspaceOverviewData> {
  const user = await requireWorkspaceUser("/ruang-kerja");

  // TODO(integration): Ganti dengan pemanggilan apps/web/src/lib/workspace/contract.ts
  // untuk mengambil perbandingan terakhir, sesi asisten terakhir, ringkasan koleksi, dan aktivitas user.id.
  return {
    user,
    overview: {
      status: "ready",
      data: {
        lastComparison: null,
        lastAssistantSession: null,
      },
    },
    collection: {
      status: "ready",
      data: [],
    },
    activity: {
      status: "ready",
      data: [],
    },
  };
}

export async function getCollectionPageData(input?: {
  q?: string;
  kind?: string;
}): Promise<CollectionPageData> {
  const params = new URLSearchParams();
  if (input?.q) params.set("q", input.q);
  if (input?.kind) params.set("jenis", input.kind);
  const querySuffix = params.toString();
  const callbackRoute = querySuffix ? `/koleksi?${querySuffix}` : "/koleksi";

  const user = await requireWorkspaceUser(callbackRoute);

  const initialKind = COLLECTION_KINDS.includes(input?.kind as CollectionKind)
    ? (input?.kind as CollectionKind)
    : "all";

  // TODO(integration): Ganti dengan pemanggilan apps/web/src/lib/workspace/contract.ts
  // untuk mengambil item koleksi pribadi milik user.id.
  return {
    user,
    initialQuery: input?.q ?? "",
    initialKind,
    items: {
      status: "ready",
      data: [],
    },
  };
}

export async function getActivityPageData(input?: {
  kind?: string;
}): Promise<ActivityPageData> {
  const callbackRoute = input?.kind
    ? `/aktivitas?${new URLSearchParams({ jenis: input.kind }).toString()}`
    : "/aktivitas";

  const user = await requireWorkspaceUser(callbackRoute);

  const initialKind = ACTIVITY_KINDS.includes(input?.kind as ActivityKind)
    ? (input?.kind as ActivityKind)
    : "all";

  // TODO(integration): Ganti dengan pemanggilan apps/web/src/lib/workspace/contract.ts
  // untuk mengambil draf usulan redaksi, komentar terbit, dan dukungan milik user.id.
  return {
    user,
    initialKind,
    items: {
      status: "ready",
      data: [],
    },
  };
}
