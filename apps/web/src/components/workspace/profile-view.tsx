"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bookmark,
  FileDiff,
  History,
  LogOut,
  MessageSquare,
  Moon,
  Settings,
  Sun,
} from "lucide-react";
import { useEffect, useState } from "react";
import { signOut } from "@/lib/auth-client";
import { ActivityView } from "./activity-view";
import { CollectionView } from "./collection-view";
import type { ProfilePageData, ProfileTab } from "./types";

function userInitial(name: string) {
  const trimmed = name.trim();
  return trimmed ? trimmed[0].toUpperCase() : "J";
}

export function ProfileView({ data }: { data: ProfilePageData }) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<ProfileTab>(data.initialTab);
  const [signingOut, setSigningOut] = useState(false);
  const [theme, setTheme] = useState<"light" | "dark">("light");

  const { user, collection, activity } = data;
  const showEmail = Boolean(user.email && user.email.toLowerCase() !== user.name.toLowerCase());

  useEffect(() => {
    setActiveTab(data.initialTab);
  }, [data.initialTab]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("juriscope:theme");
      if (saved === "dark" || saved === "light") {
        setTheme(saved);
        return;
      }
    } catch {
      // Ignore storage errors
    }
    setTheme(document.documentElement.classList.contains("dark") ? "dark" : "light");
  }, []);

  function applyTheme(next: "light" | "dark") {
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    try {
      window.localStorage.setItem("juriscope:theme", next);
    } catch {
      // Ignore storage errors
    }
    window.dispatchEvent(new CustomEvent("juriscope:theme-change", { detail: next }));
  }

  function handleTabChange(nextTab: ProfileTab) {
    setActiveTab(nextTab);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      url.searchParams.set("tab", nextTab);
      if (nextTab !== "koleksi") {
        url.searchParams.delete("q");
        url.searchParams.delete("jenis");
      }
      window.history.replaceState(null, "", url.pathname + url.search);
    }
  }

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
    <div className="mx-auto w-full max-w-[960px] px-4 py-8 sm:px-6 lg:py-12">
      {/* Profile header */}
      <header className="flex flex-col gap-6 pb-8 sm:flex-row sm:items-center sm:gap-10">
        <div
          aria-hidden="true"
          className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[var(--ws-hero-bg)] text-[32px] font-semibold tracking-[-0.02em] text-white sm:h-24 sm:w-24 sm:text-[38px]"
        >
          {userInitial(user.name)}
        </div>

        <div className="min-w-0 flex-1 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="ws-serif truncate text-[28px] leading-[1.15] tracking-[-0.025em] text-[var(--ws-ink)] sm:text-[34px]">
                  {user.name}
                </h1>
                <span className="inline-flex items-center rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface-muted)] px-2.5 py-0.5 text-[11.5px] font-semibold text-[var(--ws-ink-muted)]">
                  {user.accountLabel}
                </span>
              </div>
              {showEmail ? (
                <p className="mt-1 truncate text-[13.5px] text-[var(--ws-ink-muted)]">
                  {user.email}
                </p>
              ) : null}
            </div>

            <button
              type="button"
              onClick={() => void handleSignOut()}
              disabled={signingOut}
              className="ws-interactive inline-flex min-h-[38px] items-center gap-2 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[13px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)] disabled:opacity-50"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{signingOut ? "Keluar..." : "Keluar"}</span>
            </button>
          </div>

          {/* Stats row */}
          <div className="flex flex-wrap items-center gap-6 pt-1 text-[14px] text-[var(--ws-ink-muted)]">
            <button
              type="button"
              onClick={() => handleTabChange("koleksi")}
              className="ws-interactive inline-flex items-baseline gap-1.5 rounded-full hover:text-[var(--ws-ink)]"
            >
              <span className="ws-tabular text-[16px] font-bold text-[var(--ws-ink)]">
                {collection.totalCount}
              </span>
              <span>Koleksi</span>
            </button>
            <button
              type="button"
              onClick={() => handleTabChange("aktivitas")}
              className="ws-interactive inline-flex items-baseline gap-1.5 rounded-full hover:text-[var(--ws-ink)]"
            >
              <span className="ws-tabular text-[16px] font-bold text-[var(--ws-ink)]">
                {activity.totalCount}
              </span>
              <span>Aktivitas</span>
            </button>
          </div>

          {/* Quick shortcuts to main flow tools */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Link
              href="/asisten?alat=bandingkan"
              className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[var(--ws-ink)] px-4 text-[12.5px] font-semibold text-[var(--ws-surface)] hover:opacity-90"
            >
              <FileDiff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Bandingkan versi</span>
            </Link>
            <Link
              href="/asisten"
              className="ws-interactive inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-surface)] px-4 text-[12.5px] font-semibold text-[var(--ws-ink)] hover:border-[var(--ws-ink)]"
            >
              <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tanya Juris</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Horizontal tab bar */}
      <div
        role="tablist"
        aria-label="Bagian profil"
        className="flex items-center justify-center gap-10 border-t border-[var(--ws-border)] sm:gap-14"
      >
        <button
          type="button"
          role="tab"
          id="tab-koleksi"
          aria-selected={activeTab === "koleksi"}
          aria-controls="panel-koleksi"
          onClick={() => handleTabChange("koleksi")}
          className={`ws-interactive -mt-px inline-flex min-h-[48px] items-center gap-2 border-t-2 px-2 text-[12.5px] font-semibold uppercase tracking-[0.08em] ${
            activeTab === "koleksi"
              ? "border-[var(--ws-ink)] text-[var(--ws-ink)]"
              : "border-transparent text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
          }`}
        >
          <Bookmark className="h-4 w-4" aria-hidden="true" />
          <span>Koleksi</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-aktivitas"
          aria-selected={activeTab === "aktivitas"}
          aria-controls="panel-aktivitas"
          onClick={() => handleTabChange("aktivitas")}
          className={`ws-interactive -mt-px inline-flex min-h-[48px] items-center gap-2 border-t-2 px-2 text-[12.5px] font-semibold uppercase tracking-[0.08em] ${
            activeTab === "aktivitas"
              ? "border-[var(--ws-ink)] text-[var(--ws-ink)]"
              : "border-transparent text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
          }`}
        >
          <History className="h-4 w-4" aria-hidden="true" />
          <span>Aktivitas</span>
        </button>

        <button
          type="button"
          role="tab"
          id="tab-pengaturan"
          aria-selected={activeTab === "pengaturan"}
          aria-controls="panel-pengaturan"
          onClick={() => handleTabChange("pengaturan")}
          className={`ws-interactive -mt-px inline-flex min-h-[48px] items-center gap-2 border-t-2 px-2 text-[12.5px] font-semibold uppercase tracking-[0.08em] ${
            activeTab === "pengaturan"
              ? "border-[var(--ws-ink)] text-[var(--ws-ink)]"
              : "border-transparent text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
          }`}
        >
          <Settings className="h-4 w-4" aria-hidden="true" />
          <span>Pengaturan</span>
        </button>
      </div>

      {/* Tab content */}
      <div className="pt-6">
        {activeTab === "koleksi" ? (
          <section id="panel-koleksi" role="tabpanel" aria-labelledby="tab-koleksi">
            <CollectionView
              data={{
                initialQuery: collection.initialQuery,
                initialKind: collection.initialKind,
                items: collection.items,
              }}
              embedded
              basePath="/profil"
            />
          </section>
        ) : activeTab === "aktivitas" ? (
          <section id="panel-aktivitas" role="tabpanel" aria-labelledby="tab-aktivitas">
            <ActivityView
              data={{
                initialKind: activity.initialKind,
                items: activity.items,
              }}
              embedded
            />
          </section>
        ) : (
          <section id="panel-pengaturan" role="tabpanel" aria-labelledby="tab-pengaturan" className="space-y-4">
            <div className="rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5">
              <h2 className="text-[15px] font-bold text-[var(--ws-ink)]">Informasi akun</h2>
              <dl className="mt-3 grid grid-cols-1 gap-3 text-[13.5px] sm:grid-cols-2">
                <div>
                  <dt className="text-[12px] font-medium text-[var(--ws-ink-muted)]">Nama</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--ws-ink)]">{user.name}</dd>
                </div>
                {user.email ? (
                  <div>
                    <dt className="text-[12px] font-medium text-[var(--ws-ink-muted)]">Email</dt>
                    <dd className="mt-0.5 font-semibold text-[var(--ws-ink)]">{user.email}</dd>
                  </div>
                ) : null}
                <div>
                  <dt className="text-[12px] font-medium text-[var(--ws-ink-muted)]">Status akun</dt>
                  <dd className="mt-0.5 font-semibold text-[var(--ws-ink)]">{user.accountLabel}</dd>
                </div>
              </dl>
            </div>

            <div className="flex flex-col justify-between gap-4 rounded-[14px] border border-[var(--ws-border)] bg-[var(--ws-surface)] p-5 sm:flex-row sm:items-center">
              <div>
                <h2 className="text-[15px] font-bold text-[var(--ws-ink)]">Tampilan</h2>
                <p className="mt-0.5 text-[13.5px] text-[var(--ws-ink-muted)]">
                  Pilih tema terang atau gelap untuk kenyamanan membaca regulasi.
                </p>
              </div>
              <div role="group" aria-label="Pilihan tema" className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--ws-border)] bg-[var(--ws-bg)] p-1">
                <button
                  type="button"
                  onClick={() => applyTheme("light")}
                  aria-pressed={theme === "light"}
                  className={`ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold ${
                    theme === "light"
                      ? "bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                      : "text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
                  }`}
                >
                  <Sun className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Terang</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyTheme("dark")}
                  aria-pressed={theme === "dark"}
                  className={`ws-interactive inline-flex min-h-[34px] items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-semibold ${
                    theme === "dark"
                      ? "bg-[var(--ws-ink)] text-[var(--ws-surface)]"
                      : "text-[var(--ws-ink-muted)] hover:text-[var(--ws-ink)]"
                  }`}
                >
                  <Moon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Gelap</span>
                </button>
              </div>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
