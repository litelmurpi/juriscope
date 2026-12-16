"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  Check,
  ChevronDown,
  ChevronRight,
  ExternalLink,
  List,
  Loader2,
  MessageSquare,
  RotateCw,
  X,
} from "lucide-react";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type RefObject } from "react";
import {
  clearPendingIntent,
  readPendingIntent,
  savePendingIntent,
} from "@/components/workspace/pending-intent";
import {
  getOfficialArticleConnections,
  getOfficialArticleRisks,
  type OfficialArticleRisk,
} from "@/lib/official-analysis";
import type {
  OfficialDocument,
  OfficialNode,
  OfficialOutlineItem,
} from "@/lib/official-document/types";
import type { ChatSession } from "@/lib/workspace/contract";
import type { ExplainResponse } from "./article-impact-panel";
import { OfficialNodeView } from "./official-node-view";
import {
  collectStubNodeIds,
  extractArticlesFromNodes,
  isStubRootNode,
  mergeFetchedNodes,
  resolveAnchorTarget,
  type FlattenedOfficialArticle,
} from "./official-reader-utils";
import { OfficialRightPanel, type RightTab } from "./official-right-panel";
import { OfficialToc } from "./official-toc";
import styles from "./official-reader.module.css";

interface OfficialReaderWorkspaceProps {
  document: OfficialDocument;
  outline: OfficialOutlineItem[];
  regulationPath: string;
  regulationTitle: string;
  regulationSubtitle?: string;
  sourcePage: string | null;
  isLoggedIn: boolean;
  initialSaved: boolean;
}

const SETTLE_DEBOUNCE_MS = 700;
const HASH_DEBOUNCE_MS = 300;
const LOAD_ALL_BATCH_SIZE = 4;

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function useAccessibleDialog(
  isOpen: boolean,
  dialogRef: RefObject<HTMLDivElement | null>,
  closeBtnRef: RefObject<HTMLButtonElement | null>,
  backgroundRef: RefObject<HTMLDivElement | null>,
  onClose: () => void,
) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;

    const triggerEl = window.document.activeElement as HTMLElement | null;
    const prevOverflow = window.document.body.style.overflow;
    const bgEl = backgroundRef.current;

    window.document.body.style.overflow = "hidden";
    if (bgEl) {
      bgEl.inert = true;
    }

    const focusRaf = window.requestAnimationFrame(() => {
      closeBtnRef.current?.focus();
    });

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;

      const dialog = dialogRef.current;
      if (!dialog) return;
      const focusables = Array.from(
        dialog.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.getClientRects().length > 0);

      if (focusables.length === 0) {
        event.preventDefault();
        return;
      }

      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      const active = window.document.activeElement as HTMLElement | null;

      if (event.shiftKey) {
        if (!active || active === first || !dialog.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (!active || active === last || !dialog.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusRaf);
      window.removeEventListener("keydown", handleKeyDown);
      window.document.body.style.overflow = prevOverflow;
      if (bgEl) {
        bgEl.inert = false;
      }
      if (triggerEl && triggerEl.isConnected) {
        triggerEl.focus({ preventScroll: true });
      }
    };
  }, [backgroundRef, closeBtnRef, dialogRef, isOpen]);
}

export function OfficialReaderWorkspace({
  document: initialDocument,
  outline,
  regulationPath,
  regulationTitle,
  regulationSubtitle,
  sourcePage,
  isLoggedIn,
  initialSaved,
}: OfficialReaderWorkspaceProps) {
  const router = useRouter();
  const [nodes, setNodes] = useState<OfficialNode[]>(initialDocument.nodes);
  const [loadingNodeIds, setLoadingNodeIds] = useState<Set<string>>(() => new Set());
  const [fetchedNodeIds, setFetchedNodeIds] = useState<Set<string>>(() => new Set());
  const [failedNodeIds, setFailedNodeIds] = useState<Set<string>>(() => new Set());
  const [loadingAll, setLoadingAll] = useState(false);

  const [pembukaanOpen, setPembukaanOpen] = useState(false);
  const [penutupOpen, setPenutupOpen] = useState(false);
  const [showOriginalMarkers, setShowOriginalMarkers] = useState(false);

  const [outlineFilter, setOutlineFilter] = useState<"all" | "risk">("all");
  const [outlineQuery, setOutlineQuery] = useState("");
  const [rightTab, setRightTab] = useState<RightTab>("impact");
  const [initialDraftId, setInitialDraftId] = useState<string | undefined>(undefined);
  const [impactCache, setImpactCache] = useState<Record<string, ExplainResponse>>({});

  const [isDesktop, setIsDesktop] = useState<boolean | null>(null);
  const [mobileTocOpen, setMobileTocOpen] = useState(false);
  const [mobileAnalysisOpen, setMobileAnalysisOpen] = useState(false);

  const backgroundContentRef = useRef<HTMLDivElement | null>(null);
  const streamRef = useRef<HTMLDivElement | null>(null);
  const tocDialogRef = useRef<HTMLDivElement | null>(null);
  const tocCloseBtnRef = useRef<HTMLButtonElement | null>(null);
  const analysisDialogRef = useRef<HTMLDivElement | null>(null);
  const analysisCloseBtnRef = useRef<HTMLButtonElement | null>(null);

  const handleStoreImpactCache = useCallback((key: string, payload: ExplainResponse) => {
    setImpactCache((prev) => ({ ...prev, [key]: payload }));
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const syncViewport = () => setIsDesktop(mq.matches);
    syncViewport();
    mq.addEventListener("change", syncViewport);
    return () => mq.removeEventListener("change", syncViewport);
  }, []);

  const [saved, setSaved] = useState(initialSaved);
  const [savingCollection, setSavingCollection] = useState(false);
  const [collectionError, setCollectionError] = useState<string | null>(null);
  const [startingChatNodeId, setStartingChatNodeId] = useState<string | null>(null);
  const [chatError, setChatError] = useState<string | null>(null);

  const [isLocked, setIsLocked] = useState(false);
  const [lockedArticleId, setLockedArticleId] = useState<string | null>(null);

  const articles = useMemo(() => extractArticlesFromNodes(nodes), [nodes]);

  const [visibleArticleId, setVisibleArticleId] = useState<string | null>(
    () => articles[0]?.id ?? null,
  );
  const [settledArticleId, setSettledArticleId] = useState<string | null>(
    () => articles[0]?.id ?? null,
  );
  const [activeOutlineId, setActiveOutlineId] = useState<string | null>(
    () => articles[0]?.id ?? outline[0]?.id ?? null,
  );

  const [initialSyncReady, setInitialSyncReady] = useState(false);
  const resumedRef = useRef(false);
  const suppressScrollspyUntilRef = useRef(0);
  const pendingJumpRef = useRef<{
    targetId: string;
    instantScroll: boolean;
    immediateSettle: boolean;
  } | null>(null);
  const isLockedRef = useRef(isLocked);
  isLockedRef.current = isLocked;
  const nodesRef = useRef(nodes);
  nodesRef.current = nodes;
  const articlesRef = useRef(articles);
  articlesRef.current = articles;
  const loadingRef = useRef(loadingNodeIds);
  loadingRef.current = loadingNodeIds;
  const fetchedRef = useRef(fetchedNodeIds);
  fetchedRef.current = fetchedNodeIds;
  const failedRef = useRef(failedNodeIds);
  failedRef.current = failedNodeIds;
  const inFlightFetchesRef = useRef<Map<string, Promise<boolean>>>(new Map());

  // Keep visible/settled initialized once progressive articles arrive
  useEffect(() => {
    if (!visibleArticleId && articles.length > 0) {
      setVisibleArticleId(articles[0].id);
      setSettledArticleId(articles[0].id);
      setActiveOutlineId(articles[0].id);
    }
  }, [articles, visibleArticleId]);

  const risksByNodeId = useMemo(() => {
    const map = new Map<string, OfficialArticleRisk[]>();
    for (const art of articles) {
      map.set(art.id, getOfficialArticleRisks(art.text));
    }
    return map;
  }, [articles]);

  const anyRisks = useMemo(
    () => articles.some((art) => (risksByNodeId.get(art.id)?.length ?? 0) > 0),
    [articles, risksByNodeId],
  );

  const articleAnchorByNumber = useMemo(() => {
    const map = new Map<string, string>();
    for (const art of articles) {
      const key = art.number.toUpperCase();
      if (!map.has(key)) map.set(key, art.id);
    }
    return map;
  }, [articles]);

  const visibleArticle: FlattenedOfficialArticle | null = useMemo(
    () => articles.find((a) => a.id === visibleArticleId) ?? articles[0] ?? null,
    [articles, visibleArticleId],
  );

  const settledArticle: FlattenedOfficialArticle | null = useMemo(
    () => articles.find((a) => a.id === settledArticleId) ?? visibleArticle,
    [articles, settledArticleId, visibleArticle],
  );

  const lockedArticle: FlattenedOfficialArticle | null = useMemo(
    () => articles.find((a) => a.id === lockedArticleId) ?? visibleArticle,
    [articles, lockedArticleId, visibleArticle],
  );

  const displayArticle = isLocked ? lockedArticle : visibleArticle;

  const displayRisks = useMemo(
    () => (displayArticle ? risksByNodeId.get(displayArticle.id) ?? [] : []),
    [displayArticle, risksByNodeId],
  );

  const analysisArticleItems = useMemo(
    () => articles.map((a) => ({ number: a.number, text: a.text, page: a.page })),
    [articles],
  );

  const displayConnections = useMemo(
    () =>
      displayArticle
        ? getOfficialArticleConnections(displayArticle.number, analysisArticleItems)
        : [],
    [analysisArticleItems, displayArticle],
  );

  const unloadedRootIds = useMemo(
    () => collectStubNodeIds(nodes, fetchedNodeIds),
    [fetchedNodeIds, nodes],
  );

  const fetchRootNodes = useCallback(
    async (ids: string[]) => {
      const existingPromises: Promise<boolean>[] = [];
      const toFetch: string[] = [];

      for (const id of ids) {
        if (fetchedRef.current.has(id)) continue;
        const inflight = inFlightFetchesRef.current.get(id);
        if (inflight) {
          existingPromises.push(inflight);
        } else if (!loadingRef.current.has(id)) {
          toFetch.push(id);
        }
      }

      let newPromise: Promise<boolean> | null = null;
      if (toFetch.length > 0) {
        setLoadingNodeIds((prev) => {
          const next = new Set(prev);
          for (const id of toFetch) next.add(id);
          return next;
        });
        setFailedNodeIds((prev) => {
          const next = new Set(prev);
          for (const id of toFetch) next.delete(id);
          return next;
        });

        newPromise = (async () => {
          try {
            const query = new URLSearchParams({
              frbr: initialDocument.frbr,
              ids: toFetch.join(","),
            });
            const response = await fetch(`/api/regulasi/nodes?${query.toString()}`);
            if (!response.ok) {
              throw new Error(`HTTP ${response.status}`);
            }
            const payload = (await response.json()) as { nodes?: OfficialNode[] };
            const incoming = payload.nodes ?? [];
            if (incoming.length > 0) {
              const byId = new Map(incoming.map((n) => [n.id, n]));
              setNodes((prev) => mergeFetchedNodes(prev, byId));
            }
            setFetchedNodeIds((prev) => {
              const next = new Set(prev);
              for (const id of toFetch) next.add(id);
              return next;
            });
            return true;
          } catch {
            setFailedNodeIds((prev) => {
              const next = new Set(prev);
              for (const id of toFetch) next.add(id);
              return next;
            });
            return false;
          } finally {
            for (const id of toFetch) inFlightFetchesRef.current.delete(id);
            setLoadingNodeIds((prev) => {
              const next = new Set(prev);
              for (const id of toFetch) next.delete(id);
              return next;
            });
          }
        })();

        for (const id of toFetch) {
          inFlightFetchesRef.current.set(id, newPromise);
        }
      }

      const waiters = newPromise ? [...existingPromises, newPromise] : existingPromises;
      if (waiters.length === 0) return false;
      const results = await Promise.all(waiters);
      return results.every(Boolean);
    },
    [initialDocument.frbr],
  );

  const handleLoadAll = useCallback(async () => {
    if (loadingAll || unloadedRootIds.length === 0) return;
    setLoadingAll(true);
    try {
      for (let i = 0; i < unloadedRootIds.length; i += LOAD_ALL_BATCH_SIZE) {
        const batch = unloadedRootIds.slice(i, i + LOAD_ALL_BATCH_SIZE);
        await fetchRootNodes(batch);
      }
    } finally {
      setLoadingAll(false);
    }
  }, [fetchRootNodes, loadingAll, unloadedRootIds]);

  // Progressive load stub root nodes on scroll via IntersectionObserver
  useEffect(() => {
    if (unloadedRootIds.length === 0) return;
    const elements = Array.from(
      window.document.querySelectorAll<HTMLElement>("[data-stub-root-id]"),
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visibleIds = entries
          .filter((entry) => entry.isIntersecting)
          .map((entry) => entry.target.getAttribute("data-stub-root-id"))
          .filter((id): id is string => Boolean(id))
          .filter((id) => !failedRef.current.has(id));
        if (visibleIds.length > 0) {
          void fetchRootNodes(visibleIds);
        }
      },
      { rootMargin: "500px 0px" },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
  }, [fetchRootNodes, unloadedRootIds]);

  // Debounced settledArticle update when visibleArticle changes
  useEffect(() => {
    if (!visibleArticleId || isLocked) return;
    const timer = window.setTimeout(() => {
      setSettledArticleId(visibleArticleId);
    }, SETTLE_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [isLocked, visibleArticleId]);

  // Debounced URL hash replaceState as user scrolls
  useEffect(() => {
    if (!activeOutlineId || !initialSyncReady) return;
    const timer = window.setTimeout(() => {
      if (Date.now() < suppressScrollspyUntilRef.current) return;
      const nextHash = `#${activeOutlineId}`;
      if (window.location.hash.toLowerCase() !== nextHash.toLowerCase()) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}${nextHash}`,
        );
      }
    }, HASH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [activeOutlineId, initialSyncReady]);

  // Scrollspy (O(log n) binary search on cached vertical offsets, refreshed on resize/layout shifts)
  useEffect(() => {
    if (window.location.hash) {
      suppressScrollspyUntilRef.current = Math.max(
        suppressScrollspyUntilRef.current,
        Date.now() + 900,
      );
    }
    const articleEls = Array.from(
      window.document.querySelectorAll<HTMLElement>("[data-article-id]"),
    );
    if (articleEls.length === 0) return;

    interface OffsetEntry {
      id: string;
      el: HTMLElement;
      bottomDoc: number;
    }

    let offsets: OffsetEntry[] = [];
    const measureOffsets = () => {
      const scrollY = window.scrollY;
      offsets = articleEls
        .map((el) => {
          const rect = el.getBoundingClientRect();
          const id = el.getAttribute("data-article-id") ?? "";
          return {
            id,
            el,
            height: rect.height,
            bottomDoc: rect.bottom + scrollY,
          };
        })
        .filter((entry) => Boolean(entry.id) && entry.height > 0)
        .map(({ id, el, bottomDoc }) => ({ id, el, bottomDoc }));
    };

    const findBottomCrossed = () => {
      if (offsets.length === 0) return null;
      const thresholdDoc = window.scrollY + 96;
      let lo = 0;
      let hi = offsets.length - 1;
      let ans = offsets.length - 1;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (offsets[mid].bottomDoc > thresholdDoc) {
          ans = mid;
          hi = mid - 1;
        } else {
          lo = mid + 1;
        }
      }
      // Verify live bounding box of the binary-searched candidate in case content-visibility shifted heights
      const candidate = offsets[ans];
      if (candidate && candidate.el.getBoundingClientRect().bottom <= 96) {
        measureOffsets();
        lo = 0;
        hi = offsets.length - 1;
        ans = offsets.length - 1;
        const freshThreshold = window.scrollY + 96;
        while (lo <= hi) {
          const mid = (lo + hi) >> 1;
          if (offsets[mid].bottomDoc > freshThreshold) {
            ans = mid;
            hi = mid - 1;
          } else {
            lo = mid + 1;
          }
        }
      }
      return offsets[ans]?.id ?? null;
    };

    const updateTopmostVisible = () => {
      if (Date.now() < suppressScrollspyUntilRef.current) return;
      const id = findBottomCrossed();
      if (id) {
        setVisibleArticleId(id);
        setActiveOutlineId(id);
      }
    };

    measureOffsets();

    let resizeTimer = 0;
    const scheduleMeasure = () => {
      if (resizeTimer) return;
      resizeTimer = window.requestAnimationFrame(() => {
        resizeTimer = 0;
        measureOffsets();
      });
    };

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(scheduleMeasure) : null;
    if (resizeObserver && streamRef.current) {
      resizeObserver.observe(streamRef.current);
    }

    let rafId = 0;
    const onScroll = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateTopmostVisible();
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", scheduleMeasure, { passive: true });
    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", scheduleMeasure);
      if (rafId) window.cancelAnimationFrame(rafId);
      if (resizeTimer) window.cancelAnimationFrame(resizeTimer);
    };
  }, [articles.length, pembukaanOpen, penutupOpen]);

  const scrollElementIntoView = useCallback((targetId: string, instant = false) => {
    const el = window.document.getElementById(targetId);
    if (!el) return false;
    const reducedMotion = instant || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const convergeAlign = (attemptsLeft: number, settledCount = 0) => {
      const targetEl = window.document.getElementById(targetId);
      if (!targetEl) return;
      const top = targetEl.getBoundingClientRect().top;
      if (Math.abs(top - 84) > 10) {
        suppressScrollspyUntilRef.current = Date.now() + 500;
        window.scrollBy({ top: top - 84, behavior: "instant" });
        if (attemptsLeft > 0) {
          window.setTimeout(() => convergeAlign(attemptsLeft - 1, 0), 65);
        }
      } else if (settledCount < 1 && attemptsLeft > 0) {
        // Confirm one frame/layout tick later in case nearby content-visibility blocks expand
        suppressScrollspyUntilRef.current = Date.now() + 300;
        window.setTimeout(() => convergeAlign(attemptsLeft - 1, settledCount + 1), 130);
      }
    };

    if (reducedMotion) {
      el.scrollIntoView({ behavior: "instant", block: "start" });
      convergeAlign(20, 0);
    } else {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      window.setTimeout(() => convergeAlign(12, 0), 460);
    }
    return true;
  }, []);

  // Fulfill pending post-load scroll once newly fetched stub nodes/collapsibles commit to DOM
  useEffect(() => {
    const pending = pendingJumpRef.current;
    if (!pending) return;
    const targetEl = window.document.getElementById(pending.targetId);
    if (!targetEl) return;

    pendingJumpRef.current = null;
    const matchedArticle = articles.find((a) => a.id === pending.targetId);
    if (matchedArticle) {
      setVisibleArticleId(matchedArticle.id);
      if (pending.immediateSettle && !isLockedRef.current) {
        setSettledArticleId(matchedArticle.id);
      }
    }

    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        scrollElementIntoView(pending.targetId, pending.instantScroll);
      });
    });
  }, [articles, nodes, pembukaanOpen, penutupOpen, scrollElementIntoView]);

  const jumpToAnchor = useCallback(
    async (rawAnchor: string, immediateSettle = true, instantScroll = false) => {
      const resolved = resolveAnchorTarget(rawAnchor, outline, nodesRef.current);
      const targetId = resolved?.targetId ?? rawAnchor.replace(/^#/, "");

      suppressScrollspyUntilRef.current = Date.now() + (instantScroll ? 1000 : 1200);

      let needsRenderWait = false;
      if (
        targetId === "pembukaan" ||
        targetId === "menimbang" ||
        targetId === "mengingat"
      ) {
        setPembukaanOpen(true);
        needsRenderWait = true;
      }
      if (targetId.endsWith("penutup")) {
        setPenutupOpen(true);
        needsRenderWait = true;
      }

      if (resolved?.rootId) {
        const hasStub = collectStubNodeIds(nodesRef.current).includes(resolved.rootId);
        if (hasStub) {
          pendingJumpRef.current = { targetId, instantScroll, immediateSettle };
          needsRenderWait = true;
          suppressScrollspyUntilRef.current = Date.now() + 15000;
          await fetchRootNodes([resolved.rootId]);
          suppressScrollspyUntilRef.current = Date.now() + 1200;
        }
      }

      if (needsRenderWait) {
        pendingJumpRef.current = { targetId, instantScroll, immediateSettle };
      }

      setActiveOutlineId(targetId);
      const matchedArticle = articlesRef.current.find((a) => a.id === targetId);
      if (matchedArticle) {
        setVisibleArticleId(matchedArticle.id);
        if (immediateSettle && !isLockedRef.current) {
          setSettledArticleId(matchedArticle.id);
        }
      }

      const nextHash = `#${targetId}`;
      if (window.location.hash.toLowerCase() !== nextHash.toLowerCase()) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}${nextHash}`,
        );
      }
      setMobileTocOpen(false);

      if (!needsRenderWait) {
        window.requestAnimationFrame(() => {
          window.requestAnimationFrame(() => {
            scrollElementIntoView(targetId, instantScroll);
          });
        });
      }
    },
    [fetchRootNodes, outline, scrollElementIntoView],
  );

  const jumpToAnchorRef = useRef(jumpToAnchor);
  jumpToAnchorRef.current = jumpToAnchor;

  const jumpToArticleNumber = useCallback(
    (articleNumber: string) => {
      const clean = articleNumber.replace(/\s+/g, "").toUpperCase();
      const targetId =
        articleAnchorByNumber.get(clean) ?? `pasal-${clean.toLowerCase()}`;
      void jumpToAnchor(targetId, true);
    },
    [articleAnchorByNumber, jumpToAnchor],
  );

  // Sync initial URL query (?tab=..., ?draft=...) & initial hash once on mount
  useEffect(() => {
    async function syncInitialLocation() {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get("tab");
      const isSmallViewport = !window.matchMedia("(min-width: 1024px)").matches;
      if (tab === "diskusi") {
        setRightTab("discussion");
        if (isSmallViewport) setMobileAnalysisOpen(true);
      } else if (tab === "rujukan") {
        setRightTab("references");
        if (isSmallViewport) setMobileAnalysisOpen(true);
      } else if (tab === "dampak") {
        setRightTab("impact");
        if (isSmallViewport) setMobileAnalysisOpen(true);
      }
      const draft = params.get("draft");
      if (draft) setInitialDraftId(draft);

      const rawHash = window.location.hash;
      if (rawHash) {
        await jumpToAnchorRef.current(rawHash, true, true);
      }
      setInitialSyncReady(true);
    }

    void syncInitialLocation();
  }, []);

  // Follow browser hashchange independently of progressive node loading
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash) {
        void jumpToAnchorRef.current(window.location.hash, true, true);
      }
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useAccessibleDialog(
    mobileTocOpen,
    tocDialogRef,
    tocCloseBtnRef,
    backgroundContentRef,
    () => setMobileTocOpen(false),
  );

  useAccessibleDialog(
    mobileAnalysisOpen,
    analysisDialogRef,
    analysisCloseBtnRef,
    backgroundContentRef,
    () => setMobileAnalysisOpen(false),
  );

  const currentReturnUrl = useCallback(
    (tabOverride?: RightTab) => {
      const targetTab = tabOverride ?? rightTab;
      const target = displayArticle;
      const anchor = target ? `#${target.id}` : "";
      if (targetTab === "discussion") return `/regulasi/${regulationPath}?tab=diskusi${anchor}`;
      if (targetTab === "references") return `/regulasi/${regulationPath}?tab=rujukan${anchor}`;
      return `/regulasi/${regulationPath}${anchor}`;
    },
    [displayArticle, regulationPath, rightTab],
  );

  const performSaveToCollection = useCallback(async () => {
    const returnUrl = currentReturnUrl();
    if (!isLoggedIn) {
      savePendingIntent({
        kind: "save_regulation",
        frbr: regulationPath,
        title: regulationTitle,
        subtitle: regulationSubtitle,
        returnUrl,
      });
      router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
      return;
    }

    setSavingCollection(true);
    setCollectionError(null);
    try {
      const response = await fetch("/api/collection", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind: "regulation",
          frbr: regulationPath,
          title: regulationTitle.slice(0, 200),
          subtitle: regulationSubtitle?.slice(0, 300),
        }),
      });
      if (response.status === 401) {
        savePendingIntent({
          kind: "save_regulation",
          frbr: regulationPath,
          title: regulationTitle,
          subtitle: regulationSubtitle,
          returnUrl,
        });
        setSavingCollection(false);
        router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
        return;
      }
      if (!response.ok) {
        setCollectionError("Gagal menyimpan ke koleksi. Silakan coba lagi.");
        setSavingCollection(false);
        return;
      }
      setSaved(true);
    } catch {
      setCollectionError("Koneksi terganggu saat menyimpan ke koleksi.");
    } finally {
      setSavingCollection(false);
    }
  }, [currentReturnUrl, isLoggedIn, regulationPath, regulationSubtitle, regulationTitle, router]);

  const startAssistantChat = useCallback(
    async (
      nodeId: string,
      chatTitle: string,
      context: { kind: "article"; ref: string; selectedText: string },
    ) => {
      const returnUrl = currentReturnUrl();
      if (!isLoggedIn) {
        savePendingIntent({ kind: "start_chat", title: chatTitle, context, returnUrl });
        router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
        return;
      }

      setStartingChatNodeId(nodeId);
      setChatError(null);
      try {
        const response = await fetch("/api/chat/sessions", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: chatTitle, context }),
        });
        if (response.status === 401) {
          savePendingIntent({ kind: "start_chat", title: chatTitle, context, returnUrl });
          setStartingChatNodeId(null);
          router.push(`/masuk?callbackURL=${encodeURIComponent(returnUrl)}`);
          return;
        }
        if (!response.ok) {
          setChatError("Sesi asisten gagal dibuat. Teks pasal tetap bisa dibaca, silakan coba lagi.");
          setStartingChatNodeId(null);
          return;
        }
        const session = (await response.json()) as ChatSession;
        router.push(`/asisten/${session.id}`);
      } catch {
        setChatError("Koneksi terganggu saat membuka asisten. Silakan coba lagi.");
        setStartingChatNodeId(null);
      }
    },
    [currentReturnUrl, isLoggedIn, router],
  );

  // Resume pending collection/chat intent after returning from /masuk
  useEffect(() => {
    if (!isLoggedIn || resumedRef.current) return;
    const pending = readPendingIntent();
    if (!pending) return;

    if (pending.kind === "save_regulation" && pending.frbr === regulationPath) {
      resumedRef.current = true;
      clearPendingIntent();
      void performSaveToCollection();
    } else if (
      pending.kind === "start_chat" &&
      pending.context.kind === "article" &&
      "ref" in pending.context &&
      pending.context.ref.startsWith(`${regulationPath.replace(/^\//, "").toLowerCase()}#`)
    ) {
      resumedRef.current = true;
      clearPendingIntent();
      void startAssistantChat("resumed", pending.title, {
        kind: "article",
        ref: pending.context.ref,
        selectedText: pending.context.selectedText,
      });
    }
  }, [isLoggedIn, performSaveToCollection, regulationPath, startAssistantChat]);

  const handleAskJuris = useCallback(
    (articleNumber: string, nodeId: string, text: string) => {
      if (startingChatNodeId) return;
      const normalizedArticle = text.replace(/\s+/g, " ").trim();
      const rawSelection =
        typeof window !== "undefined"
          ? window.getSelection()?.toString().replace(/\s+/g, " ").trim() ?? ""
          : "";
      const selectedText =
        rawSelection && normalizedArticle.includes(rawSelection)
          ? rawSelection
          : normalizedArticle;
      if (!selectedText) return;

      const normalizedPath = regulationPath.replace(/^\//, "").toLowerCase();
      const ref = `${normalizedPath}#${nodeId.toLowerCase()}`;
      const chatTitle = `${regulationTitle} — Pasal ${articleNumber}`.slice(0, 200);
      void startAssistantChat(nodeId, chatTitle, {
        kind: "article",
        ref,
        selectedText,
      });
    },
    [regulationPath, regulationTitle, startAssistantChat, startingChatNodeId],
  );

  const handleCopyLink = useCallback(
    (nodeId: string) => {
      const url = `${window.location.origin}${window.location.pathname}${window.location.search}#${nodeId}`;
      window.history.replaceState(
        null,
        "",
        `${window.location.pathname}${window.location.search}#${nodeId}`,
      );
      setActiveOutlineId(nodeId);
      void navigator.clipboard?.writeText(url).catch(() => {});
    },
    [],
  );

  const handleFocusRisks = useCallback(
    (articleNumber: string, nodeId: string) => {
      setIsLocked(true);
      setLockedArticleId(nodeId);
      setVisibleArticleId(nodeId);
      setSettledArticleId(nodeId);
      setActiveOutlineId(nodeId);
      setRightTab("impact");
      if (window.innerWidth < 1024) {
        setMobileAnalysisOpen(true);
      }
      const nextHash = `#${nodeId}`;
      if (window.location.hash.toLowerCase() !== nextHash.toLowerCase()) {
        window.history.replaceState(
          null,
          "",
          `${window.location.pathname}${window.location.search}${nextHash}`,
        );
      }
    },
    [],
  );

  const handleToggleLock = useCallback(() => {
    setIsLocked((prev) => {
      const next = !prev;
      if (next) {
        const currentId = visibleArticle?.id ?? articles[0]?.id ?? null;
        setLockedArticleId(currentId);
      } else {
        setLockedArticleId(null);
        if (visibleArticle) setSettledArticleId(visibleArticle.id);
      }
      return next;
    });
  }, [articles, visibleArticle]);

  // Group consecutive "considering" & "observing" root nodes into collapsible Pembukaan
  const streamBlocks = useMemo(() => {
    const result: Array<
      | { type: "pembukaan"; items: OfficialNode[] }
      | { type: "node"; node: OfficialNode }
    > = [];
    let pembukaanBuffer: OfficialNode[] = [];

    for (const node of nodes) {
      if (node.kind === "considering" || node.kind === "observing") {
        pembukaanBuffer.push(node);
      } else {
        if (pembukaanBuffer.length > 0) {
          result.push({ type: "pembukaan", items: pembukaanBuffer });
          pembukaanBuffer = [];
        }
        result.push({ type: "node", node });
      }
    }
    if (pembukaanBuffer.length > 0) {
      result.push({ type: "pembukaan", items: pembukaanBuffer });
    }
    return result;
  }, [nodes]);

  const officialSourceHref = sourcePage ?? initialDocument.sources[0]?.url ?? null;
  const loadedStubCount = nodes.length - unloadedRootIds.length;

  return (
    <div data-official-workspace="true" className={`ws-embedded ${styles.workspace}`}>
      <div ref={backgroundContentRef} className="grid gap-[18px]">
      {/* Top Toolbar */}
      <div className={styles.toolbar}>
        <div className={styles.toolbarMeta}>
          <span className={styles.kickerBadge}>
            <span aria-hidden="true" className={styles.kickerDot} />
            <span>
              {initialDocument.extraction.method === "ocr"
                ? "Teks hasil pindaian"
                : "Naskah resmi terstruktur"}
            </span>
          </span>
          <span className={styles.metaNote}>
            {initialDocument.pageCount} halaman · {outline.filter((o) => o.kind === "article").length} pasal
          </span>
          {initialDocument.extraction.method === "ocr" ||
          initialDocument.extraction.issues.length > 0 ? (
            <div className={styles.extractionNotice}>
              <span>
                {initialDocument.extraction.method === "ocr"
                  ? "Naskah ini hasil pemindaian teks otomatis. Bandingkan dengan naskah sumber bila ragu."
                  : "Sebagian nomor atau teks dibaca ulang otomatis dari PDF resmi. Bandingkan dengan naskah sumber bila ragu."}
              </span>
              {initialDocument.extraction.issues.length > 0 ? (
                <details className={styles.extractionDetails}>
                  <summary>Detail teknis ({initialDocument.extraction.issues.length})</summary>
                  <ul className={styles.extractionIssuesList}>
                    {initialDocument.extraction.issues.map((issue, idx) => (
                      <li key={idx}>{issue}</li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </div>
          ) : null}
        </div>

        <div className={styles.toolbarActions}>
          <button
            type="button"
            aria-pressed={showOriginalMarkers}
            onClick={() => setShowOriginalMarkers((prev) => !prev)}
            className={`${styles.pillButton} ${showOriginalMarkers ? styles.pillButtonActive : ""}`}
          >
            <span>Tampilkan penanda halaman asli</span>
          </button>

          {unloadedRootIds.length > 0 ? (
            <button
              type="button"
              onClick={() => void handleLoadAll()}
              disabled={loadingAll}
              className={styles.pillButton}
            >
              {loadingAll ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                  <span>
                    Memuat ({loadedStubCount}/{nodes.length})...
                  </span>
                </>
              ) : (
                <span>Muat seluruh naskah</span>
              )}
            </button>
          ) : null}

          {saved ? (
            <Link href="/profil?tab=koleksi" className={`${styles.pillButton} ${styles.pillButtonActive}`}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tersimpan di koleksi</span>
            </Link>
          ) : (
            <button
              type="button"
              disabled={savingCollection}
              onClick={() => void performSaveToCollection()}
              className={styles.pillButton}
            >
              {savingCollection ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
              ) : (
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{savingCollection ? "Menyimpan..." : "Simpan ke koleksi"}</span>
            </button>
          )}

          {officialSourceHref ? (
            <a
              href={officialSourceHref}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Naskah resmi (buka di tab baru)"
              className={styles.pillButton}
            >
              <span>Naskah resmi</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          ) : null}
        </div>
      </div>

      {collectionError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-2.5 text-[13px] text-[var(--diff-del-ink)]"
        >
          <span>{collectionError}</span>
          <button
            type="button"
            onClick={() => void performSaveToCollection()}
            className="ws-interactive inline-flex min-h-[34px] items-center gap-1 rounded-[10px] bg-[var(--ws-ink)] px-3 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            <RotateCw className="h-3 w-3" aria-hidden="true" />
            <span>Coba lagi</span>
          </button>
        </div>
      ) : null}

      {chatError ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-[10px] border border-[var(--diff-del-ink)]/30 bg-[var(--diff-del-bg)] px-4 py-2.5 text-[13px] text-[var(--diff-del-ink)]"
        >
          <span>{chatError}</span>
          <button
            type="button"
            onClick={() => setChatError(null)}
            className="ws-interactive inline-flex min-h-[34px] items-center rounded-[10px] bg-[var(--ws-ink)] px-3 text-[12px] font-semibold text-[var(--ws-surface)]"
          >
            Tutup
          </button>
        </div>
      ) : null}

      {/* 3-Pane Workspace */}
      <div className={styles.grid}>
        {/* Left Sticky TOC (Desktop >= 1024px) */}
        <aside aria-label="Daftar Isi" data-toc-scroll="true" className={styles.tocAside}>
          <OfficialToc
            outline={outline}
            activeOutlineId={activeOutlineId}
            risksByNodeId={risksByNodeId}
            outlineFilter={outlineFilter}
            onChangeFilter={setOutlineFilter}
            query={outlineQuery}
            onChangeQuery={setOutlineQuery}
            onSelectAnchor={(id) => void jumpToAnchor(id, true)}
            anyRisks={anyRisks}
            inputId="toc-search-desktop"
          />
        </aside>

        {/* Center Continuous Legal Document Stream */}
        <section aria-label="Naskah lengkap peraturan" className={styles.documentPaper}>
          {unloadedRootIds.length > 0 ? (
            <div className={styles.loadAllBanner}>
              <p className={styles.loadAllNote}>
                Bagian lanjutan dimuat otomatis saat digulir. Untuk mencari dengan Ctrl+F atau mencetak seluruh dokumen, muat semua bagian sekaligus.
              </p>
              <button
                type="button"
                onClick={() => void handleLoadAll()}
                disabled={loadingAll}
                className={`${styles.pillButton} ${styles.pillButtonPrimary}`}
              >
                {loadingAll ? "Memuat seluruh naskah..." : "Muat seluruh naskah"}
              </button>
            </div>
          ) : null}

          <div ref={streamRef} className={styles.documentStream}>
            {streamBlocks.map((block, index) => {
              if (block.type === "pembukaan") {
                const firstPage = block.items[0]?.pageStart ?? 1;
                return (
                  <section
                    key={`pembukaan-${index}`}
                    id="pembukaan"
                    className={`${styles.collapsibleBlock} ${styles.anchorTarget}`}
                    aria-label="Pembukaan: Menimbang dan Mengingat"
                  >
                    <button
                      type="button"
                      aria-expanded={pembukaanOpen}
                      onClick={() => setPembukaanOpen((prev) => !prev)}
                      className={styles.collapsibleTrigger}
                    >
                      <span className="inline-flex items-center gap-2">
                        {pembukaanOpen ? (
                          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>Pembukaan (Menimbang & Mengingat)</span>
                      </span>
                      <span className={styles.collapsibleSub}>
                        {pembukaanOpen ? "Tutup" : `Hlm. ${firstPage} · Buka konsiderans`}
                      </span>
                    </button>

                    {pembukaanOpen ? (
                      <div className={styles.collapsibleBody}>
                        {block.items.map((item) => (
                          <Fragment key={item.id}>
                            <OfficialNodeView
                              node={item}
                              depth={0}
                              activeArticleId={visibleArticle?.id ?? null}
                              risksByNodeId={risksByNodeId}
                              articleAnchorByNumber={articleAnchorByNumber}
                              startingChatArticleId={startingChatNodeId}
                              penutupOpen={penutupOpen}
                              showOriginalMarkers={showOriginalMarkers}
                              onTogglePenutup={() => setPenutupOpen((prev) => !prev)}
                              onJumpToAnchor={(id) => void jumpToAnchor(id, true)}
                              onCopyLink={(id) => handleCopyLink(id)}
                              onFocusRisks={handleFocusRisks}
                              onAskJuris={handleAskJuris}
                              onLoadStub={(id) => void fetchRootNodes([id])}
                              loadingNodeIds={loadingNodeIds}
                              failedNodeIds={failedNodeIds}
                            />
                          </Fragment>
                        ))}
                      </div>
                    ) : null}
                  </section>
                );
              }

              return (
                <OfficialNodeView
                  key={block.node.id}
                  node={block.node}
                  depth={0}
                  activeArticleId={visibleArticle?.id ?? null}
                  risksByNodeId={risksByNodeId}
                  articleAnchorByNumber={articleAnchorByNumber}
                  startingChatArticleId={startingChatNodeId}
                  penutupOpen={penutupOpen}
                  showOriginalMarkers={showOriginalMarkers}
                  onTogglePenutup={() => setPenutupOpen((prev) => !prev)}
                  onJumpToAnchor={(id) => void jumpToAnchor(id, true)}
                  onCopyLink={(id) => handleCopyLink(id)}
                  onFocusRisks={handleFocusRisks}
                  onAskJuris={handleAskJuris}
                  onLoadStub={(id) => void fetchRootNodes([id])}
                  loadingNodeIds={loadingNodeIds}
                  failedNodeIds={failedNodeIds}
                />
              );
            })}
          </div>
        </section>

        {/* Right Sticky Analysis & Participation Panel (Mounted ONLY on Desktop >= 1024px) */}
        <aside aria-label="Analisis dan partisipasi pasal" className={styles.rightAside}>
          {isDesktop === true ? (
            <OfficialRightPanel
              visibleArticle={visibleArticle}
              settledArticle={settledArticle}
              lockedArticle={lockedArticle}
              isLocked={isLocked}
              onToggleLock={handleToggleLock}
              rightTab={rightTab}
              onChangeTab={setRightTab}
              displayRisks={displayRisks}
              displayConnections={displayConnections}
              regulationPath={regulationPath}
              isLoggedIn={isLoggedIn}
              initialDraftId={initialDraftId}
              onJumpToArticleNumber={jumpToArticleNumber}
              onJumpToAnchor={(id) => void jumpToAnchor(id, true)}
              impactCache={impactCache}
              onStoreImpactCache={handleStoreImpactCache}
            />
          ) : null}
        </aside>
      </div>

      {/* Mobile (< 1024px) Sticky Bottom Pill Bar */}
      <div className={styles.mobileBottomBar} role="region" aria-label="Navigasi cepat pembaca">
        <button
          type="button"
          onClick={() => {
            setMobileAnalysisOpen(false);
            setMobileTocOpen(true);
          }}
          className={`${styles.mobilePillBtn} ${styles.mobilePillBtnSecondary}`}
        >
          <List className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Daftar Isi</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setMobileTocOpen(false);
            setMobileAnalysisOpen(true);
          }}
          className={`${styles.mobilePillBtn} ${styles.mobilePillBtnPrimary}`}
        >
          <MessageSquare className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className={styles.mobilePillText}>
            Dampak & Diskusi{displayArticle ? ` · Pasal ${displayArticle.number}` : ""}
          </span>
        </button>
      </div>
      </div>

      {/* Mobile Daftar Isi Drawer */}
      {mobileTocOpen ? (
        <div
          className={styles.sheetBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) setMobileTocOpen(false);
          }}
        >
          <div
            ref={tocDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Daftar Isi peraturan"
            className={styles.tocDrawer}
          >
            <div className={styles.sheetHeader}>
              <div className={styles.tocHeader}>
                <List className="h-4 w-4 shrink-0 text-[var(--cnl-mute)]" aria-hidden="true" />
                <h2 className={styles.tocTitle}>Daftar Isi</h2>
              </div>
              <button
                ref={tocCloseBtnRef}
                type="button"
                aria-label="Tutup Daftar Isi"
                onClick={() => setMobileTocOpen(false)}
                className={styles.sheetCloseBtn}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <OfficialToc
              outline={outline}
              activeOutlineId={activeOutlineId}
              risksByNodeId={risksByNodeId}
              outlineFilter={outlineFilter}
              onChangeFilter={setOutlineFilter}
              query={outlineQuery}
              onChangeQuery={setOutlineQuery}
              onSelectAnchor={(id) => void jumpToAnchor(id, true)}
              anyRisks={anyRisks}
              inputId="toc-search-mobile"
              autoScroll={false}
              showHeader={false}
            />
          </div>
        </div>
      ) : null}

      {/* Mobile Dampak & Diskusi Bottom Sheet */}
      {isDesktop === false && mobileAnalysisOpen ? (
        <div
          className={styles.sheetBackdrop}
          onClick={(event) => {
            if (event.target === event.currentTarget) setMobileAnalysisOpen(false);
          }}
        >
          <div
            ref={analysisDialogRef}
            role="dialog"
            aria-modal="true"
            aria-label="Dampak, rujukan, dan diskusi pasal"
            className={styles.analysisSheet}
          >
            <div className={styles.sheetHeader}>
              <h2 className={styles.tocTitle}>
                Dampak & Diskusi{displayArticle ? ` · Pasal ${displayArticle.number}` : ""}
              </h2>
              <button
                ref={analysisCloseBtnRef}
                type="button"
                aria-label="Tutup panel dampak dan diskusi"
                onClick={() => setMobileAnalysisOpen(false)}
                className={styles.sheetCloseBtn}
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <OfficialRightPanel
              visibleArticle={visibleArticle}
              settledArticle={settledArticle}
              lockedArticle={lockedArticle}
              isLocked={isLocked}
              onToggleLock={handleToggleLock}
              rightTab={rightTab}
              onChangeTab={setRightTab}
              displayRisks={displayRisks}
              displayConnections={displayConnections}
              regulationPath={regulationPath}
              isLoggedIn={isLoggedIn}
              initialDraftId={initialDraftId}
              onJumpToArticleNumber={(num) => {
                setMobileAnalysisOpen(false);
                jumpToArticleNumber(num);
              }}
              onJumpToAnchor={(id) => {
                setMobileAnalysisOpen(false);
                void jumpToAnchor(id, true);
              }}
              impactCache={impactCache}
              onStoreImpactCache={handleStoreImpactCache}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
