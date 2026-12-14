import type { Metadata } from "next";
import { getOptionalWorkspaceUser } from "@/app/(workspace)/_data";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { searchRegulations } from "@/lib/pasal-id";
import {
  mapSearchResultToChangeItem,
  normalizeRegulationHrefKey,
  REGULATION_CHANGES,
  type RegulationChangeItem,
  type RegulationChangeStatus,
  type RegulationKindCode,
} from "@/lib/regulation-catalog";
import { normalizeRegulationQuery, toUnifiedPasalHref } from "@/lib/regulation-search";
import { JelajahView } from "./jelajah-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Jelajahi & Cari Regulasi | Juriscope",
  description:
    "Cari undang-undang dan peraturan Indonesia, pantau perubahan terbaru, baca ringkasan bahasa manusia, dan aktifkan notifikasi pembaruan.",
};

const VALID_KINDS = new Set<RegulationKindCode>(["uu", "pp", "perpres", "perppu", "permen", "perda"]);
const LIVE_FEED_LIMIT = 12;

const STATUS_PRIORITY: Record<RegulationChangeStatus, number> = {
  Diubah: 3,
  Baru: 2,
  Rancangan: 1,
  Berlaku: 0,
};

type LatestFeed = {
  items: RegulationChangeItem[];
  isLive: boolean;
  updatedLabel: string | null;
};

const FEED_FRESH_MS = 600_000;
const FEED_SSR_BUDGET_MS = 2_500;

// ponytail: per-process L1 cache on globalThis (survives dev HMR); move to shared cache if multi-instance freshness matters.
type FeedCache = { feed: LatestFeed | null; fetchedAt: number; inFlight: Promise<LatestFeed> | null };
const feedCache: FeedCache = ((globalThis as { __jelajahFeedCache?: FeedCache }).__jelajahFeedCache ??= {
  feed: null,
  fetchedAt: 0,
  inFlight: null,
});

function fallbackFeed(): LatestFeed {
  return {
    items: [...REGULATION_CHANGES].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
    isLive: false,
    updatedLabel: null,
  };
}

function refreshFeed(): Promise<LatestFeed> {
  feedCache.inFlight ??= loadLiveLatestRegulations()
    .then((feed) => {
      if (feed.isLive) {
        feedCache.feed = feed;
        feedCache.fetchedAt = Date.now();
      }
      return feed;
    })
    .catch(() => fallbackFeed())
    .finally(() => {
      feedCache.inFlight = null;
    });
  return feedCache.inFlight;
}

async function fetchLiveLatestRegulations(): Promise<LatestFeed> {
  if (feedCache.feed) {
    if (Date.now() - feedCache.fetchedAt >= FEED_FRESH_MS) void refreshFeed();
    return feedCache.feed;
  }

  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<LatestFeed>((resolve) => {
    timer = setTimeout(() => resolve(fallbackFeed()), FEED_SSR_BUDGET_MS);
  });
  try {
    return await Promise.race([refreshFeed(), timeout]);
  } finally {
    clearTimeout(timer);
  }
}

async function loadLiveLatestRegulations(): Promise<LatestFeed> {
  const currentYear = new Date().getFullYear();
  const queries = [String(currentYear), String(currentYear - 1), "Perubahan"];

  const responses = await Promise.allSettled(
    queries.map((q) => searchRegulations(q, 12)),
  );

  const seen = new Set<string>();
  const liveItems: RegulationChangeItem[] = [];

  for (const response of responses) {
    if (response.status !== "fulfilled" || response.value.state !== "ready") {
      continue;
    }

    for (const result of response.value.results) {
      const unifiedHref = toUnifiedPasalHref(result.href);
      const key = normalizeRegulationHrefKey(unifiedHref);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      liveItems.push(mapSearchResultToChangeItem(result, unifiedHref));
    }
  }

  if (liveItems.length === 0) return fallbackFeed();

  liveItems.sort((a, b) => {
    const dateDiff = b.updatedAt.localeCompare(a.updatedAt);
    if (dateDiff !== 0) return dateDiff;
    return STATUS_PRIORITY[b.status] - STATUS_PRIORITY[a.status];
  });

  const updatedLabel = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(new Date());

  return {
    items: liveItems.slice(0, LIVE_FEED_LIMIT),
    isLive: true,
    updatedLabel,
  };
}

export default async function JelajahPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; jenis?: string | string[] }>;
}) {
  const [user, params, latestFeed] = await Promise.all([
    getOptionalWorkspaceUser(),
    searchParams,
    fetchLiveLatestRegulations(),
  ]);

  const rawQ = normalizeRegulationQuery(typeof params.q === "string" ? params.q : "");
  const initialSearch = rawQ.length >= 2 ? await searchRegulations(rawQ, 20) : null;

  const rawJenis = typeof params.jenis === "string" ? params.jenis.toLowerCase() : "";
  const initialKind =
    !rawQ && VALID_KINDS.has(rawJenis as RegulationKindCode)
      ? (rawJenis as RegulationKindCode)
      : null;

  return (
    <JuriscopePageFrame currentPage="/jelajah" isLoggedIn={Boolean(user)}>
      <JelajahView
        initialUser={user ? { id: user.id, name: user.name } : null}
        initialKind={initialKind}
        initialQuery={rawQ}
        initialSearch={initialSearch}
        initialChanges={latestFeed.items}
        isLiveFeed={latestFeed.isLive}
        liveUpdatedLabel={latestFeed.updatedLabel}
      />
    </JuriscopePageFrame>
  );
}
