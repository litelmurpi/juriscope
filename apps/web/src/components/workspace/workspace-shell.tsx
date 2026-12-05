"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  FileDiff,
  Globe,
  History,
  Home,
  LogIn,
  LogOut,
  Menu,
  MessageSquare,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import JuriscopeMark from "@/components/juriscope-mark";
import { signOut } from "@/lib/auth-client";
import type { WorkspaceNavKey, WorkspaceUser } from "./types";

type NavItem = {
  key: WorkspaceNavKey | "explore";
  label: string;
  href: string;
  icon: typeof Home;
};

const PRIMARY_NAV: NavItem[] = [
  { key: "overview", label: "Ringkasan", href: "/ruang-kerja", icon: Home },
  { key: "collection", label: "Koleksi saya", href: "/koleksi", icon: Bookmark },
  { key: "compare", label: "Bandingkan versi", href: "/bandingkan", icon: FileDiff },
  { key: "assistant", label: "Asisten hukum", href: "/asisten", icon: MessageSquare },
  { key: "activity", label: "Aktivitas saya", href: "/aktivitas", icon: History },
];

const EXPLORE_NAV: NavItem = {
  key: "explore",
  label: "Jelajahi regulasi",
  href: "/cari",
  icon: Globe,
};

function userInitial(name: string) {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : "J";
}

export function WorkspaceShell({
  activeNav,
  headerLabel,
  user,
  loginCallbackURL = "/ruang-kerja",
  fillViewport = false,
  children,
}: {
  activeNav: WorkspaceNavKey;
  headerLabel: string;
  user: WorkspaceUser | null;
  loginCallbackURL?: string;
  fillViewport?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [mobileViewportHeight, setMobileViewportHeight] = useState<number | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const wasOpenRef = useRef(false);

  useEffect(() => {
    if (!fillViewport || typeof window === "undefined") {
      setMobileViewportHeight(null);
      return;
    }

    const updateHeight = () => {
      if (window.innerWidth >= 1024) {
        setMobileViewportHeight(null);
        return;
      }
      const nextHeight = window.visualViewport?.height ?? window.innerHeight;
      setMobileViewportHeight(Math.round(nextHeight));
    };

    updateHeight();
    const vv = window.visualViewport;
    window.addEventListener("resize", updateHeight);
    vv?.addEventListener("resize", updateHeight);
    vv?.addEventListener("scroll", updateHeight);
    return () => {
      window.removeEventListener("resize", updateHeight);
      vv?.removeEventListener("resize", updateHeight);
      vv?.removeEventListener("scroll", updateHeight);
    };
  }, [fillViewport]);

  useEffect(() => {
    if (menuOpen) {
      wasOpenRef.current = true;
      closeButtonRef.current?.focus();
      const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === "Escape") {
          setMenuOpen(false);
        }
      };
      window.addEventListener("keydown", onKeyDown);
      return () => window.removeEventListener("keydown", onKeyDown);
    }
    if (wasOpenRef.current) {
      wasOpenRef.current = false;
      menuTriggerRef.current?.focus();
    }
  }, [menuOpen]);

  async function handleSignOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      await signOut();
      router.push("/");
      router.refresh();
    } catch {
      setSigningOut(false);
    }
  }

  return (
    <div
      className={
        fillViewport
          ? "ws-root flex h-dvh flex-col overflow-hidden lg:grid lg:h-auto lg:min-h-dvh lg:grid-cols-[225px_minmax(0,1fr)] lg:overflow-visible"
          : "ws-root min-h-dvh lg:grid lg:grid-cols-[225px_minmax(0,1fr)]"
      }
      style={
        fillViewport && mobileViewportHeight
          ? { height: `${mobileViewportHeight}px` }
          : undefined
      }
    >
      {/* Desktop sidebar (>= 1024px) matching Frame 00 */}
      <aside
        aria-label="Navigasi ruang kerja"
        className="hidden border-r border-[var(--ws-border)] bg-[var(--ws-sidebar)] lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:justify-between lg:px-[14px] lg:py-6"
      >
        <div>
          <Link
            href="/ruang-kerja"
            className="inline-flex items-center gap-[10px] rounded-[8px] px-2.5 py-1.5 text-[var(--ws-ink)]"
          >
            <JuriscopeMark size={24} />
            <span className="ws-serif text-[25px] leading-[1.2] tracking-[-0.03em]">
              Juriscope
            </span>
          </Link>

          <nav aria-label="Menu utama" className="mt-6 flex flex-col gap-1">
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = activeNav === item.key;
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={`ws-interactive flex min-h-[42px] items-center gap-3 rounded-[8px] px-3.5 text-[14px] leading-[1.3] ${
                    isActive
                      ? "border border-[var(--ws-border)] bg-[var(--ws-surface)] font-semibold text-[var(--ws-ink)]"
                      : "border border-transparent font-medium text-[var(--ws-ink-muted)] hover:bg-black/[0.04] hover:text-[var(--ws-ink)]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-[var(--ws-ink)]" : "text-[var(--ws-ink-muted)]"
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}

            <div
              role="separator"
              className="my-3 h-px w-full bg-[var(--ws-border-subtle)]"
            />

            <Link
              href={EXPLORE_NAV.href}
              className="ws-interactive flex min-h-[42px] items-center gap-3 rounded-[8px] border border-transparent px-3.5 text-[14px] font-medium leading-[1.3] text-[var(--ws-ink-muted)] hover:bg-black/[0.04] hover:text-[var(--ws-ink)]"
            >
              <EXPLORE_NAV.icon
                className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]"
                aria-hidden="true"
              />
              <span className="truncate">{EXPLORE_NAV.label}</span>
            </Link>
          </nav>
        </div>

        <div className="border-t border-[var(--ws-border-subtle)] pt-4">
          {user ? (
            <div className="flex items-center gap-2.5 px-2">
              <span
                aria-hidden="true"
                className="flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full bg-[var(--ws-hero-bg)] text-[14px] font-bold text-white"
              >
                {userInitial(user.name)}
              </span>
              <div className="min-w-0 flex-1">
                <p
                  className={`text-[14px] font-semibold leading-[1.25] text-[var(--ws-ink)] ${user.isDemo ? "wrap-anywhere" : "truncate"}`}
                  title={user.name}
                >
                  {user.name}
                </p>
                <p
                  className="truncate text-[12px] leading-[1.3] text-[var(--ws-ink-muted)]"
                  title={user.accountLabel}
                >
                  {user.accountLabel}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void handleSignOut()}
                disabled={signingOut}
                aria-label="Keluar dari akun"
                title="Keluar"
                className="ws-interactive flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] text-[var(--ws-ink-muted)] hover:bg-black/[0.06] hover:text-[var(--ws-ink)] disabled:opacity-50"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <Link
              href={`/masuk?callbackURL=${encodeURIComponent(loginCallbackURL)}`}
              className="ws-interactive flex min-h-[42px] items-center gap-3 rounded-[8px] border border-[var(--ws-border)] bg-[var(--ws-surface)] px-3.5 text-[14px] font-semibold text-[var(--ws-ink)] hover:bg-black/[0.04]"
            >
              <LogIn className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>Masuk</span>
            </Link>
          )}
        </div>
      </aside>

      {/* Main area */}
      <div
        className={
          fillViewport
            ? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden lg:h-dvh"
            : "flex min-w-0 flex-col"
        }
      >
        {/* Desktop top bar */}
        <header className="hidden h-[65px] shrink-0 items-center justify-between border-b border-[var(--ws-border)] px-6 lg:flex xl:px-11">
          <p className="text-[14px] font-semibold text-[var(--ws-ink)]">
            {headerLabel}
          </p>
          <Link
            href="/"
            className="text-[13px] font-medium text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
          >
            Beranda publik
          </Link>
        </header>

        {/* Mobile header (< 1024px) matching Frame 00 HP & Frame 22 */}
        <header className="sticky top-0 z-30 flex h-[64px] shrink-0 items-center justify-between border-b border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 lg:hidden">
          <Link
            href="/ruang-kerja"
            className="inline-flex items-center gap-2 rounded-[8px] py-1 pr-2 text-[var(--ws-ink)]"
          >
            <JuriscopeMark size={24} />
            <span className="ws-serif text-[24px] leading-[1.2] tracking-[-0.03em]">
              Juriscope
            </span>
          </Link>
          <button
            ref={menuTriggerRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Buka menu ruang kerja"
            aria-expanded={menuOpen}
            aria-controls="mobile-workspace-menu"
            className="ws-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
          >
            <Menu className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Mobile menu drawer matching Frame 22 · Menu ruang kerja • HP */}
        {menuOpen ? (
          <div
            id="mobile-workspace-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu ruang kerja"
            className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-[var(--ws-bg)] lg:hidden"
          >
            <div className="flex h-[64px] shrink-0 items-center justify-between border-b border-[var(--ws-border)] bg-[var(--ws-surface)] px-4">
              <span className="inline-flex items-center gap-2 text-[var(--ws-ink)]">
                <JuriscopeMark size={24} />
                <span className="ws-serif text-[24px] leading-[1.2] tracking-[-0.03em]">
                  Juriscope
                </span>
              </span>
              <button
                ref={closeButtonRef}
                type="button"
                onClick={() => setMenuOpen(false)}
                aria-label="Tutup menu ruang kerja"
                className="ws-interactive flex h-[44px] w-[44px] items-center justify-center rounded-full bg-[var(--ws-surface-muted)] text-[var(--ws-ink)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-1 flex-col justify-between px-4 py-6">
              <div>
                <h2 className="ws-serif text-[32px] leading-[1.2] tracking-[-0.02em] text-[var(--ws-ink)]">
                  Menu ruang kerja
                </h2>
                <nav aria-label="Daftar menu ruang kerja" className="mt-5 flex flex-col gap-3">
                  {[
                    PRIMARY_NAV[0],
                    EXPLORE_NAV,
                    ...PRIMARY_NAV.slice(1),
                  ].map((item) => {
                    const Icon = item.icon;
                    const isActive = item.key === activeNav;
                    return (
                      <Link
                        key={item.key}
                        href={item.href}
                        onClick={() => setMenuOpen(false)}
                        aria-current={isActive ? "page" : undefined}
                        className={`ws-interactive flex min-h-[46px] items-center gap-3 rounded-[8px] border px-3.5 text-[14px] ${
                          isActive
                            ? "border-[var(--ws-ink)] bg-[var(--ws-surface)] font-semibold text-[var(--ws-ink)]"
                            : "border-[var(--ws-border)] bg-[var(--ws-surface)] font-medium text-[var(--ws-ink)]"
                        }`}
                      >
                        <Icon
                          className="h-4 w-4 shrink-0 text-[var(--ws-ink-muted)]"
                          aria-hidden="true"
                        />
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </nav>
              </div>

              <div className="mt-8 border-t border-[var(--ws-border)] pt-4">
                {user ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className="flex h-[36px] w-[36px] shrink-0 items-center justify-center rounded-full bg-[var(--ws-hero-bg)] text-[14px] font-bold text-white"
                      >
                        {userInitial(user.name)}
                      </span>
                      <div className="min-w-0">
                        <p
                          className={`text-[14px] font-semibold text-[var(--ws-ink)] ${user.isDemo ? "wrap-anywhere" : "truncate"}`}
                          title={user.name}
                        >
                          {user.name}
                        </p>
                        <p className="truncate text-[12px] text-[var(--ws-ink-muted)]">
                          {user.accountLabel}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleSignOut()}
                      disabled={signingOut}
                      className="ws-interactive inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13px] font-semibold text-[var(--ws-ink)]"
                    >
                      <LogOut className="h-4 w-4" aria-hidden="true" />
                      <span>{signingOut ? "Keluar..." : "Keluar"}</span>
                    </button>
                  </div>
                ) : (
                  <Link
                    href={`/masuk?callbackURL=${encodeURIComponent(loginCallbackURL)}`}
                    onClick={() => setMenuOpen(false)}
                    className="ws-interactive flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-[var(--ws-ink)] px-5 text-[14px] font-semibold text-white"
                  >
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>Masuk</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <main
          className={
            fillViewport
              ? "mx-auto flex min-h-0 w-full max-w-[1215px] flex-1 flex-col overflow-hidden px-3 pb-3 pt-3 lg:px-11 lg:pb-6 lg:pt-6"
              : "mx-auto w-full max-w-[1215px] flex-1 px-4 pb-12 pt-6 lg:px-11 lg:pt-10"
          }
        >
          {children}
        </main>
      </div>
    </div>
  );
}
