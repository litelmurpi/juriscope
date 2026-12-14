"use client"

import * as React from "react"
import { Activity, History, LogOut, MessageSquare, Search, Settings } from "lucide-react"
import JuriscopeMark from "./juriscope-mark"
import { ShutterWordmark } from "@/components/ui/shutter-glyph-footer"
import { buildReadHref, findLocalResults, findRegulations, normalizeRegulationQuery, type RegulationSearch } from "@/lib/regulation-search"
import { POPULAR_TOPICS } from "@/lib/regulation-catalog"
import { signOut, useSession } from "@/lib/auth-client"
import { gsap } from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"

if (typeof window !== "undefined") gsap.registerPlugin(ScrollTrigger)

export type CnlLink = { label: string; href?: string }

export type CnlScenario = {
  /** The chip under the window, e.g. "Outage". */
  label: string
  /** The dark bubble: what just happened to the business. */
  alert: string
  /** The white bubble: the agent's answer. */
  reply: string
  replyLink?: CnlLink | null
  /** The voice pill: a caller's line, heard live. */
  voice: string
}

export type CnlLogoStyle = "script" | "badge" | "heavy" | "round" | "mono" | "serif"

export type CnlLogo = { name: string; style?: CnlLogoStyle; color?: string; src?: string; href?: string }

type CnlCanvas = {
  heading: string
  title: string
  steps: { title: string; text: string; label: string; preview: string; href: string }[]
}

export type CnlQuote = { quote: string; name: string; role: string; company: string; avatar?: string; href?: string }

export type CnlImages = { hero?: string; canvas?: string; cta?: string }

export interface JuriscopeLandingProps {
  brand?: string
  /** Overrides the Juriscope mark. */
  logo?: React.ReactNode
  nav?: CnlLink[]
  login?: CnlLink | null
  /** The nav's pill. Without an href it opens the talk-to-us dialog. */
  action?: CnlLink
  /** The pill above the headline. */
  announcement?: CnlLink | null
  /** "\n" breaks the line. Pass it in braces so the newline is real. */
  title?: string
  subtitle?: string
  /** The hero button. Without an href it opens the dialog. */
  scenarios?: CnlScenario[]
  /** Starting value of the live call counter in the hero; null hides it. */
  liveCalls?: number | null
  logosLabel?: string
  logos?: CnlLogo[] | null
  canvas?: CnlCanvas | null
  quotes?: { kicker?: string; items: CnlQuote[] } | null
  cta?: { kicker?: string; title: string; text?: string; action?: string; assurances?: string[] } | null
  footer?: { tagline?: string; columns?: { title: string; links: CnlLink[] }[]; note?: string } | null
  images?: CnlImages
  /** "auto" follows a `.dark` class on an ancestor. */
  scheme?: "auto" | "light" | "dark"
  /** Sets the hero window's scale. A definite length; defaults to 100svh. */
  height?: string
  className?: string
  style?: React.CSSProperties
}

const DEFAULT_IMAGES = {
  hero: "/media/ikn-kompas.webp",
  canvas: "/media/perpustakaan-jakarta.webp",
  cta: "/media/mahkamah-konstitusi.webp",
}

const MONOCHROME = {
  bg: "#fafafa",
  night: "#111111",
  accent: "#181818",
  agent: "#555555",
}

const DEFAULT_NAV = [
  { label: "Beranda", href: "/" },
  { label: "Jelajah", href: "/jelajah" },
  { label: "Cara Kerja", href: "#product" },
  { label: "Tentang", href: "/about" },
]

const regulationQuery = (query: string) => {
  const matches = findRegulations(query)
  if (matches.length === 1 && /\bpasal\s+\d+\b/i.test(query)) return "/pasal/" + matches[0].key
  return "/?q=" + encodeURIComponent(query) + "#talk"
}

const DEFAULT_SCENARIOS = [
  { label: "Perizinan UMKM", alert: "Pasal 4 Penataan UMKM", reply: "Kata wajib berubah menjadi dapat dalam aturan penyediaan tempat usaha.", replyLink: { label: "Buka Pasal 4", href: regulationQuery("UMKM Pasal 4") }, voice: "Penyediaan tempat usaha kini menjadi pilihan." },
  { label: "Hak pengguna digital", alert: "Pasal 6 Revisi UU ITE", reply: "Tenggat jawaban pengaduan dipersingkat dari 14 menjadi 7 hari kerja.", replyLink: { label: "Buka Pasal 6", href: regulationQuery("ITE Pasal 6") }, voice: "Mulai hitung sejak pengaduan diterima." },
  { label: "Ketenagakerjaan", alert: "Pasal 9 tentang perlindungan pekerja digital", reply: "Waktu mengajukan banding bertambah dari 7 menjadi 14 hari.", replyLink: { label: "Buka Pasal 9", href: regulationQuery("pekerja Pasal 9") }, voice: "Tenggat dihitung sejak pemberitahuan." },
]

const DEFAULT_LOGOS: CnlLogo[] = [
  { name: "Perizinan UMKM", style: "serif", href: regulationQuery("UMKM") },
  { name: "Hak pengguna digital", style: "heavy", href: regulationQuery("ITE") },
  { name: "Ketenagakerjaan", style: "serif", href: regulationQuery("pekerja") },
  { name: "Peraturan Daerah", style: "heavy", href: regulationQuery("Peraturan Daerah") },
  { name: "Undang-Undang", style: "serif", href: regulationQuery("Undang-Undang") },
  { name: "Peraturan Menteri", style: "heavy", href: regulationQuery("Peraturan Menteri") },
]

const DEFAULT_CANVAS: CnlCanvas = {
  heading: "Dari pencarian ke\nperubahan pasal.",
  title: "Jelajahi Juriscope",
  steps: [
    { title: "Temukan regulasi", text: "Cari dengan judul, topik, atau nomor pasal.", label: "Cari regulasi", preview: "UMKM Pasal 7", href: regulationQuery("UMKM Pasal 7") },
    { title: "Bandingkan versi", text: "Lihat frasa yang dihapus dan ditambahkan dalam dua versi pasal.", label: "Pasal 4 Penataan UMKM", preview: "wajib → dapat", href: regulationQuery("UMKM Pasal 4") },
    { title: "Pahami dampaknya", text: "Baca ringkasan perubahan dari sudut pandang warga, pelaku UMKM, pekerja, atau mahasiswa.", label: "Pasal 9 tentang perlindungan pekerja digital", preview: "Tenggat banding bertambah dari 7 menjadi 14 hari", href: regulationQuery("pekerja Pasal 9") },
    { title: "Baca perubahan", text: "Baca teks lama dan baru berdampingan.", label: "Perbandingan pasal", preview: "Pasal 4 Penataan UMKM", href: "#demo" },
  ],
}

const DEFAULT_QUOTES = {
  items: [
    { quote: "Kewajiban pemerintah daerah menyediakan tempat usaha berubah menjadi pilihan.", name: "Penataan UMKM", role: "Pasal 4", company: "Peraturan Daerah", href: regulationQuery("UMKM Pasal 4") },
    { quote: "Tenggat untuk menjawab pengaduan pengguna dipersingkat dari 14 menjadi 7 hari kerja.", name: "Revisi UU ITE", role: "Pasal 6", company: "Undang-Undang", href: regulationQuery("ITE Pasal 6") },
    { quote: "Pekerja mendapat waktu 14 hari untuk mengajukan banding, dari sebelumnya 7 hari.", name: "Pekerja digital", role: "Pasal 9", company: "Peraturan Menteri", href: regulationQuery("pekerja Pasal 9") },
  ],
}

const DEFAULT_CTA = { title: "Pasal mana yang\ningin kamu telusuri?", action: "Cari regulasi" }
const DEFAULT_FOOTER = {
  columns: [
    { title: "Jelajahi", links: [{ label: "Cari regulasi", href: "#talk" }, { label: "Topik", href: "#customers" }] },
    { title: "Alat", links: [{ label: "Bandingkan versi", href: "/bandingkan" }, { label: "Tanya Juris", href: "/asisten" }] },
    { title: "Panduan", links: [{ label: "Cara kerja", href: "#product" }, { label: "Lihat perbandingan", href: "#demo" }, { label: "Istilah & singkatan", href: "/istilah" }, { label: "Tentang Juriscope", href: "/about" }, { label: "Kredit foto", href: "/about#kredit-foto" }] },
  ],
}

function clamp(v: number, a: number, b: number) {
  return Math.min(b, Math.max(a, v))
}

function splitTitle(t: string) {
  return t.split("\n").map((s) => s.trim()).filter(Boolean)
}

function splitWords(t: string) {
  return t.split(/\s+/).filter(Boolean)
}

function initials(name: string) {
  const p = splitWords(name)
  if (!p.length) return "?"
  return ((p[0][0] || "") + (p.length > 1 ? p[p.length - 1][0] : "")).toUpperCase()
}

function stepAt(p: number, n: number) {
  return clamp(Math.floor(clamp(p, 0, 1) * n), 0, n - 1)
}

/** How far through step i that progress is (0–1). */
function stepLocal(p: number, n: number, i: number) {
  return clamp(p * n - i, 0, 1)
}

const CNL_CSS = `
.cnl-root{--cnl-bg:var(--cnl-day,#f7f7f7);--cnl-ink:#121212;--cnl-mute:#5e5e5e;--cnl-faint:#898989;--cnl-line:rgba(18,18,18,.1);--cnl-soft:#ebebeb;--cnl-card:#fff;--cnl-card-ink:#161616;--cnl-card-mute:#6a6a6a;--cnl-card-line:rgba(0,0,0,.08);--cnl-card-soft:#f1f1f1;--cnl-dark:#0b0b0b;--cnl-serif:var(--font-serif),Georgia,serif;--cnl-sans:var(--font-sans),system-ui,sans-serif;--cnl-mono:"JetBrains Mono","SF Mono",ui-monospace,Menlo,Consolas,monospace;--cnl-in:24px;--cnl-r:14px;--cnl-sp:1;--cnl-ease:cubic-bezier(.22,1,.36,1);position:relative;background:var(--cnl-bg);color:var(--cnl-ink);font-family:var(--cnl-sans);font-size:15px;line-height:1.5;overflow-x:clip;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;isolation:isolate}
.cnl-root[data-scheme=dark],:where(.dark) .cnl-root[data-scheme=auto]{--cnl-bg:var(--cnl-night-bg,#0d0d0d);--cnl-ink:#eeeeee;--cnl-mute:#a6a6a6;--cnl-faint:#7f7f7f;--cnl-line:rgba(255,255,255,.1);--cnl-soft:#1f1f1f;--cnl-card:#171717;--cnl-card-ink:#efefef;--cnl-card-mute:#a4a4a4;--cnl-card-line:rgba(255,255,255,.08);--cnl-card-soft:#222222;color-scheme:dark}
.cnl-root :where(*,*::before,*::after){box-sizing:border-box}
.cnl-root :where(h1:not(.ws-embedded *),h2:not(.ws-embedded *),h3:not(.ws-embedded *),p:not(.ws-embedded *),ol:not(.ws-embedded *),ul:not(.ws-embedded *),figure:not(.ws-embedded *),blockquote:not(.ws-embedded *)){margin:0;padding:0}
.cnl-root :where(ol:not(.ws-embedded *),ul:not(.ws-embedded *)){list-style:none}
.cnl-root :where(a:not(.ws-embedded *)){color:inherit;text-decoration:none}
.cnl-root :where(button:not(.ws-embedded *)){font:inherit;color:inherit;background:none;border:0;padding:0;margin:0;cursor:pointer;text-align:inherit}
.cnl-root :where(input:not(.ws-embedded *),select:not(.ws-embedded *),textarea:not(.ws-embedded *)){font:inherit;color:inherit}
.cnl-root :where(a:not(.ws-embedded *),button:not(.ws-embedded *),input:not(.ws-embedded *),textarea:not(.ws-embedded *),label:not(.ws-embedded *),[tabindex]:not(.ws-embedded *)):focus-visible{outline:2px solid var(--cnl-agent);outline-offset:3px;border-radius:8px}
.cnl-root [data-sec]{scroll-margin-top:68px}
.cnl-svg{display:block;max-width:none;flex:none}
.cnl-sr{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
.cnl-kicker{display:inline-flex;align-items:center;gap:10px;font:500 10.5px/1 var(--cnl-mono);letter-spacing:.1em;text-transform:uppercase;color:var(--cnl-ink)}
.cnl-kicker::before{content:"";width:7px;height:7px;border-radius:50%;background:var(--cnl-accent);box-shadow:0 0 0 4px color-mix(in oklab,var(--cnl-accent) 18%,transparent)}
.cnl-serif{font-family:var(--cnl-serif);font-weight:400;letter-spacing:-.022em}

.cnl-nav{position:sticky;top:0;z-index:40;height:68px;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:20px;padding:0 28px;transition:background-color .35s,box-shadow .35s,transform .5s var(--cnl-ease)}
.cnl-nav.is-scrolled{background:color-mix(in oklab,var(--cnl-bg) 84%,transparent);-webkit-backdrop-filter:blur(14px) saturate(1.3);backdrop-filter:blur(14px) saturate(1.3);box-shadow:0 1px 0 var(--cnl-line)}
.cnl-nav.is-hidden{transform:translateY(-102%)}
.cnl-brand{display:inline-flex;align-items:center;gap:9px;font-size:19px;font-weight:600;letter-spacing:-.03em;justify-self:start}
.cnl-links{position:relative;display:flex;align-items:center;gap:2px;justify-self:center}
.cnl-links::before{content:"";position:absolute;top:0;left:0;height:34px;width:var(--cnl-lw,0px);transform:translateX(var(--cnl-lx,0px));border-radius:999px;background:var(--cnl-soft);opacity:var(--cnl-lo,0);transition:transform .4s var(--cnl-ease),width .4s var(--cnl-ease),opacity .25s}
.cnl-link{position:relative;height:34px;display:inline-flex;align-items:center;padding:0 14px;font-size:13.5px;color:#545454;border-radius:999px;white-space:nowrap;transition:color .2s}
.cnl-root[data-scheme=dark] .cnl-link,:where(.dark) .cnl-root[data-scheme=auto] .cnl-link{color:#c4c4c4}
.cnl-link:hover{color:var(--cnl-ink)}
.cnl-nav-end{display:flex;align-items:center;gap:8px;justify-self:end}
.cnl-nav-end .cnl-pill,.cnl-sheet-end .cnl-pill{border-radius:var(--cnl-r)}
.cnl-nav-end .cnl-pill:not(.cnl-signin),.cnl-sheet-end .cnl-pill:not(.cnl-signin){box-shadow:none}
.cnl-theme-btn{width:34px;padding:0}
.cnl-theme-btn.is-lg{width:44px;padding:0}
.cnl-theme-btn svg{width:16px;height:16px}
.cnl-burger{display:none;width:38px;height:38px;border-radius:999px;align-items:center;justify-content:center;background:var(--cnl-soft)}
.cnl-sheet{position:fixed;inset:0;z-index:60;overflow-y:auto;background:var(--cnl-bg);display:flex;flex-direction:column;padding:16px 20px 28px;animation:cnl-fade .35s var(--cnl-ease)}
.cnl-sheet-top{display:flex;align-items:center;justify-content:space-between;height:44px}
.cnl-sheet-links{display:flex;flex-direction:column;gap:4px;margin-top:40px}
.cnl-sheet-links a,.cnl-sheet-links button{font-family:var(--cnl-serif);font-size:44px;line-height:1.15;letter-spacing:-.02em;animation:cnl-rise .6s var(--cnl-ease) both}
.cnl-sheet-end{margin-top:auto;display:flex;flex-wrap:wrap;gap:12px;align-items:center}

.cnl-pill{--cnl-mx:0px;--cnl-my:0px;position:relative;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:34px;padding:0 16px;border-radius:var(--cnl-r);background:var(--cnl-ink);color:var(--cnl-bg);font-size:13.5px;font-weight:500;white-space:nowrap;overflow:hidden;transition:background-color .25s,box-shadow .3s;box-shadow:0 1px 0 rgba(255,255,255,.12) inset,0 6px 18px -8px rgba(0,0,0,.45)}
.cnl-pill.is-lg{height:44px;padding:0 22px;font-size:14.5px}
.cnl-pill.is-light{background:#fff;color:#111}
.cnl-pill:disabled{opacity:.45;cursor:not-allowed}
.cnl-pill.cnl-signin{background:var(--cnl-bg);color:var(--cnl-ink);box-shadow:inset 0 0 0 1px var(--cnl-faint)}
a.cnl-pill.cnl-signin:hover{background:var(--cnl-soft);box-shadow:inset 0 0 0 1px var(--cnl-ink)}
.cnl-pill.cnl-signin.is-account{max-width:190px;padding:0 14px 0 7px;gap:8px}
.cnl-pill.cnl-signin.is-lg.is-account{max-width:min(260px,100%);padding:0 18px 0 9px;gap:9px}
.cnl-signin-label{display:block;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cnl-signin-avatar{display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:999px;background:var(--cnl-ink);color:var(--cnl-bg);font-size:11px;font-weight:700;line-height:1;flex:none}
.cnl-pill.is-lg .cnl-signin-avatar{width:26px;height:26px;font-size:12px}
.cnl-profile-wrap{position:relative;display:inline-flex;align-items:center}
.cnl-avatar-btn{display:inline-flex;align-items:center;justify-content:center;width:36px;height:36px;border-radius:999px;background:var(--cnl-ink);color:var(--cnl-bg);font-size:13px;font-weight:700;line-height:1;overflow:hidden;border:1.5px solid transparent;transition:transform .2s var(--cnl-ease),box-shadow .2s,border-color .2s}
.cnl-avatar-btn.is-lg{width:44px;height:44px;font-size:15px}
.cnl-avatar-btn:hover,.cnl-avatar-btn[aria-expanded=true]{box-shadow:0 0 0 3px var(--cnl-soft)}
.cnl-avatar-btn img{width:100%;height:100%;object-fit:cover;display:block}
.cnl-profile-menu{position:absolute;top:calc(100% + 10px);right:0;z-index:70;width:220px;border-radius:14px;border:1px solid var(--cnl-line);background:var(--cnl-card);color:var(--cnl-card-ink);padding:6px;box-shadow:0 14px 36px -8px rgba(0,0,0,.18),0 2px 6px rgba(0,0,0,.06);animation:cnl-fade .18s var(--cnl-ease)}
.cnl-profile-menu.is-up{top:auto;bottom:calc(100% + 10px);left:0;right:auto}
.cnl-profile-head{display:block;padding:8px 10px;border-radius:10px;transition:background-color .15s}
.cnl-profile-head:hover{background:var(--cnl-card-soft)}
.cnl-profile-name{font-size:13.5px;font-weight:600;line-height:1.25;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cnl-profile-email{margin-top:2px;font-size:11.5px;color:var(--cnl-card-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cnl-profile-sep{height:1px;background:var(--cnl-card-line);margin:5px 4px}
.cnl-profile-item{display:flex;align-items:center;gap:10px;width:100%;min-height:36px;padding:0 10px;border-radius:9px;font-size:13.5px;font-weight:500;color:var(--cnl-card-ink);transition:background-color .15s}
.cnl-profile-item:hover{background:var(--cnl-card-soft)}
.cnl-profile-item:disabled{opacity:.5;cursor:not-allowed}
.cnl-profile-item svg{flex:none;color:var(--cnl-card-mute)}
.cnl-pill.cnl-signin:disabled{opacity:.65}
.cnl-roll{position:relative;display:inline-block;overflow:hidden;height:1.3em;line-height:1.3em}
.cnl-roll>span{display:block;transition:transform .5s var(--cnl-ease)}
.cnl-roll::after{content:attr(data-t);position:absolute;left:0;top:100%;transition:transform .5s var(--cnl-ease)}
.cnl-pill:hover .cnl-roll>span,.cnl-pill:hover .cnl-roll::after{transform:translateY(-100%)}

.cnl-hero{padding:40px 0 0}
.cnl-hero-copy{display:flex;flex-direction:column;align-items:center;text-align:center;padding:0 20px}
.cnl-badge{display:inline-flex;align-items:center;gap:10px;height:28px;padding:0 9px 0 12px;border-radius:999px;background:var(--cnl-soft);font:500 10.5px/1 var(--cnl-mono);letter-spacing:.06em;text-transform:uppercase;color:var(--cnl-ink);margin-bottom:22px;transition:background-color .25s}
.cnl-badge:hover{background:color-mix(in oklab,var(--cnl-soft) 70%,var(--cnl-ink) 8%)}
.cnl-badge .cnl-svg{transition:transform .35s var(--cnl-ease);opacity:.6}
.cnl-badge:hover .cnl-svg{transform:translateX(3px)}
.cnl-badge-dot{position:relative;width:7px;height:7px;border-radius:50%;background:var(--cnl-ink)}
.cnl-badge-dot::after{content:"";position:absolute;inset:-4px;border-radius:50%;border:1px solid var(--cnl-ink);opacity:0;animation:cnl-ping 2.6s var(--cnl-ease) infinite}
.cnl-title{font-family:var(--cnl-serif);font-weight:400;font-size:clamp(46px,7.4vw,78px);line-height:1.02;letter-spacing:-.03em;color:var(--cnl-ink)}
.cnl-line{display:block;overflow:hidden;padding:0 .06em .1em;margin-bottom:-.1em}
.cnl-line-in{display:inline-block;transform-origin:0 100%}
.cnl-sub{margin-top:26px;max-width:40ch;font-size:15.5px;line-height:1.8;color:var(--cnl-mute)}
.cnl-hero-stage{margin-top:72px;position:relative}
.cnl-vista.cnl-hero-vista{border-radius:0;clip-path:inset(0 var(--cnl-in) round var(--cnl-r))}

.cnl-vista{position:relative;overflow:hidden;border-radius:14px;background:#3d3d3d;isolation:isolate;contain:paint}
.cnl-vista-media{position:absolute;left:0;right:0;top:-8%;bottom:-8%;will-change:transform}
.cnl-vista-drift{position:absolute;inset:0;will-change:transform}
.cnl-img{position:absolute;inset:0;width:100%;height:100%;display:block;max-width:none}
.cnl-img{object-fit:cover;opacity:0;transition:opacity 1.1s ease}
.cnl-img[data-ok=true]{opacity:1}
.cnl-hero-vista .cnl-vista-media{top:-10px;transform-origin:center top}
.cnl-hero-vista .cnl-img{object-position:center top}
.cnl-vista-shade{position:absolute;inset:0;pointer-events:none;background:linear-gradient(180deg,rgba(12,12,12,.04) 30%,rgba(12,12,12,.3))}
:where(.dark) .cnl-root[data-scheme=auto] .cnl-vista-shade,.cnl-root[data-scheme=dark] .cnl-vista-shade{background:linear-gradient(180deg,rgba(8,8,8,.2),rgba(8,8,8,.5))}

.cnl-chat{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;padding:72px 20px 84px}
.cnl-b{display:flex;gap:12px;border-radius:12px;font-size:13.5px;line-height:1.6;box-shadow:0 24px 50px -24px rgba(0,0,0,.55),0 2px 6px -2px rgba(0,0,0,.18)}
.cnl-b-dot{width:7px;height:7px;border-radius:50%;flex:none;margin-top:.62em}
.cnl-b-alert{background:var(--cnl-dark);color:#f2f2f2;padding:14px 22px 14px 16px;max-width:290px;margin-left:110px}
.cnl-b-alert .cnl-b-dot{background:var(--cnl-accent)}
.cnl-b-agent{position:relative;background:#fff;color:#151515;overflow:hidden;max-width:290px;margin-right:60px}
.cnl-b-agent .cnl-b-dot{background:var(--cnl-agent)}
.cnl-b-in{display:flex;gap:12px;padding:16px 22px 16px 16px}
.cnl-b-text [data-w]{display:inline-block}
.cnl-b-link{display:inline-flex;align-items:center;gap:4px;margin-top:10px;color:var(--cnl-agent);font-weight:500}
.cnl-b-link:hover{text-decoration:underline;text-underline-offset:3px}
.cnl-typing{position:absolute;left:0;top:0;width:64px;height:40px;display:flex;align-items:center;justify-content:center;gap:4px;opacity:0;visibility:hidden}
.cnl-typing i{width:5px;height:5px;border-radius:50%;background:#9b9b9b;animation:cnl-bob 1s ease-in-out infinite}
.cnl-typing i:nth-child(2){animation-delay:.15s}
.cnl-typing i:nth-child(3){animation-delay:.3s}
.cnl-voice{display:flex;align-items:center;gap:12px;height:38px;padding:0 15px 0 13px;border-radius:10px;background:var(--cnl-dark);color:#f2f2f2;font-size:13.5px;white-space:nowrap;overflow:hidden;box-shadow:0 24px 50px -24px rgba(0,0,0,.55)}
.cnl-voice [data-w]{display:inline-block}
.cnl-eq{display:flex;align-items:center;gap:2px;height:14px;flex:none}
.cnl-eq i{width:2px;height:100%;border-radius:2px;background:currentColor;transform-origin:50% 50%;animation:cnl-eq .9s ease-in-out infinite}
.cnl-eq i:nth-child(2){animation-delay:-.3s}
.cnl-eq i:nth-child(3){animation-delay:-.6s}
.cnl-eq i:nth-child(4){animation-delay:-.15s}
.cnl-powered{display:inline-flex;align-items:center;gap:6px;font-size:12px;color:rgba(255,255,255,.62);margin-top:-4px}
.cnl-powered b{font-weight:600;color:rgba(255,255,255,.82);letter-spacing:-.02em;font-size:13px}
.cnl-scenes{position:absolute;left:50%;bottom:20px;transform:translateX(-50%);display:flex;gap:6px;padding:4px;border-radius:999px;background:rgba(14,14,14,.28);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px)}
.cnl-scene{position:relative;height:28px;padding:0 13px;white-space:nowrap;border-radius:999px;font-size:12px;color:rgba(255,255,255,.78);overflow:hidden;transition:background-color .3s,color .3s}
.cnl-scene:hover{color:#fff}
.cnl-scene[aria-pressed=true]{background:rgba(255,255,255,.16);color:#fff}
.cnl-scene i{position:absolute;left:12px;right:12px;bottom:4px;height:1.5px;border-radius:2px;background:#fff;transform-origin:0 50%;transform:scaleX(0)}
.cnl-scene[aria-pressed=true] i{transform:scaleX(var(--cnl-cp,0))}
.cnl-live{position:absolute;top:18px;right:18px;display:inline-flex;align-items:center;gap:8px;height:28px;padding:0 12px;border-radius:999px;background:rgba(14,14,14,.28);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);color:#fff;font:500 11px/1 var(--cnl-mono);letter-spacing:.04em}
.cnl-live::before{content:"";width:6px;height:6px;border-radius:50%;background:#b8b8b8;box-shadow:0 0 0 3px rgba(184,184,184,.25);animation:cnl-pulse 2s ease-in-out infinite}
.cnl-live b{font-weight:600;font-variant-numeric:tabular-nums}

.cnl-logos{padding:84px 0 24px;text-align:center}
.cnl-logos-label{font-size:13px;color:var(--cnl-faint);margin-bottom:30px;padding:0 20px}
.cnl-marquee{position:relative;overflow:hidden;-webkit-mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent);mask-image:linear-gradient(90deg,transparent,#000 14%,#000 86%,transparent)}
.cnl-track{display:flex;align-items:center;width:max-content;animation:cnl-marquee 42s linear infinite}
.cnl-marquee:is(:hover,:focus-within) .cnl-track{animation-play-state:paused}
.cnl-logo{display:flex;align-items:center;justify-content:center;height:56px;padding:0 44px;filter:grayscale(1);opacity:.62;transition:filter .45s,opacity .45s,transform .45s var(--cnl-ease)}
.cnl-logo:hover{filter:none;opacity:1;transform:translateY(-2px)}
:where(.dark) .cnl-root[data-scheme=auto] .cnl-logo,.cnl-root[data-scheme=dark] .cnl-logo{filter:grayscale(1) invert(1) brightness(1.4)}
:where(.dark) .cnl-root[data-scheme=auto] .cnl-logo:hover,.cnl-root[data-scheme=dark] .cnl-logo:hover{filter:grayscale(1) invert(1) brightness(1.8)}
.cnl-logo-img{display:block;max-width:none;height:28px;width:auto}
.cnl-wm{display:inline-flex;align-items:center;gap:8px;white-space:nowrap}
.cnl-wm-script{position:relative;font-family:var(--cnl-serif);font-style:italic;font-weight:700;font-size:27px;letter-spacing:-.04em;padding-bottom:4px}
.cnl-wm-script .cnl-svg{position:absolute;left:-4px;bottom:-2px}
.cnl-wm-badge{font:500 12.5px/1 var(--cnl-sans);letter-spacing:.28em}
.cnl-wm-badge i{width:28px;height:28px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:#fff}
.cnl-wm-heavy{font:800 22px/1 var(--cnl-sans);letter-spacing:-.045em;color:#151515}
.cnl-wm-round{font:800 25px/1 ui-rounded,"SF Pro Rounded","Nunito",var(--cnl-sans);letter-spacing:-.03em}
.cnl-wm-mono{font:600 14px/1 var(--cnl-mono);letter-spacing:.16em}
.cnl-wm-serif{font-family:var(--cnl-serif);font-size:24px;letter-spacing:-.01em;font-variant:small-caps}

.cnl-way{padding:130px 24px 70px;text-align:center}
.cnl-h2{font-family:var(--cnl-serif);font-weight:400;font-size:clamp(38px,5.2vw,56px);line-height:1.08;letter-spacing:-.028em;margin-top:22px}
.cnl-h2 span{display:block}
.cnl-h2 [data-word]{display:inline}

.cnl-canvas{position:relative}
.cnl-canvas-pin{display:grid;grid-template-columns:minmax(0,4.6fr) minmax(0,7.4fr);gap:56px;align-items:center;padding:28px 48px;max-width:1440px;margin:0 auto}
.cnl-canvas-name{display:flex;align-items:center;gap:16px}
.cnl-canvas-name h3{font-size:30px;font-weight:400;letter-spacing:-.03em}
.cnl-orb{position:relative;width:36px;height:36px;border-radius:10px;background:var(--cnl-card);box-shadow:0 0 0 1px var(--cnl-line),0 6px 16px -8px rgba(0,0,0,.3);flex:none}
.cnl-orb::before{content:"";position:absolute;inset:7px;border-radius:50%;background:radial-gradient(circle at 32% 30%,#fff 0 8%,transparent 30%),conic-gradient(from 210deg,#adadad,#d1d1d1,#b0b0b0,#dddddd,#d7d7d7,#adadad);filter:saturate(1.1);animation:cnl-spin 9s linear infinite}
.cnl-orb.is-sm{width:22px;height:22px;border-radius:50%;box-shadow:none;background:transparent}
.cnl-orb.is-sm::before{inset:0}
.cnl-canvas-text{margin-top:24px;max-width:38ch;font-size:14.5px;line-height:1.85;color:var(--cnl-mute)}
.cnl-steps{margin-top:44px}
.cnl-steps li{position:relative;border-top:1px solid var(--cnl-line)}
.cnl-steps li:last-child{border-bottom:1px solid var(--cnl-line)}
.cnl-step-bar{position:absolute;left:0;right:0;top:-1px;height:1px;overflow:hidden}
.cnl-step-bar i{display:block;height:100%;background:var(--cnl-ink);transform-origin:0 50%;transform:scaleX(0);transition:transform .2s linear}
.cnl-steps li.is-on .cnl-step-bar i{transform:scaleX(var(--cnl-sp,1))}
.cnl-step-btn{display:flex;align-items:baseline;gap:12px;width:100%;padding:18px 0;font-size:15px;color:var(--cnl-mute);transition:color .3s}
.cnl-step-btn:hover,.cnl-steps li.is-on .cnl-step-btn{color:var(--cnl-ink)}
.cnl-step-num{font:400 13px/1 var(--cnl-mono);color:var(--cnl-faint);transition:color .3s}
.cnl-steps li.is-on .cnl-step-num{color:var(--cnl-accent)}
.cnl-step-body{display:grid;grid-template-rows:0fr;transition:grid-template-rows .55s var(--cnl-ease)}
.cnl-step-body>div{overflow:hidden}
.cnl-step-body p{padding:0 0 20px 0;font-size:13.5px;line-height:1.85;color:var(--cnl-mute);max-width:42ch;opacity:0;transform:translateY(-6px);transition:opacity .4s,transform .5s var(--cnl-ease)}
.cnl-steps li.is-on .cnl-step-body{grid-template-rows:1fr}
.cnl-steps li.is-on .cnl-step-body p{opacity:1;transform:none;transition-delay:.12s}
.cnl-canvas-vista{height:620px}

.cnl-app{position:absolute;left:50%;top:50%;width:min(390px,calc(100% - 28px));transform:translate(-50%,-50%);background:var(--cnl-card);color:var(--cnl-card-ink);border-radius:14px;box-shadow:0 40px 90px -30px rgba(0,0,0,.65),0 0 0 1px rgba(0,0,0,.05)}
.cnl-app-head{position:relative;display:flex;align-items:center;justify-content:center;height:50px;padding:0 14px;border-bottom:1px solid var(--cnl-card-line)}
.cnl-app-head .cnl-orb{position:absolute;left:14px;top:14px}
.cnl-app-title{font-size:13.5px;font-weight:600;letter-spacing:-.01em;animation:cnl-roll-in .55s var(--cnl-ease) both}
.cnl-app-step{position:absolute;right:14px;font:500 10.5px/1 var(--cnl-mono);color:var(--cnl-card-mute);letter-spacing:.04em}
.cnl-app-body{padding:14px 14px 16px;overflow:hidden}
.cnl-seg{position:relative;display:grid;grid-template-columns:repeat(3,1fr);padding:3px;border-radius:9px;background:var(--cnl-card-soft)}
.cnl-seg::before{content:"";position:absolute;top:3px;bottom:3px;left:3px;width:calc((100% - 6px) / 3);border-radius:7px;background:var(--cnl-card);box-shadow:0 1px 3px rgba(0,0,0,.12),0 0 0 1px rgba(0,0,0,.03);transform:translateX(calc(var(--cnl-i,0) * 100%));transition:transform .5s var(--cnl-ease)}
.cnl-seg button{position:relative;z-index:1;height:30px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:12px;color:var(--cnl-card-mute);border-radius:7px;transition:color .25s}
.cnl-seg button[aria-selected=true]{color:var(--cnl-card-ink);font-weight:600}
.cnl-seg button[aria-selected=true] .cnl-svg{color:var(--cnl-accent)}
.cnl-lbl{margin-top:16px}
.cnl-lbl b{display:block;font-size:12.5px;font-weight:600}
.cnl-lbl span{display:block;font-size:11.5px;color:var(--cnl-card-mute);margin-top:3px}
.cnl-drop{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;height:116px;margin-top:10px;border:1px dashed color-mix(in oklab,var(--cnl-card-ink) 22%,transparent);border-radius:10px;font-size:11.5px;color:var(--cnl-card-mute);cursor:pointer;transition:border-color .25s,background-color .25s}
.cnl-drop:hover,.cnl-drop.is-over{border-color:var(--cnl-agent);background:color-mix(in oklab,var(--cnl-agent) 6%,transparent)}
.cnl-drop:focus-within{outline:2px solid var(--cnl-agent);outline-offset:2px}
.cnl-drop u{text-decoration-color:color-mix(in oklab,currentColor 40%,transparent);text-underline-offset:3px}
.cnl-drop-icons{display:flex;align-items:center;gap:8px}
.cnl-drop-icons span{width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;background:var(--cnl-card);box-shadow:0 0 0 1px var(--cnl-card-line),0 2px 4px -2px rgba(0,0,0,.15);color:var(--cnl-card-ink);transition:transform .45s var(--cnl-ease)}
.cnl-drop-icons em{width:14px;height:2px;border-radius:2px;background:var(--cnl-accent);margin:0 -2px}
.cnl-drop:hover .cnl-drop-icons span,.cnl-drop.is-over .cnl-drop-icons span{transform:translateY(-4px)}
.cnl-drop-icons span:nth-of-type(2){transition-delay:.04s}
.cnl-drop-icons span:nth-of-type(3){transition-delay:.08s}
.cnl-drop-icons span:nth-of-type(4){transition-delay:.12s}
.cnl-files{margin-top:10px;display:flex;flex-direction:column;gap:6px}
.cnl-file{display:grid;grid-template-columns:26px 1fr auto;align-items:center;gap:10px;padding:7px 8px;border-radius:9px;background:var(--cnl-card-soft);animation:cnl-rise .45s var(--cnl-ease) both}
.cnl-file>span:first-child{width:26px;height:26px;border-radius:7px;display:flex;align-items:center;justify-content:center;background:var(--cnl-card);color:var(--cnl-card-ink)}
.cnl-file-name{min-width:0}
.cnl-file-name b{display:block;font-size:12px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cnl-file-name span{display:block;font-size:10.5px;color:var(--cnl-card-mute);font-variant-numeric:tabular-nums}
.cnl-file-bar{display:block;height:2px;margin-top:5px;border-radius:2px;background:var(--cnl-card-line);overflow:hidden}
.cnl-file-bar i{display:block;height:100%;background:var(--cnl-agent);transform-origin:0 50%}
.cnl-x{width:24px;height:24px;border-radius:6px;display:flex;align-items:center;justify-content:center;color:var(--cnl-card-mute);transition:background-color .2s,color .2s}
.cnl-x:hover{background:var(--cnl-card);color:var(--cnl-card-ink)}
.cnl-sample{margin-top:10px;font-size:11.5px;color:var(--cnl-agent);font-weight:500}
.cnl-sample:hover{text-decoration:underline;text-underline-offset:3px}
.cnl-row{display:flex;align-items:center;justify-content:space-between;gap:14px;padding:11px 2px;border-bottom:1px solid var(--cnl-card-line)}
.cnl-row:last-of-type{border-bottom:0}
.cnl-row b{display:block;font-size:12.5px;font-weight:500}
.cnl-row span{display:block;font-size:11px;color:var(--cnl-card-mute);margin-top:2px}
.cnl-row-ico{display:flex;align-items:center;gap:10px;min-width:0}
.cnl-row-ico>i{width:28px;height:28px;border-radius:8px;display:flex;align-items:center;justify-content:center;background:var(--cnl-card-soft);flex:none}
.cnl-switch{position:relative;width:32px;height:19px;border-radius:999px;background:color-mix(in oklab,var(--cnl-card-ink) 18%,transparent);flex:none;transition:background-color .3s}
.cnl-switch::after{content:"";position:absolute;top:2px;left:2px;width:15px;height:15px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .4s var(--cnl-ease)}
.cnl-switch[aria-checked=true]{background:var(--cnl-agent)}
.cnl-switch[aria-checked=true]::after{transform:translateX(13px)}
.cnl-range{margin-top:12px;padding:12px;border-radius:10px;background:var(--cnl-card-soft)}
.cnl-range-top{display:flex;justify-content:space-between;align-items:baseline;font-size:12px}
.cnl-range-top b{font-weight:600}
.cnl-range-top span{color:var(--cnl-card-mute);font-size:11px}
.cnl-range input{width:100%;margin:10px 0 0;accent-color:var(--cnl-agent);height:18px}
.cnl-rule{margin-top:12px;font-size:11.5px;line-height:1.6;color:var(--cnl-card-mute)}
.cnl-rule em{font-style:normal;color:var(--cnl-card-ink);background:color-mix(in oklab,var(--cnl-accent) 14%,transparent);border-radius:4px;padding:1px 4px}
.cnl-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.cnl-chip{height:26px;padding:0 10px;border-radius:999px;font-size:11.5px;box-shadow:inset 0 0 0 1px var(--cnl-card-line);color:var(--cnl-card-mute);transition:background-color .25s,color .25s,box-shadow .25s}
.cnl-chip[aria-pressed=true]{background:var(--cnl-card-ink);color:var(--cnl-card);box-shadow:none}
.cnl-run{display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:38px;margin-top:14px;border-radius:9px;background:var(--cnl-card-ink);color:var(--cnl-card);font-size:12.5px;font-weight:600;transition:transform .2s,opacity .2s}
.cnl-run:active{transform:scale(.985)}
.cnl-run:disabled{opacity:.5;cursor:default}
.cnl-sim-top{display:flex;align-items:baseline;justify-content:space-between;margin-top:14px;font-size:11.5px;color:var(--cnl-card-mute)}
.cnl-sim-top b{font:500 20px/1 var(--cnl-mono);color:var(--cnl-card-ink);font-variant-numeric:tabular-nums;letter-spacing:-.02em}
.cnl-sim-bar{height:3px;border-radius:3px;background:var(--cnl-card-line);margin-top:8px;overflow:hidden}
.cnl-sim-bar i{display:block;height:100%;background:var(--cnl-agent);transform-origin:0 50%}
.cnl-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}
.cnl-tile{padding:9px 10px;border-radius:9px;background:var(--cnl-card-soft)}
.cnl-tile b{display:block;font:500 15px/1.1 var(--cnl-mono);font-variant-numeric:tabular-nums}
.cnl-tile span{display:block;font-size:10.5px;color:var(--cnl-card-mute);margin-top:3px}
.cnl-feed{margin-top:10px;display:flex;flex-direction:column;gap:4px;min-height:108px}
.cnl-feed li{display:grid;grid-template-columns:auto 1fr auto auto;align-items:center;gap:8px;font-size:11px;padding:5px 8px;border-radius:7px;background:var(--cnl-card-soft);animation:cnl-rise .35s var(--cnl-ease) both}
.cnl-feed li span{color:var(--cnl-card-mute);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.cnl-feed li code{font:10.5px var(--cnl-mono);color:var(--cnl-card-mute)}
.cnl-tag{font-size:10px;font-weight:600;padding:2px 7px;border-radius:999px;text-transform:capitalize}
.cnl-tag[data-o=resolved]{background:color-mix(in oklab,#7f7f7f 14%,transparent);color:#646464}
.cnl-tag[data-o=handoff]{background:color-mix(in oklab,var(--cnl-agent) 14%,transparent);color:var(--cnl-agent)}
.cnl-tag[data-o=flagged]{background:color-mix(in oklab,var(--cnl-accent) 16%,transparent);color:var(--cnl-accent)}
.cnl-checks{margin-top:12px;display:flex;flex-direction:column;gap:7px}
.cnl-checks li{display:flex;align-items:center;gap:10px;font-size:12px;color:var(--cnl-card-mute);transition:color .3s}
.cnl-checks li i{width:18px;height:18px;border-radius:50%;display:flex;align-items:center;justify-content:center;box-shadow:inset 0 0 0 1px var(--cnl-card-line);transition:background-color .3s,box-shadow .3s;color:#fff}
.cnl-checks li.is-done{color:var(--cnl-card-ink)}
.cnl-checks li.is-done i{background:var(--cnl-agent);box-shadow:none}
.cnl-checks li.is-busy i{box-shadow:inset 0 0 0 2px color-mix(in oklab,var(--cnl-agent) 25%,transparent);border-top-color:var(--cnl-agent);animation:cnl-spin .8s linear infinite;background:conic-gradient(var(--cnl-agent) 0 25%,transparent 0)}
.cnl-golive{margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:10px;background:color-mix(in oklab,#7f7f7f 10%,transparent);font-size:12px}
.cnl-golive b{display:flex;align-items:center;gap:8px;color:#646464;font-weight:600}
.cnl-golive b::before{content:"";width:7px;height:7px;border-radius:50%;background:#9b9b9b;box-shadow:0 0 0 3px rgba(155,155,155,.2);animation:cnl-pulse 1.8s ease-in-out infinite}
.cnl-golive button{font-size:11.5px;color:var(--cnl-card-mute);text-decoration:underline;text-underline-offset:3px}

.cnl-call{padding:150px 24px 40px}
.cnl-sec-head{text-align:center;display:flex;flex-direction:column;align-items:center}
.cnl-sec-text{margin-top:20px;max-width:46ch;font-size:15px;line-height:1.8;color:var(--cnl-mute)}
.cnl-call-vista{max-width:1180px;margin:56px auto 0;height:640px}
.cnl-call-in{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;gap:18px;padding:40px}
.cnl-player{width:440px;background:rgba(11,11,11,.92);color:#f1f1f1;border-radius:16px;padding:16px;box-shadow:0 40px 90px -30px rgba(0,0,0,.7);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px)}
.cnl-player-head{display:flex;align-items:center;gap:11px}
.cnl-avatar{position:relative;width:34px;height:34px;border-radius:50%;overflow:hidden;flex:none;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:600;background:#2c2c2c;color:#fff}
.cnl-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block;max-width:none}
.cnl-player-who{min-width:0;flex:1}
.cnl-player-who b{display:block;font-size:13.5px;font-weight:600}
.cnl-clock{display:inline-flex;align-items:center;gap:7px;font:500 11px/1 var(--cnl-mono);color:rgba(255,255,255,.7);font-variant-numeric:tabular-nums}
.cnl-clock::before{content:"";width:6px;height:6px;border-radius:50%;background:#555}
.cnl-clock.is-live::before{background:var(--cnl-accent);animation:cnl-pulse 1.4s ease-in-out infinite}
.cnl-icon-btn{width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.75);transition:background-color .2s,color .2s}
.cnl-icon-btn:hover{background:rgba(255,255,255,.08);color:#fff}
.cnl-icon-btn[aria-pressed=true]{color:#fff;background:rgba(255,255,255,.12)}
.cnl-wave{display:flex;align-items:center;justify-content:space-between;height:46px;margin:16px 2px 6px}
.cnl-wave i{width:3px;height:100%;border-radius:3px;background:rgba(255,255,255,.85);transform:scaleY(.08);transform-origin:50% 50%;transition:background-color .3s}
.cnl-wave[data-who=caller] i{background:color-mix(in oklab,var(--cnl-accent) 75%,#fff)}
.cnl-wave[data-who=agent] i{background:color-mix(in oklab,var(--cnl-agent) 55%,#fff)}
.cnl-tx{position:relative;height:196px;overflow:hidden;margin-top:8px;-webkit-mask-image:linear-gradient(180deg,transparent,#000 12%,#000 78%,transparent);mask-image:linear-gradient(180deg,transparent,#000 12%,#000 78%,transparent)}
.cnl-tx-track{padding:18px 2px 80px}
.cnl-tx-line{padding:7px 0;transition:opacity .5s}
.cnl-tx-line small{display:block;font:500 9.5px/1 var(--cnl-mono);letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.45);margin-bottom:6px}
.cnl-tx-line[data-who=agent] small{color:color-mix(in oklab,var(--cnl-agent) 60%,#fff)}
.cnl-tx-line[data-who=caller] small{color:color-mix(in oklab,var(--cnl-accent) 65%,#fff)}
.cnl-tx-line p{font-size:13.5px;line-height:1.6}
.cnl-tx-line p span{color:rgba(255,255,255,.32);transition:color .25s}
.cnl-tx-line p span.is-lit{color:#fff}
.cnl-tx-line.is-past p span{color:rgba(255,255,255,.55)}
.cnl-tx-line.is-next{opacity:.35}
.cnl-controls{display:flex;align-items:center;gap:10px;margin-top:10px}
.cnl-play{width:36px;height:36px;border-radius:50%;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;flex:none;transition:transform .2s var(--cnl-ease)}
.cnl-play:hover{transform:scale(1.06)}
.cnl-scrub{flex:1;accent-color:#fff;height:18px;margin:0}
.cnl-time{font:500 11px/1 var(--cnl-mono);color:rgba(255,255,255,.6);font-variant-numeric:tabular-nums;min-width:74px;text-align:right}
.cnl-outcome{display:flex;align-items:center;gap:8px;margin-top:12px;padding:9px 12px;border-radius:10px;background:rgba(184,184,184,.12);color:#d4d4d4;font-size:12px;animation:cnl-rise .5s var(--cnl-ease) both}
.cnl-mem{width:270px;background:var(--cnl-card);color:var(--cnl-card-ink);border-radius:16px;padding:16px;box-shadow:0 40px 90px -30px rgba(0,0,0,.6);align-self:center}
.cnl-mem h4{margin:0;font:500 10px/1 var(--cnl-mono);letter-spacing:.12em;text-transform:uppercase;color:var(--cnl-card-mute)}
.cnl-mem-list{display:flex;flex-direction:column;gap:6px;margin:12px 0 18px;min-height:150px}
.cnl-mem-list li{display:flex;align-items:center;gap:8px;font-size:12px;padding:7px 9px;border-radius:8px;background:var(--cnl-card-soft);animation:cnl-pop .55s var(--cnl-ease) both}
.cnl-mem-list li .cnl-svg{color:var(--cnl-agent)}
.cnl-mem-list li.is-new{box-shadow:inset 0 0 0 1px color-mix(in oklab,var(--cnl-agent) 40%,transparent)}
.cnl-mood{display:flex;align-items:baseline;justify-content:space-between;margin-top:6px}
.cnl-mood b{font-family:var(--cnl-serif);font-weight:400;font-size:22px;letter-spacing:-.02em}
.cnl-mood span{font:500 10.5px/1 var(--cnl-mono);color:var(--cnl-card-mute)}
.cnl-spark{display:block;max-width:none;margin-top:10px;overflow:visible}


.cnl-quotes{padding:130px 24px 120px;max-width:1240px;margin:0 auto;display:grid;grid-template-columns:minmax(0,7fr) minmax(0,4fr);gap:72px;align-items:center}
.cnl-quote{position:relative;margin-top:26px;min-height:4.9em;font-family:var(--cnl-serif);font-size:clamp(28px,3.3vw,40px);line-height:1.22;letter-spacing:-.02em}
.cnl-quote>span{display:inline-block;animation:cnl-word .8s var(--cnl-ease) both}
.cnl-quote::before{content:"\\201C";position:absolute;left:-.5em;top:0;color:var(--cnl-accent)}
.cnl-cite{margin-top:24px;font-size:13.5px;color:var(--cnl-mute);animation:cnl-fade .6s .3s both}
.cnl-cite b{color:var(--cnl-ink);font-weight:600}
.cnl-people{display:flex;flex-direction:column;border-top:1px solid var(--cnl-line)}
.cnl-person{position:relative;display:flex;align-items:center;gap:14px;padding:16px 4px;border-bottom:1px solid var(--cnl-line);opacity:.5;transition:opacity .35s}
.cnl-person:hover,.cnl-person[aria-current=true]{opacity:1}
.cnl-person .cnl-avatar{width:42px;height:42px;background:var(--cnl-soft);color:var(--cnl-ink)}
.cnl-person b{display:block;font-size:14px;font-weight:600}
.cnl-person-caption > span{display:block;font-size:12.5px;color:var(--cnl-mute)}
.cnl-person i{position:absolute;left:0;right:0;bottom:-1px;height:1px;background:var(--cnl-ink);transform-origin:0 50%;transform:scaleX(0)}
.cnl-person[aria-current=true] i{animation:cnl-bar 7s linear both}
.cnl-people:hover .cnl-person i{animation-play-state:paused}

.cnl-cta{padding:40px 24px 0}
.cnl-cta-vista{height:clamp(540px,86svh,780px)}
.cnl-cta-in{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:40px 22px;color:#fff}
.cnl-cta-in .cnl-kicker{color:#fff}
.cnl-cta-in .cnl-h2{font-size:clamp(42px,6.4vw,76px);text-shadow:0 2px 30px rgba(0,0,0,.25)}
.cnl-cta-in .cnl-sec-text{color:rgba(255,255,255,.78)}
.cnl-sent{margin-top:30px;display:inline-flex;align-items:center;gap:10px;height:52px;padding:0 22px;border-radius:999px;background:#fff;color:#111;font-size:14px;animation:cnl-pop .6s var(--cnl-ease) both}
.cnl-assure{display:flex;flex-wrap:wrap;justify-content:center;gap:8px 22px;margin-top:22px;font:500 10.5px/1 var(--cnl-mono);letter-spacing:.08em;text-transform:uppercase;color:rgba(255,255,255,.7)}
.cnl-assure li{display:flex;align-items:center;gap:7px}

.cnl-foot{padding:90px 28px 0;overflow:hidden}
.cnl-foot-top{display:grid;grid-template-columns:minmax(0,1.3fr) repeat(3,minmax(0,1fr));gap:40px;max-width:1240px;margin:0 auto}
.cnl-foot-brand p{margin-top:16px;max-width:30ch;font-size:13.5px;line-height:1.75;color:var(--cnl-mute)}
.cnl-status{display:inline-flex;align-items:center;gap:8px;margin-top:20px;font-size:12px;color:var(--cnl-mute)}
.cnl-status::before{content:"";width:7px;height:7px;border-radius:50%;background:#9b9b9b}
.cnl-foot h4{margin:0 0 14px;font:500 10.5px/1 var(--cnl-mono);letter-spacing:.1em;text-transform:uppercase;color:var(--cnl-faint)}
.cnl-foot-col li+li{margin-top:9px}
.cnl-foot-col a,.cnl-foot-col button{font-size:13.5px;color:var(--cnl-mute);transition:color .2s}
.cnl-foot-col a:hover,.cnl-foot-col button:hover{color:var(--cnl-ink)}
.cnl-foot-word{max-width:1240px;margin:clamp(32px,6vw,70px) auto clamp(16px,3vw,36px)}
.cnl-foot-bottom{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;max-width:1240px;margin:0 auto;padding:22px 0 28px;border-top:1px solid var(--cnl-line);font-size:12.5px;color:var(--cnl-faint)}
.cnl-foot-bottom nav{display:flex;gap:18px}

.cnl-dialog{position:fixed;inset:0;z-index:80;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(10,10,10,.45);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:cnl-fade .3s both}
.cnl-dialog-box{position:relative;width:min(460px,100%);max-height:calc(100vh - 40px);overflow:auto;background:var(--cnl-card);color:var(--cnl-card-ink);border-radius:18px;padding:26px;box-shadow:0 50px 120px -30px rgba(0,0,0,.6);animation:cnl-pop .5s var(--cnl-ease) both}
.cnl-dialog-box h2{font-family:var(--cnl-serif);font-weight:400;font-size:34px;letter-spacing:-.025em;line-height:1.1}
.cnl-dialog-box>p{margin-top:8px;font-size:13.5px;color:var(--cnl-card-mute);line-height:1.6}
.cnl-dialog-close{position:absolute;top:14px;right:14px;width:32px;height:32px;border-radius:9px;display:flex;align-items:center;justify-content:center;color:var(--cnl-card-mute)}
.cnl-dialog-close:hover{background:var(--cnl-card-soft);color:var(--cnl-card-ink)}
.cnl-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:20px}
.cnl-field{display:flex;flex-direction:column;gap:6px;min-width:0;font-size:12px;font-weight:500}
.cnl-field.is-wide{grid-column:1/-1}
.cnl-field input,.cnl-field textarea{width:100%;height:40px;padding:0 12px;border-radius:9px;border:0;background:var(--cnl-card-soft);box-shadow:inset 0 0 0 1px var(--cnl-card-line);font-size:13.5px;font-weight:400;outline:none;transition:box-shadow .2s}
.cnl-field textarea{height:76px;padding:10px 12px;resize:none}
.cnl-field input:focus,.cnl-field textarea:focus{box-shadow:inset 0 0 0 1.5px var(--cnl-agent)}
.cnl-field.is-bad input{box-shadow:inset 0 0 0 1.5px var(--cnl-accent)}
.cnl-field em{font-style:normal;font-weight:400;font-size:11px;color:var(--cnl-accent)}
.cnl-vol{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;padding:3px;border-radius:9px;background:var(--cnl-card-soft)}
.cnl-vol button{height:30px;border-radius:7px;font-size:11.5px;font-weight:500;color:var(--cnl-card-mute);transition:background-color .25s,color .25s}
.cnl-vol button[aria-checked=true]{background:var(--cnl-card);color:var(--cnl-card-ink);box-shadow:0 1px 3px rgba(0,0,0,.12)}
.cnl-dialog-foot{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:20px}
.cnl-dialog-foot small{font-size:11.5px;color:var(--cnl-card-mute)}
.cnl-done{display:flex;flex-direction:column;align-items:center;text-align:center;padding:24px 4px 8px}
.cnl-done i{width:48px;height:48px;border-radius:50%;display:flex;align-items:center;justify-content:center;background:var(--cnl-agent);color:#fff;animation:cnl-pop .6s var(--cnl-ease) both}
.cnl-done h2{margin-top:18px}
.cnl-done p{margin-top:8px;font-size:13.5px;color:var(--cnl-card-mute);max-width:32ch;line-height:1.6}

@keyframes cnl-ping{0%{transform:scale(.6);opacity:.7}80%,100%{transform:scale(1.8);opacity:0}}
@keyframes cnl-bob{0%,100%{transform:translateY(0);opacity:.5}50%{transform:translateY(-3px);opacity:1}}
@keyframes cnl-eq{0%,100%{transform:scaleY(.3)}50%{transform:scaleY(1)}}
@keyframes cnl-pulse{0%,100%{opacity:1}50%{opacity:.45}}
@keyframes cnl-marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
@keyframes cnl-spin{to{transform:rotate(360deg)}}
@keyframes cnl-roll-in{from{transform:translateY(60%);opacity:0;filter:blur(4px)}to{transform:none;opacity:1;filter:none}}
@keyframes cnl-rise{from{transform:translateY(8px);opacity:0}to{transform:none;opacity:1}}
@keyframes cnl-pop{from{transform:translateY(10px) scale(.96);opacity:0}to{transform:none;opacity:1}}
@keyframes cnl-fade{from{opacity:0}to{opacity:1}}
@keyframes cnl-word{from{transform:translateY(.35em);opacity:0;filter:blur(6px)}to{transform:none;opacity:1;filter:none}}
@keyframes cnl-bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes cnl-shake{0%,100%{transform:none}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}

@media (max-width:1023px){
.cnl-links{margin-left:20px}
.cnl-nav-end{gap:12px}
.cnl-canvas-pin{grid-template-columns:1fr;gap:40px;padding:20px 24px}
.cnl-canvas-vista{height:600px}
.cnl-quotes{grid-template-columns:1fr;gap:40px}
.cnl-call-vista{height:auto}
.cnl-call-in{position:relative;flex-direction:column;padding:48px 20px}
.cnl-player{width:min(440px,100%)}
.cnl-mem{width:min(440px,100%)}
.cnl-foot-top{grid-template-columns:repeat(3,1fr)}
.cnl-foot-brand{grid-column:1/-1}
}
@media (max-width:860px){
.cnl-links,.cnl-root .cnl-nav-end > .cnl-signin{display:none}
.cnl-burger{display:inline-flex}
.cnl-nav{display:flex;padding:0 16px;gap:12px}
.cnl-nav-end{margin-left:auto;gap:8px}
.cnl-brand{min-width:0}
}
@media (max-width:640px){
.cnl-root{--cnl-in:12px}
.cnl-hero{padding-top:28px}
.cnl-hero-stage{margin-top:52px}
.cnl-chat{padding:64px 16px 80px;gap:16px}
.cnl-b-alert,.cnl-b-agent{margin:0;max-width:min(300px,100%)}
.cnl-b-alert{align-self:flex-end}
.cnl-b-agent{align-self:flex-start}
.cnl-voice{font-size:12.5px}
.cnl-live{top:12px;right:12px}
.cnl-scene{padding:0 10px;font-size:11.5px}
.cnl-mem-list{min-height:0}
.cnl-logo{padding:0 28px}
.cnl-way{padding:96px 20px 48px}
.cnl-canvas-pin{padding:12px 16px}
.cnl-canvas-vista{height:590px}
.cnl-call{padding:110px 16px 24px}
.cnl-call-in{padding:28px 12px}
.cnl-player{padding:14px}
.cnl-stat,.cnl-stat+.cnl-stat{padding:24px 0 8px;border-left:0}
.cnl-quotes{padding:96px 20px 90px}
.cnl-quote{padding-left:.5em}
.cnl-quote::before{left:0}
.cnl-cta{padding:24px 12px 0}
.cnl-foot{padding:70px 20px 0}
.cnl-foot-top{grid-template-columns:1fr 1fr}
.cnl-fields{grid-template-columns:1fr}
.cnl-vol{grid-template-columns:repeat(2,1fr)}
}
@media (prefers-reduced-motion:reduce){
.cnl-track,.cnl-orb::before,.cnl-badge-dot::after,.cnl-eq i,.cnl-typing i,.cnl-live::before,.cnl-golive b::before,.cnl-clock.is-live::before{animation:none}
.cnl-quote>span,.cnl-cite,.cnl-file,.cnl-feed li,.cnl-mem-list li,.cnl-app-title,.cnl-sheet,.cnl-sheet-links a,.cnl-sheet-links button,.cnl-outcome,.cnl-sent,.cnl-dialog,.cnl-dialog-box,.cnl-done i{animation-duration:.01ms}
.cnl-person[aria-current=true] i{animation:none;transform:scaleX(1)}
.cnl-roll>span,.cnl-roll::after,.cnl-img,.cnl-step-body,.cnl-step-body p,.cnl-logo,.cnl-drop-icons span,.cnl-seg::before,.cnl-switch::after{transition:none}
.cnl-track{flex-wrap:wrap;justify-content:center;width:auto}
.cnl-logo[aria-hidden=true]{display:none}
}

.cnl-vista img,.cnl-law-film{filter:grayscale(1)}
.cnl-brand{font-family:var(--cnl-serif);font-size:25px;font-weight:400}
.cnl-regulation-preview{padding:16px 0;display:grid;gap:18px}
.cnl-regulation-preview p{font:400 clamp(24px,3vw,36px)/1.1 var(--cnl-serif)}
.cnl-regulation-link{display:inline-flex;justify-self:start;align-items:center;min-height:44px;border:1px solid currentColor;border-radius:100px;padding:0 15px;transition:background-color .2s,color .2s}
.cnl-regulation-link:hover{background:#151515;color:#fff}
.cnl-law-example .cnl-regulation-link:hover{background:#fff;color:#151515}
.cnl-law-film{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.cnl-law-example{position:relative;max-width:100%}
.cnl-law-version{padding:12px 0;border-top:1px solid #444}
.cnl-law-version span{font-size:12px;color:#c4c4c4}
.cnl-law-version del,.cnl-law-version ins{padding:1px 4px;border-radius:2px}
.cnl-law-version del{background:#6c252c;color:#ffe5e7}
.cnl-law-version ins{background:#24543a;color:#ddffe9;text-decoration:none}
.cnl-logo a:focus-visible{outline:2px solid currentColor;outline-offset:5px}
@media (prefers-reduced-motion:reduce){.cnl-law-film{display:none}}
@media (max-width:360px){.cnl-nav-end>.cnl-pill{display:none}}
`

const useIso = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect

function useReduced() {
  const [r, setR] = React.useState(false)
  React.useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return
    const m = window.matchMedia("(prefers-reduced-motion: reduce)")
    const f = () => setR(m.matches)
    f()
    m.addEventListener("change", f)
    return () => m.removeEventListener("change", f)
  }, [])
  return r
}

function useVisible(ref: React.RefObject<HTMLElement | null>, threshold = 0.2) {
  const [v, setV] = React.useState(false)
  React.useEffect(() => {
    const el = ref.current
    if (!el) return
    if (typeof IntersectionObserver === "undefined") {
      setV(true)
      return
    }
    const io = new IntersectionObserver(([e]) => setV(e.isIntersecting), { threshold })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, threshold])
  return v
}

const ICONS = {
  chev: <path d="m9 6 6 6-6 6" />,
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  chat: <path d="M4 5h16v11H9l-5 4z" />,
  mic: (
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
    </>
  ),
  multi: (
    <>
      <rect x="3" y="8" width="12" height="12" rx="2" />
      <path d="M9 4h9a2 2 0 0 1 2 2v9" />
    </>
  ),
  folder: <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  doc: (
    <>
      <path d="M6 3h8l4 4v14H6z" />
      <path d="M14 3v4h4" />
    </>
  ),
  image: (
    <>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="2" />
      <path d="m21 16-5-5-9 9" />
    </>
  ),
  music: (
    <>
      <path d="M9 18V5l11-2v13" />
      <circle cx="6" cy="18" r="3" />
      <circle cx="17" cy="16" r="3" />
    </>
  ),
  play: <path d="M8 5v14l11-7z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  restart: (
    <>
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </>
  ),
  sound: (
    <>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />
    </>
  ),
  mute: (
    <>
      <path d="M4 9v6h4l5 4V5L8 9z" />
      <path d="m17 9 5 6M22 9l-5 6" />
    </>
  ),
  check: <path d="m5 12 5 5 9-10" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  menu: <path d="M4 9h16M4 15h16" />,
  phone: <path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" />,
  globe: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </>
  ),
  mail: (
    <>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="m3 7 9 6 9-6" />
    </>
  ),
  whats: <path d="M4 20l1.4-4.2A8 8 0 1 1 8.6 19z" />,
  shield: <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z" />,
  spark: <path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M6 18l3-3M15 9l3-3" />,
  memory: (
    <>
      <path d="M12 3a6 6 0 0 0-6 6c0 2.4 1.3 3.8 2.5 5 .8.8 1.5 1.7 1.5 3h4c0-1.3.7-2.2 1.5-3 1.2-1.2 2.5-2.6 2.5-5a6 6 0 0 0-6-6z" />
      <path d="M10 21h4" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21a8 8 0 0 1 16 0" />
    </>
  ),
  bolt: <path d="M13 3 5 14h6l-1 7 8-11h-6z" />,
}

type CnlIconName = keyof typeof ICONS

function Icon({ name, size = 16, stroke = 1.7 }: { name: CnlIconName; size?: number; stroke?: number }) {
  return (
    <svg className="cnl-svg" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  )
}

function Mark({ size }: { size?: number }) {
  return <JuriscopeMark size={size} className="cnl-svg" />
}

function Vista({
  src,

  className,
  style,
  children,
  eager,
}: {
  src?: string

  className?: string
  style?: React.CSSProperties
  children?: React.ReactNode
  eager?: boolean
}) {
  const [state, setState] = React.useState("load")
  const img = React.useRef(null as HTMLImageElement | null)
  React.useEffect(() => {
    const el = img.current
    setState(el && el.complete && el.naturalWidth ? "ok" : "load")
  }, [src])
  return (
    <div className={"cnl-vista" + (className ? " " + className : "")} style={style}>
      <div className="cnl-vista-media" data-vista-media="">
        <div className="cnl-vista-drift" data-vista-drift="">
          {src && state !== "fail" ? (
            <img
              ref={img}
              className="cnl-img"
              src={src}
              alt=""
              decoding="async"
              loading={eager ? "eager" : "lazy"}
              data-ok={state === "ok" ? "true" : "false"}
              onLoad={() => setState("ok")}
              onError={() => setState("fail")}
            />
          ) : null}
        </div>
      </div>
      <div className="cnl-vista-shade" aria-hidden="true" />
      {children}
    </div>
  )
}

function Pill({
  label,
  href,
  onClick,
  size,
  tone,
  type,
  disabled,
  reduced,
}: {
  label: string
  href?: string
  onClick?: (e: React.MouseEvent) => void
  size?: "lg"
  tone?: "light"
  type?: "submit" | "button"
  disabled?: boolean
  reduced?: boolean
}) {
  const ref = React.useRef(null as HTMLElement | null)
  const cls = "cnl-pill" + (size ? " is-lg" : "") + (tone ? " is-light" : "")
  const move = (e: React.PointerEvent) => {
    const el = ref.current
    if (!el || reduced || e.pointerType !== "mouse") return
    const r = el.getBoundingClientRect()
    gsap.to(el, { x: (e.clientX - r.left - r.width / 2) * 0.22, y: (e.clientY - r.top - r.height / 2) * 0.3, duration: 0.4, ease: "power3.out" })
  }
  const leave = () => {
    if (ref.current) gsap.to(ref.current, { x: 0, y: 0, duration: 0.7, ease: "elastic.out(1,0.45)" })
  }
  const inner = (
    <span className="cnl-roll" data-t={label}>
      <span>{label}</span>
    </span>
  )
  if (href)
    return (
      <a ref={(n) => { ref.current = n }} className={cls} href={href} onClick={onClick} onPointerMove={move} onPointerLeave={leave} data-magnetic="">
        {inner}
      </a>
    )
  return (
    <button ref={(n) => { ref.current = n }} className={cls} type={type || "button"} onClick={onClick} disabled={disabled} onPointerMove={move} onPointerLeave={leave} data-magnetic="">
      {inner}
    </button>
  )
}

function Avatar({ name, src }: { name: string; src?: string }) {
  const [failed, setFailed] = React.useState(false)
  return (
    <span className="cnl-avatar" aria-hidden="true">
      {initials(name)}
      {src && !failed ? <img src={src} alt="" loading="lazy" onError={() => setFailed(true)} /> : null}
    </span>
  )
}

function Words({ text }: { text: string }) {
  const ws = splitWords(text)
  return (
    <>
      {ws.map((w, k) => (
        <React.Fragment key={k}>
          <span data-w="">{w}</span>
          {k < ws.length - 1 ? " " : ""}
        </React.Fragment>
      ))}
    </>
  )
}

/* ------------------------------------------------------------------ nav */

function resolveAccountDisplay(name?: string | null): { label: string; initial: string | null } {
  const trimmed = name?.trim() ?? ""
  if (!trimmed) return { label: "Profil", initial: null }
  return { label: trimmed, initial: trimmed[0].toUpperCase() }
}

function Nav({
  brand,
  homeHref = "#top",
  currentPage,
  logo,
  nav,
  login,
  onNav,
}: {
  brand: string
  homeHref?: string
  currentPage?: string
  logo?: React.ReactNode
  nav: CnlLink[]
  login?: CnlLink | null
  theme?: "light" | "dark"
  onToggleTheme?: () => void
  onNav: (href: string | undefined, e?: React.MouseEvent) => void
}) {
  const { data: session } = useSession()
  const activeUser = session?.user ?? null
  const [scrolled, setScrolled] = React.useState(false)
  const [hidden, setHidden] = React.useState(false)
  const [open, setOpen] = React.useState(false)
  const [profileOpen, setProfileOpen] = React.useState(false)
  const [signingOut, setSigningOut] = React.useState(false)
  const links = React.useRef(null as HTMLDivElement | null)
  const profileWrapRef = React.useRef(null as HTMLDivElement | null)
  const mobileProfileWrapRef = React.useRef(null as HTMLDivElement | null)

  React.useEffect(() => {
    let last = window.scrollY
    const on = () => {
      const y = window.scrollY
      setScrolled(y > 8)
      if (y > 640 && y - last > 6) setHidden(true)
      else if (last - y > 6 || y < 640) setHidden(false)
      last = y
    }
    on()
    window.addEventListener("scroll", on, { passive: true })
    return () => window.removeEventListener("scroll", on)
  }, [])

  React.useEffect(() => {
    if (!open && !profileOpen) return
    const k = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false)
        setProfileOpen(false)
      }
    }
    window.addEventListener("keydown", k)
    return () => window.removeEventListener("keydown", k)
  }, [open, profileOpen])

  React.useEffect(() => {
    if (!profileOpen) return
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null
      if (!target) return
      if (profileWrapRef.current?.contains(target) || mobileProfileWrapRef.current?.contains(target)) return
      setProfileOpen(false)
    }
    window.addEventListener("pointerdown", onPointerDown)
    return () => window.removeEventListener("pointerdown", onPointerDown)
  }, [profileOpen])

  async function handleLogout() {
    if (signingOut) return
    setSigningOut(true)
    try {
      await signOut()
      setProfileOpen(false)
      setOpen(false)
      window.location.assign("/")
    } catch {
      setSigningOut(false)
    }
  }

  const hover = (e: React.PointerEvent | React.FocusEvent) => {
    const box = links.current
    const el = e.currentTarget as HTMLElement
    if (!box) return
    box.style.setProperty("--cnl-lx", el.offsetLeft + "px")
    box.style.setProperty("--cnl-lw", el.offsetWidth + "px")
    box.style.setProperty("--cnl-lo", "1")
  }
  const out = () => links.current && links.current.style.setProperty("--cnl-lo", "0")

  const renderAuthButton = (isMobile: boolean) => {
    if (!login) return null
    const sizeClass = isMobile ? " is-lg" : ""
    const closeMenu = () => {
      setProfileOpen(false)
      if (isMobile) setOpen(false)
    }
    if (activeUser) {
      const { label, initial } = resolveAccountDisplay(activeUser.name)
      const avatarUrl = typeof activeUser.image === "string" && activeUser.image.trim() ? activeUser.image.trim() : null
      return (
        <div
          className="cnl-profile-wrap"
          ref={isMobile ? mobileProfileWrapRef : profileWrapRef}
        >
          <button
            type="button"
            className={`cnl-avatar-btn${sizeClass}`}
            aria-label={`Menu profil ${label}`}
            aria-haspopup="menu"
            aria-expanded={profileOpen}
            title={label}
            onClick={() => setProfileOpen((prev) => !prev)}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt={label} referrerPolicy="no-referrer" />
            ) : (
              initial ?? <Icon name="user" size={16} stroke={2} />
            )}
          </button>

          {profileOpen ? (
            <div
              role="menu"
              aria-label="Menu profil"
              className={`cnl-profile-menu${isMobile ? " is-up" : ""}`}
            >
              <a
                href="/profil"
                role="menuitem"
                className="cnl-profile-head"
                onClick={closeMenu}
              >
                <div className="cnl-profile-name">{label}</div>
                {activeUser.email ? (
                  <div className="cnl-profile-email">{activeUser.email}</div>
                ) : null}
              </a>
              <div className="cnl-profile-sep" role="separator" />
              <a
                href="/profil?tab=koleksi"
                role="menuitem"
                className="cnl-profile-item"
                onClick={closeMenu}
              >
                <History size={15} aria-hidden="true" />
                <span>History</span>
              </a>
              <a
                href="/profil?tab=aktivitas"
                role="menuitem"
                className="cnl-profile-item"
                onClick={closeMenu}
              >
                <Activity size={15} aria-hidden="true" />
                <span>Activity</span>
              </a>
              <a
                href="/profil?tab=pengaturan"
                role="menuitem"
                className="cnl-profile-item"
                onClick={closeMenu}
              >
                <Settings size={15} aria-hidden="true" />
                <span>Setting</span>
              </a>
              <div className="cnl-profile-sep" role="separator" />
              <button
                type="button"
                role="menuitem"
                disabled={signingOut}
                className="cnl-profile-item"
                onClick={() => void handleLogout()}
              >
                <LogOut size={15} aria-hidden="true" />
                <span>{signingOut ? "Logging out..." : "Logout"}</span>
              </button>
            </div>
          ) : null}
        </div>
      )
    }
    return login.href ? (
      <a className={`cnl-pill cnl-signin${sizeClass}`} href={login.href} onClick={closeMenu}>
        {login.label}
      </a>
    ) : (
      <button className={`cnl-pill cnl-signin${sizeClass}`} type="button" disabled>
        {login.label}
      </button>
    )
  }

  const renderAssistantButton = (isMobile: boolean) => {
    const sizeClass = isMobile ? " is-lg" : ""
    const iconSize = isMobile ? 16 : 15
    const closeMenu = isMobile ? () => setOpen(false) : undefined
    return (
      <a
        className={`cnl-pill${sizeClass}`}
        href="/asisten"
        aria-current={currentPage === "/asisten" ? "page" : undefined}
        onClick={closeMenu}
      >
        <MessageSquare size={iconSize} aria-hidden="true" />
        <span>Tanya Juris</span>
      </a>
    )
  }

  return (
    <header className={"cnl-nav" + (scrolled ? " is-scrolled" : "") + (hidden && !open ? " is-hidden" : "")}>
      <a className="cnl-brand" href={homeHref} onClick={(e) => onNav(homeHref, e)} aria-label={brand + ", beranda"}>
        {logo || <Mark />}
        <span>{brand}</span>
      </a>
      <nav className="cnl-links" ref={links} aria-label="Navigasi utama" onPointerLeave={out}>
        {nav.map((l) => (
          <a key={l.label} className="cnl-link" href={l.href || "#"} aria-current={currentPage && l.href === currentPage ? "page" : undefined} onPointerEnter={hover} onFocus={hover} onBlur={out} onClick={(e) => onNav(l.href, e)}>
            {l.label}
          </a>
        ))}
      </nav>
      <div className="cnl-nav-end">
        {renderAuthButton(false)}
        {renderAssistantButton(false)}
        <button className="cnl-burger" aria-label="Buka menu" aria-expanded={open} onClick={() => setOpen(true)}>
          <Icon name="menu" size={18} />
        </button>
      </div>
      {open ? (
        <div className="cnl-sheet" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="cnl-sheet-top">
            <span className="cnl-brand">
              {logo || <Mark />}
              <span>{brand}</span>
            </span>
            <button className="cnl-burger" aria-label="Tutup menu" onClick={() => setOpen(false)} autoFocus>
              <Icon name="x" size={18} />
            </button>
          </div>
          <div className="cnl-sheet-links">
            {nav.map((l, k) => (
              <a
                key={l.label}
                href={l.href || "#"}
                aria-current={currentPage && l.href === currentPage ? "page" : undefined}
                style={{ animationDelay: 60 + k * 50 + "ms" }}
                onClick={(e) => {
                  setOpen(false)
                  onNav(l.href, e)
                }}
              >
                {l.label}
              </a>
            ))}
          </div>
          <div className="cnl-sheet-end">
            {renderAuthButton(true)}
            {renderAssistantButton(true)}
          </div>
        </div>
      ) : null}
    </header>
  )
}

/* ------------------------------------------------------------------ hero */

function HeroChat({ scenarios, brand, reduced, liveCalls, onNav }: { scenarios: CnlScenario[]; brand: string; reduced: boolean; liveCalls: number | null; onNav: (href: string | undefined, e?: React.MouseEvent) => void }) {
  const [i, setI] = React.useState(0)
  const [hover, setHover] = React.useState(false)
  const [live, setLive] = React.useState(liveCalls || 0)
  const wrap = React.useRef(null as HTMLDivElement | null)
  const alert = React.useRef(null as HTMLDivElement | null)
  const agent = React.useRef(null as HTMLDivElement | null)
  const typing = React.useRef(null as HTMLDivElement | null)
  const body = React.useRef(null as HTMLDivElement | null)
  const voice = React.useRef(null as HTMLDivElement | null)
  const tl = React.useRef(null as gsap.core.Timeline | null)
  const visible = useVisible(wrap, 0.15)
  const n = scenarios.length
  const s = scenarios[i % n]

  useIso(() => {
    const a = agent.current
    const c = alert.current
    const v = voice.current
    const t = typing.current
    const b = body.current
    const w = wrap.current
    if (!a || !c || !v || !t || !b || !w) return
    const ctx = gsap.context(() => {
      if (reduced) {
        w.style.setProperty("--cnl-cp", "1")
        return
      }
      const aw = a.offsetWidth
      const ah = a.offsetHeight
      const vw = v.offsetWidth
      const vh = v.offsetHeight
      const x = gsap.timeline({
        onUpdate: () => w.style.setProperty("--cnl-cp", String(x.progress())),
        onComplete: () => setI((k) => (k + 1) % n),
      })
      x.set([c, a, v, b], { autoAlpha: 0 })
      x.set(t, { autoAlpha: 1 })
      x.fromTo(c, { y: 26, scale: 0.92, filter: "blur(10px)" }, { autoAlpha: 1, y: 0, scale: 1, filter: "blur(0px)", duration: 0.85, ease: "expo.out" }, 0.25)
      x.fromTo(a, { width: 64, height: 40, y: 18, scale: 0.86 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.6, ease: "back.out(1.7)" }, 1.2)
      x.to(t, { autoAlpha: 0, duration: 0.2 }, 2.6)
      x.to(a, { width: aw, height: ah, duration: 0.85, ease: "expo.inOut" }, 2.55)
      x.set(b, { autoAlpha: 1 }, 2.95)
      x.fromTo(b.querySelectorAll("[data-w],[data-link]"), { autoAlpha: 0, y: 6 }, { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.024, ease: "power2.out" }, 2.95)
      x.fromTo(v, { width: vh, y: 16, scale: 0.9 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.5, ease: "back.out(1.6)" }, 4.35)
      x.to(v, { width: vw, duration: 0.8, ease: "expo.inOut" }, 4.7)
      x.fromTo(v.querySelectorAll("[data-w]"), { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.18, stagger: 0.07 }, 5.05)
      x.add(() => {
        gsap.set([a, v], { clearProps: "width,height" })
      }, 5.6)
      x.to({}, { duration: 3.6 })
      x.to([c, a, v], { autoAlpha: 0, y: -18, filter: "blur(8px)", duration: 0.5, stagger: 0.07, ease: "power2.in" })
      tl.current = x
    }, w)
    return () => {
      ctx.revert()
      tl.current = null
    }
  }, [i, reduced, n, s.alert, s.reply, s.voice])

  React.useEffect(() => {
    const x = tl.current
    if (!x) return
    if (hover || !visible) x.pause()
    else x.resume()
  }, [hover, visible, i, reduced])

  React.useEffect(() => {
    if (liveCalls == null || reduced || !visible) return
    const id = window.setInterval(() => setLive((v) => Math.max(0, v + Math.round(Math.random() * 15 - 4))), 1400)
    return () => window.clearInterval(id)
  }, [liveCalls, reduced, visible])

  return (
    <div className="cnl-chat" ref={wrap} onPointerEnter={() => setHover(true)} onPointerLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)} data-chat="">
      {liveCalls != null ? (
        <p className="cnl-live" aria-label={live.toLocaleString("en-US") + " calls live now"}>
          <b>{live.toLocaleString("en-US")}</b> calls live
        </p>
      ) : null}
      <div className="cnl-b cnl-b-alert" ref={alert} data-depth="1.4">
        <span className="cnl-b-dot" aria-hidden="true" />
        <p>{s.alert}</p>
      </div>
      <div className="cnl-b cnl-b-agent" ref={agent} data-depth="0.8">
        <div className="cnl-typing" ref={typing} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
        <div className="cnl-b-in" ref={body}>
          <span className="cnl-b-dot" aria-hidden="true" />
          <div>
            <p className="cnl-b-text">
              <Words text={s.reply} />
            </p>
            {s.replyLink ? (
              <a className="cnl-b-link" data-link="" href={s.replyLink.href || "#"} onClick={(e) => onNav(s.replyLink ? s.replyLink.href : undefined, e)}>
                {s.replyLink.label}
              </a>
            ) : null}
          </div>
        </div>
      </div>
      <div className="cnl-voice" ref={voice} data-depth="0.4">
        <span className="cnl-eq" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span>
          <Words text={s.voice} />
        </span>
      </div>
      <p className="cnl-powered">
        <Mark size={14} />
        <b>{brand}</b>
      </p>
      {n > 1 ? (
        <div className="cnl-scenes" role="group" aria-label="Regulasi">
          {scenarios.map((sc, k) => (
            <button key={sc.label + k} className="cnl-scene" aria-pressed={k === i} onClick={() => setI(k)}>
              {sc.label}
              <i aria-hidden="true" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}

function Hero({
  announcement,
  title,
  subtitle,
  image,

  height,
  scenarios,
  brand,
  reduced,
  liveCalls,
  onNav,
}: {
  announcement: CnlLink | null
  title: string
  subtitle: string
  image?: string

  height: string
  scenarios: CnlScenario[]
  brand: string
  reduced: boolean
  liveCalls: number | null
  onNav: (href: string | undefined, e?: React.MouseEvent) => void
}) {
  const lines = splitTitle(title)
  return (
    <section className="cnl-hero" id="top" data-sec="top">
      <div className="cnl-hero-copy">
        {announcement ? (
          <a className="cnl-badge" data-intro="" href={announcement.href || "#"} onClick={(e) => onNav(announcement.href, e)}>
            <span className="cnl-badge-dot" aria-hidden="true" />
            <span>{announcement.label}</span>

          </a>
        ) : null}
        <h1 className="cnl-title" aria-label={lines.join(" ")}>
          {lines.map((l, k) => (
            <span key={k} className="cnl-line" aria-hidden="true">
              <span className="cnl-line-in" data-line="">
                {l}
              </span>
            </span>
          ))}
        </h1>
        <div className="cnl-hero-lookup">
          <LandingSearch />
          {subtitle && <p className="cnl-sub" data-intro="">{subtitle}</p>}
        </div>
      </div>
      <div className="cnl-hero-stage" data-hero-stage="">
        <Vista className="cnl-hero-vista" src={image} eager style={{ height: "clamp(480px, calc(" + height + " * 0.74), 740px)" }}>
          <HeroChat scenarios={scenarios} brand={brand} reduced={reduced} liveCalls={liveCalls} onNav={onNav} />
        </Vista>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ logos */

function Wordmark({ logo }: { logo: CnlLogo }) {
  const c = logo.color || "currentColor"
  if (logo.src) {
    return (
      <span className="cnl-wm cnl-wm-with-logo">
        <img className="cnl-logo-img" src={logo.src} alt="" loading="lazy" />
        {logo.name}
      </span>
    )
  }
  switch (logo.style) {
    case "script":
      return (
        <span className="cnl-wm cnl-wm-script" style={{ color: c }}>
          {logo.name}
          <svg className="cnl-svg" width="74" height="10" viewBox="0 0 74 10" aria-hidden="true">
            <path d="M2 7c18-5 44-7 70-3" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
          </svg>
        </span>
      )
    case "badge":
      return (
        <span className="cnl-wm cnl-wm-badge" style={{ color: c }}>
          <i style={{ background: c }}>
            <svg className="cnl-svg" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
              <path d="M3 11 11 3M7 11l4-4" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </i>
          {logo.name.toUpperCase()}
        </span>
      )
    case "heavy":
      return (
        <span className="cnl-wm cnl-wm-heavy" style={{ color: logo.color }}>
          {logo.name}
        </span>
      )
    case "round":
      return (
        <span className="cnl-wm cnl-wm-round" style={{ color: c }}>
          {logo.name}
        </span>
      )
    case "mono":
      return (
        <span className="cnl-wm cnl-wm-mono" style={{ color: c }}>
          <svg className="cnl-svg" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
            <path d="M10 1 19 10 10 19 1 10z" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M10 6v8M6 10h8" stroke="currentColor" strokeWidth="2" />
          </svg>
          {logo.name.toUpperCase()}
        </span>
      )
    default:
      return (
        <span className="cnl-wm cnl-wm-serif" style={{ color: c }}>
          {logo.name}
        </span>
      )
  }
}

function Logos({ logos, label }: { logos: CnlLogo[]; label: string }) {
  return (
    <section className="cnl-logos" id="customers" data-sec="customers" aria-label="Topik dan jenis peraturan">
      {label ? (
        <p className="cnl-logos-label" data-reveal="">
          {label}
        </p>
      ) : null}
      <div className="cnl-marquee">
        <ul className="cnl-track">
          {logos.concat(logos).map((l, k) => (
            <li key={k} className="cnl-logo" aria-hidden={k >= logos.length ? true : undefined} title={l.name}>
              {l.href ? <a href={l.href} tabIndex={k >= logos.length ? -1 : undefined}><Wordmark logo={l} /></a> : <Wordmark logo={l} />}
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ agent canvas */

function Canvas({ data, image, reduced }: { data: CnlCanvas; image?: string; reduced: boolean }) {
  const steps = data.steps
  const n = steps.length
  const uid = "cnl" + React.useId().replace(/[^a-zA-Z0-9]/g, "")
  const [active, setActive] = React.useState(0)
  const [pinned, setPinned] = React.useState(false)
  const sec = React.useRef(null as HTMLElement | null)
  const pin = React.useRef(null as HTMLDivElement | null)
  const bodyRef = React.useRef(null as HTMLDivElement | null)
  const trig = React.useRef(null as ScrollTrigger | null)
  const prevH = React.useRef(0)

  useIso(() => {
    const s = sec.current
    const p = pin.current
    if (!s || !p) return
    const mm = gsap.matchMedia()
    mm.add("(min-width: 1024px) and (min-height: 640px) and (prefers-reduced-motion: no-preference)", () => {
      setPinned(true)
      const st = ScrollTrigger.create({
        trigger: s,
        start: "top 68px",
        end: () => "+=" + Math.round(p.offsetHeight * n * 0.65),
        pin: p,
        anticipatePin: 1,
        onUpdate: (self) => {
          const k = stepAt(self.progress, n)
          setActive((a) => (a === k ? a : k))
          s.style.setProperty("--cnl-sp", String(stepLocal(self.progress, n, k)))
        },
      })
      trig.current = st
      return () => {
        trig.current = null
        setPinned(false)
        s.style.removeProperty("--cnl-sp")
      }
    })
    return () => mm.revert()
  }, [n])

  // the card morphs between panels: height tweens, content re-enters
  useIso(() => {
    const b = bodyRef.current
    if (!b) return
    const h = b.offsetHeight
    const from = prevH.current
    prevH.current = h
    if (reduced || !from) return
    const ctx = gsap.context(() => {
      if (Math.abs(from - h) > 1) gsap.fromTo(b, { height: from }, { height: h, duration: 0.7, ease: "expo.inOut", clearProps: "height" })
      gsap.fromTo(b.querySelectorAll("[data-st]"), { autoAlpha: 0, y: 14, filter: "blur(6px)" }, { autoAlpha: 1, y: 0, filter: "blur(0px)", duration: 0.6, stagger: 0.045, delay: 0.1, ease: "power3.out", clearProps: "filter,transform,opacity,visibility" })
    }, b)
    return () => ctx.revert()
  }, [active])

  const choose = (k: number) => {
    const t = trig.current
    if (t) {
      const y = t.start + (t.end - t.start) * ((k + 0.12) / n)
      window.scrollTo({ top: y, behavior: reduced ? "auto" : "smooth" })
      return
    }
    setActive(k)
  }

  const step = steps[active]
  const lines = splitTitle(data.heading)

  return (
    <>
      {data.heading ? (
        <section className="cnl-way">

          <h2 className="cnl-h2" data-scrub="">
            {lines.map((l, k) => (
              <span key={k}>
                {splitWords(l).map((w, j) => (
                  <React.Fragment key={j}>
                    <span data-word="">{w}</span>{" "}
                  </React.Fragment>
                ))}
              </span>
            ))}
          </h2>
        </section>
      ) : null}
      <section ref={sec} className={"cnl-canvas" + (pinned ? " is-pinned" : "")} id="product" data-sec="product">
        <div ref={pin} className="cnl-canvas-pin">
          <div className="cnl-canvas-copy">
            <div className="cnl-canvas-name" data-reveal="">
              <Mark size={36} />
              <h3>{data.title}</h3>
            </div>

            <ol className="cnl-steps">
              {steps.map((st, k) => (
                <li key={st.title} className={k === active ? "is-on" : ""}>
                  <span className="cnl-step-bar" aria-hidden="true">
                    <i />
                  </span>
                  <button className="cnl-step-btn" aria-expanded={k === active} aria-controls={uid + "-app"} onClick={() => choose(k)}>
                    <span className="cnl-step-num">{String(k + 1).padStart(2, "0")}</span>
                    {st.title}
                  </button>
                  <div className="cnl-step-body">
                    <div>
                      <p>{st.text}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <Vista className="cnl-canvas-vista" src={image}>
            <div className="cnl-app" id={uid + "-app"} role="region" aria-label={step.label}>
              <div className="cnl-app-head">
                <span className="cnl-orb is-sm" aria-hidden="true" />
                <span className="cnl-app-title" key={active}>
                  {step.label}
                </span>
                <span className="cnl-app-step">
                  {active + 1}/{n}
                </span>
              </div>
              <div className="cnl-app-body" ref={bodyRef}>
                <div className="cnl-regulation-preview" data-st="" key={active}>
                  <p>{step.preview}</p>
                  <a className="cnl-regulation-link" href={step.href}>{active === 3 ? "Lihat perbandingan" : "Buka regulasi"}</a>
                </div>
              </div>
            </div>
          </Vista>
        </div>
      </section>
    </>
  )
}

/* ------------------------------------------------------------------ the call */

function Call({ reduced }: { reduced: boolean }) {
  return (
    <section className="cnl-call" id="demo" data-sec="demo">
      <div className="cnl-sec-head">
        <h2 className="cnl-h2" data-reveal="">Apa yang berubah di Pasal 4?</h2>
        <p className="cnl-sec-text cnl-law-intro" data-reveal="">
          Di Pasal 4, <em>wajib</em> berubah menjadi <em>dapat</em>.
        </p>
      </div>
      <Vista className="cnl-call-vista">
        <div className="cnl-call-in">
          {!reduced && <video className="cnl-law-film" autoPlay muted loop playsInline aria-hidden="true">
            <source src="https://videos.pexels.com/video-files/36484913/15471216_1920_1080_30fps.mp4" type="video/mp4" />
          </video>}
          <div className="cnl-player cnl-law-example">
            <div className="cnl-player-head">
              <div className="cnl-player-who"><b>Pasal 4 Penataan UMKM</b></div>
            </div>
            <div className="cnl-law-version">
              <span>Versi awal</span>
              <p>Pemerintah daerah <del>wajib</del> menyediakan tempat usaha bagi pedagang kecil.</p>
            </div>
            <div className="cnl-law-version">
              <span>Versi baru</span>
              <p>Pemerintah daerah <ins>dapat</ins> menyediakan tempat usaha bagi pedagang kecil.</p>
            </div>
            <a className="cnl-regulation-link" href={regulationQuery("UMKM Pasal 4")}>Buka perbandingan</a>
          </div>
        </div>
      </Vista>
    </section>
  )
}

/* ------------------------------------------------------------------ quotes */

function Quotes({ kicker, items }: { kicker?: string; items: CnlQuote[] }) {
  const [i, setI] = React.useState(0)
  const q = items[i] || items[0]
  if (!q) return null
  return (
    <section className="cnl-quotes" aria-label="Perubahan pasal">
      <figure>
        {kicker ? (
          <p className="cnl-kicker" data-reveal="">
            {kicker}
          </p>
        ) : null}
        <blockquote className="cnl-quote" key={i} data-reveal="">
          {splitWords(q.quote).map((w, k) => (
            <React.Fragment key={k}>
              <span style={{ animationDelay: k * 22 + "ms" }}>{w}</span>{" "}
            </React.Fragment>
          ))}
        </blockquote>
        <figcaption className="cnl-cite" key={"c" + i}>
          <a href={q.href}><b>{q.role} {q.name}</b><br />{q.company}</a>
        </figcaption>
      </figure>
      <div className="cnl-people">
        {items.map((p, k) => (
          <button key={p.name} className="cnl-person" aria-current={k === i} onClick={() => setI(k)}>
            <Avatar name={p.name} src={p.avatar} />
            <span className="cnl-person-caption">
              <b>{p.name}</b>
              <span>{p.company}</span>
            </span>
            <i aria-hidden="true" onAnimationEnd={() => setI((x) => (x + 1) % items.length)} />
          </button>
        ))}
      </div>
    </section>
  )
}

/* ------------------------------------------------------------------ cta */

const EDITORIAL_QUOTES = [
  {
    name: "Soekarno",
    role: "Presiden pertama Republik Indonesia",
    quote: "Tetapi kita mendirikan negara semua buat semua, satu buat semua, semua buat satu.",
    work: "Pidato di sidang BPUPK, 1 Juni 1945",
    source: "https://bpip.go.id/public/buku/wp-content/uploads/2025/09/250711_Naskah_Sumber_Daftar_Arsip_Vol.1_ISBN.pdf#page=37",
    portrait: "/media/soekarno.jpg",
    portraitSource: "https://commons.wikimedia.org/wiki/File:President_Sukarno_1947.jpg",
  },
  {
    name: "Louis D. Brandeis",
    role: "Hakim Mahkamah Agung Amerika Serikat",
    quote: "Keterbukaan layak dipandang sebagai obat bagi berbagai penyakit sosial dan industri.",
    work: "Terjemahan dari Other People’s Money, 1914",
    source: "https://en.wikisource.org/wiki/Page:Other_People%27s_Money_-_Louis_Brandeis.djvu/112",
    portrait: "/media/louis-brandeis.jpg",
    portraitSource: "https://commons.wikimedia.org/wiki/File:Louis_Brandeis_portrait.jpg",
  },
  {
    name: "James Madison",
    role: "Salah satu perumus Konstitusi Amerika Serikat",
    quote: "Rakyat yang ingin memerintah dirinya sendiri harus membekali diri dengan kekuatan yang diberikan oleh pengetahuan.",
    work: "Terjemahan surat kepada W. T. Barry, 4 Agustus 1822",
    source: "https://press-pubs.uchicago.edu/founders/print_documents/v1ch18s35.html",
    portrait: "/media/james-madison.jpg",
    portraitSource: "https://www.nga.gov/artworks/56914-james-madison",
  },
]

function EditorialQuotes({ reduced }: { reduced: boolean }) {
  const [active, setActive] = React.useState(0)
  const section = React.useRef<HTMLElement>(null)
  const quoteSpace = React.useRef<HTMLQuoteElement>(null)
  const visible = useVisible(section, 0.25)
  const person = EDITORIAL_QUOTES[active]

  useIso(() => {
    const space = quoteSpace.current
    const text = space?.querySelector("p")
    if (!space || !text) return
    const desktop = window.matchMedia("(min-width: 741px)")

    function fit() {
      if (!space || !text) return
      text.style.removeProperty("font-size")
      if (!desktop.matches || text.offsetHeight <= space.clientHeight) return

      let low = 18
      let high = Math.floor(parseFloat(getComputedStyle(text).fontSize))
      while (low < high) {
        const size = Math.ceil((low + high) / 2)
        text.style.fontSize = size + "px"
        if (text.offsetHeight <= space.clientHeight) low = size
        else high = size - 1
      }
      text.style.fontSize = low + "px"
    }

    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(space)
    document.fonts.addEventListener("loadingdone", fit)
    return () => {
      observer.disconnect()
      document.fonts.removeEventListener("loadingdone", fit)
    }
  }, [active])

  return (
    <section ref={section} id="kutipan" className="cnl-editorial" aria-label="Kutipan tokoh" data-playing={visible && !reduced}>
      <div id="kutipan-aktif" className="cnl-editorial-stage" aria-live={reduced ? "polite" : "off"}>
        <figure key={person.name} className="cnl-editorial-quote">
          <a className="cnl-editorial-portrait" href={person.portraitSource} aria-label={"Sumber potret " + person.name}>
            <img src={person.portrait} alt={"Potret " + person.name} loading="lazy" decoding="async" />
          </a>
          <figcaption className="cnl-editorial-caption">
            <blockquote className="cnl-editorial-copy" ref={quoteSpace} cite={person.source}>
              <p>“{person.quote}”</p>
            </blockquote>
            <div className="cnl-editorial-byline">
              <strong>{person.name}</strong>
              <span>{person.role}</span>
              <a href={person.source}>{person.work}</a>
            </div>
          </figcaption>
        </figure>
      </div>
      <div className="cnl-editorial-people" role="group" aria-label="Pilih tokoh">
        {EDITORIAL_QUOTES.map((entry, index) => (
          <button key={entry.name} type="button" aria-pressed={index === active} aria-controls="kutipan-aktif" onClick={() => setActive(index)}>
            {index === active && !reduced && (
              <span
                className="cnl-editorial-progress"
                aria-hidden="true"
                onAnimationEnd={() => setActive((current) => (current + 1) % EDITORIAL_QUOTES.length)}
              />
            )}
            {entry.name}
          </button>
        ))}
      </div>
    </section>
  )
}

function RegulationFeatures() {
  return (
    <section id="fitur" className="cnl-regulation-features" aria-label="Fitur Juriscope">
      <a className="cnl-feature-card" href="#talk" aria-labelledby="fitur-cari">
        <div className="cnl-feature-copy">
          <h2>Cari regulasi</h2>
          <p>Temukan rancangan peraturan dari judul, topik, atau nomor pasal.</p>
          <span id="fitur-cari">Jelajahi katalog</span>
        </div>
        <div className="cnl-feature-preview" aria-hidden="true">
          <div className="cnl-feature-rail"><Mark size={19} /><Icon name="doc" /><Icon name="folder" /></div>
          <div className="cnl-feature-screen">
            <header>
              <small>Katalog regulasi</small>
              <h3>Penataan UMKM</h3>
            </header>
            <div className="cnl-feature-screen-body">
              <p className="cnl-feature-query">UMKM Pasal 7</p>
              <p>Rancangan peraturan daerah</p>
              <div className="cnl-feature-record">
                <strong>Retribusi kios di Pasal 7</strong>
                <p>Rp25.000 menjadi Rp40.000 per bulan.</p>
              </div>
              <div className="cnl-feature-record">
                <strong>Penyediaan tempat usaha di Pasal 4</strong>
                <p>Kewajiban menjadi pilihan.</p>
              </div>
            </div>
          </div>
        </div>
      </a>
      <a className="cnl-feature-card" href="#demo" aria-labelledby="fitur-banding">
        <div className="cnl-feature-copy">
          <h2>Bandingkan pasal</h2>
          <p>Lihat kata yang dihapus atau ditambahkan dan baca dampak perubahannya.</p>
          <span id="fitur-banding">Buka perbandingan</span>
        </div>
        <div className="cnl-feature-preview" aria-hidden="true">
          <div className="cnl-feature-rail"><Mark size={19} /><Icon name="multi" /><Icon name="doc" /></div>
          <div className="cnl-feature-screen">
            <header>
              <small>Perbandingan pasal</small>
              <h3>Pasal 4 Penataan UMKM</h3>
            </header>
            <div className="cnl-feature-screen-body">
              <div className="cnl-feature-record">
                <strong>Versi lama</strong>
                <p>Pemerintah daerah <del>wajib</del> menyediakan tempat usaha.</p>
              </div>
              <div className="cnl-feature-record">
                <strong>Versi baru</strong>
                <p>Pemerintah daerah <ins>dapat</ins> menyediakan tempat usaha.</p>
              </div>
              <div className="cnl-feature-record">
                <strong>Dampak perubahan</strong>
                <p>Penyediaan tempat usaha menjadi pilihan.</p>
              </div>
            </div>
          </div>
        </div>
      </a>
    </section>
  )
}

function LandingSearch() {
  const [query, setQuery] = React.useState("")
  const [open, setOpen] = React.useState(false)
  const [active, setActive] = React.useState(-1)
  const [completed, setCompleted] = React.useState<{ term: string; response: RegulationSearch }>()
  const [focused, setFocused] = React.useState(false)
  const input = React.useRef<HTMLInputElement>(null)
  const term = normalizeRegulationQuery(query)
  const expanded = open && term.length >= 2
  const response = completed?.term === term ? completed.response : undefined
  const suggestions = expanded ? response?.results ?? [] : []
  const activeOptionId = suggestions[active] ? "cnl-option-" + active : undefined

  useIso(() => {
    const params = new URLSearchParams(window.location.search)
    const initial = normalizeRegulationQuery(params.get("q") ?? "")
    setQuery(initial)
    setOpen(initial.length >= 2)
  }, [])

  React.useEffect(() => {
    if (!expanded) return
    const controller = new AbortController()
    const debounce = window.setTimeout(async () => {
      try {
        const result = await fetch("/api/discovery/search?" + new URLSearchParams({ q: term }), {
          signal: controller.signal,
        })
        if (!result.ok) throw Error("Search was unavailable")
        const response: RegulationSearch = await result.json()
        if (!controller.signal.aborted) setCompleted({ term, response })
      } catch {
        if (!controller.signal.aborted) {
          setCompleted({ term, response: { state: "offline", results: findLocalResults(term, 5) } })
        }
      }
    }, 350)
    return () => {
      window.clearTimeout(debounce)
      controller.abort()
    }
  }, [expanded, term])

  React.useEffect(() => {
    if (activeOptionId) document.getElementById(activeOptionId)?.scrollIntoView({ block: "nearest" })
  }, [activeOptionId])

  const message = !response
    ? "Mencari regulasi…"
    : response.state === "busy"
      ? "Pencarian sedang sibuk. Coba lagi sebentar."
      : response.state === "offline"
        ? "Data regulasi belum dapat dimuat. Coba lagi nanti."
        : !suggestions.length
          ? "Data regulasi tidak ditemukan."
          : null

  return (
    <>
      <div className="cnl-hero-search" id="talk" data-sec="talk" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          setOpen(false)
          setActive(-1)
        }
      }}>
        <form className="cnl-search-form" role="search" action="/jelajah" onSubmit={(event) => {
          const suggestion = suggestions[active]
          if (suggestion) {
            event.preventDefault()
            window.location.assign(buildReadHref(suggestion.href))
          }
        }}>
          <label className="cnl-sr" htmlFor="cnl-hero-query">Judul, topik, atau nomor pasal</label>
          <Search size={18} strokeWidth={1.7} aria-hidden="true" />
          <input
            ref={input}
            id="cnl-hero-query"
            name="q"
            type="search"
            role="combobox"
            aria-autocomplete="list"
            aria-expanded={expanded}
            aria-controls="cnl-search-options"
            aria-activedescendant={activeOptionId}
            maxLength={120}
            minLength={2}
            autoComplete="off"
            value={query}
            placeholder={focused ? "Contoh: izin usaha UMKM" : "Cari peraturan, topik, atau nomor pasal."}
            required
            onFocus={() => {
              setFocused(true)
              setOpen(true)
            }}
            onBlur={() => setFocused(false)}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(-1)
              setOpen(true)
            }}
            onKeyDown={(event) => {
              if (event.nativeEvent.isComposing) {
                if (event.key === "Enter") event.preventDefault()
                return
              }
              if (event.key === "Escape" && expanded) {
                event.preventDefault()
                setOpen(false)
                setActive(-1)
              } else if (term.length >= 2 && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
                event.preventDefault()
                setOpen(true)
                setActive((current) => {
                  if (!suggestions.length) return -1
                  return event.key === "ArrowDown"
                    ? Math.min(current + 1, suggestions.length - 1)
                    : current < 0 ? suggestions.length - 1 : Math.max(current - 1, 0)
                })
              }
            }}
          />
          <button type="submit" onFocus={() => setActive(-1)} onPointerDown={() => setActive(-1)}>Cari Peraturan</button>
        </form>
        <div className="cnl-search-dropdown" hidden={!expanded}>
          <ul id="cnl-search-options" role="listbox" aria-label="Hasil cepat" aria-busy={!response}>
            {suggestions.map((match, index) => {
              const title = response?.state === "ready" ? match.title : match.title + " (" + match.description + ")"
              return (
                <li id={"cnl-option-" + index} key={match.href} role="option" aria-selected={active === index}
                  onPointerDown={(event) => event.preventDefault()} onClick={() => window.location.assign(buildReadHref(match.href))}>
                  <span className="cnl-search-kind" title={match.kind}>{match.kind}</span>
                  <span className="cnl-search-name" title={title}>{title}</span>
                  <span className="cnl-search-year">{match.year}</span>
                </li>
              )
            })}
          </ul>
          {message && <p role="status">{message}</p>}
        </div>
      </div>
      <div className="cnl-search-examples" role="group" aria-label="Topik populer">
        <span>Topik populer:</span>
        {POPULAR_TOPICS.slice(0, 3).map((example) => (
          <button key={example} type="button" onClick={() => {
            setQuery(example)
            setActive(-1)
            setOpen(true)
            input.current?.focus()
          }}>{example}</button>
        ))}
      </div>
    </>
  )
}

function Cta({ data, image, reduced }: { data: NonNullable<JuriscopeLandingProps["cta"]>; image?: string; reduced: boolean }) {
  return (
    <section className="cnl-cta">
      <Vista className="cnl-cta-vista" src={image}>
        <div className="cnl-cta-in">
          <h2 className="cnl-h2" data-reveal="">
            {splitTitle(data.title).map((line) => <span key={line}>{line}</span>)}
          </h2>
          <Pill label={data.action || "Cari regulasi"} href="#talk" tone="light" reduced={reduced} />
        </div>
      </Vista>
    </section>
  )
}

/* ------------------------------------------------------------------ footer */

function Footer({ brand, logo, data, onNav }: { brand: string; logo?: React.ReactNode; data: NonNullable<JuriscopeLandingProps["footer"]>; onNav: (href: string | undefined, e?: React.MouseEvent) => void }) {
  return (
    <footer className="cnl-foot" id="company" data-sec="company">
      <div className="cnl-foot-top">
        <div className="cnl-foot-brand">
          <span className="cnl-brand">
            {logo || <Mark />}
            <span>{brand}</span>
          </span>
          {data.tagline ? <p>{data.tagline}</p> : null}

        </div>
        {(data.columns || []).map((c) => (
          <div key={c.title} className="cnl-foot-col">
            <h4>{c.title}</h4>
            <ul>
              {c.links.map((l) => (
                <li key={l.label}>
                  <a href={l.href || "#"} onClick={(e) => onNav(l.href, e)}>
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="cnl-foot-word">
        <ShutterWordmark word={brand} shutterAt={6} ink="var(--cnl-ink)" />
      </div>
      <div className="cnl-foot-bottom">
        <span>
          © {new Date().getFullYear()} {brand}
          {data.note ? ", " + data.note : ""}
        </span>
      </div>
    </footer>
  )
}

const THEME_STORAGE_KEY = "juriscope:theme"

function useThemeScheme(initialScheme: "auto" | "light" | "dark" = "auto") {
  const [theme, setTheme] = React.useState<"light" | "dark">(initialScheme === "dark" ? "dark" : "light")

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
      if (saved === "dark" || saved === "light") {
        setTheme(saved)
        document.documentElement.classList.toggle("dark", saved === "dark")
        return
      }
    } catch {
      // Ignore storage errors
    }
    const isDark =
      initialScheme === "dark" ||
      document.documentElement.classList.contains("dark") ||
      (initialScheme === "auto" && window.matchMedia("(prefers-color-scheme: dark)").matches)
    setTheme(isDark ? "dark" : "light")
    document.documentElement.classList.toggle("dark", isDark)
  }, [initialScheme])

  React.useEffect(() => {
    const onThemeChange = (event: Event) => {
      const next = (event as CustomEvent<"light" | "dark">).detail
      if (next === "light" || next === "dark") {
        setTheme(next)
      }
    }
    window.addEventListener("juriscope:theme-change", onThemeChange)
    return () => window.removeEventListener("juriscope:theme-change", onThemeChange)
  }, [])

  const toggleTheme = React.useCallback(() => {
    setTheme((prev) => {
      const next = prev === "dark" ? "light" : "dark"
      document.documentElement.classList.toggle("dark", next === "dark")
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, next)
      } catch {
        // Ignore storage errors
      }
      return next
    })
  }, [])

  return { theme, toggleTheme }
}

export function JuriscopePageFrame({
  children,
  currentPage,
  isLoggedIn: initialLoggedIn,
}: {
  children: React.ReactNode
  currentPage?: string
  isLoggedIn?: boolean
}) {
  const { theme, toggleTheme } = useThemeScheme("auto")
  const { data: session, isPending } = useSession()
  const loggedIn = isPending ? Boolean(initialLoggedIn) : Boolean(session?.user)
  const loginHref = currentPage ? `/masuk?callbackURL=${encodeURIComponent(currentPage)}` : "/masuk"
  const loginLink: CnlLink = loggedIn
    ? { label: "Profil", href: "/profil" }
    : { label: "Masuk", href: loginHref }
  const homeLink = (link: CnlLink) => link.href?.startsWith("#") ? { ...link, href: "/" + link.href } : link
  const footer = {
    columns: DEFAULT_FOOTER.columns.map((column) => ({ ...column, links: column.links.map(homeLink) })),
  }
  const useNativeNavigation = () => {}

  return (
    <div className="cnl-root" data-scheme={theme} style={{ "--cnl-day": MONOCHROME.bg, "--cnl-night-bg": MONOCHROME.night } as React.CSSProperties}>
      <style>{CNL_CSS}</style>
      <Nav
        brand="Juriscope"
        homeHref="/"
        currentPage={currentPage}
        nav={DEFAULT_NAV.map(homeLink)}
        login={loginLink}
        theme={theme}
        onToggleTheme={toggleTheme}
        onNav={useNativeNavigation}
      />
      <main>{children}</main>
      <Footer brand="Juriscope" data={footer} onNav={useNativeNavigation} />
    </div>
  )
}

export default function JuriscopeLanding({
  brand = "Juriscope",
  logo,
  nav = DEFAULT_NAV,
  login = { label: "Masuk", href: "/masuk" },
  action = { label: "Coba sekarang", href: "/jelajah" },
  announcement = null,
  title = "Pahami perubahan\ndi setiap pasal.",
  subtitle = "",
  scenarios = DEFAULT_SCENARIOS,
  liveCalls = null,
  logosLabel = "Topik dan jenis peraturan",
  logos = DEFAULT_LOGOS as CnlLogo[],
  canvas = DEFAULT_CANVAS as CnlCanvas,
  quotes = DEFAULT_QUOTES,
  cta = DEFAULT_CTA,
  footer = DEFAULT_FOOTER,
  images,
  scheme = "auto",
  height = "100svh",
  className,
  style,
}: JuriscopeLandingProps) {
  const pal = MONOCHROME
  const img = { ...DEFAULT_IMAGES, ...(images || {}) }
  const reduced = useReduced()
  const { theme, toggleTheme } = useThemeScheme(scheme)
  const rootRef = React.useRef(null as HTMLDivElement | null)

  const go = React.useCallback(
    (href: string | undefined, e?: React.MouseEvent) => {
      if (!href || href.charAt(0) !== "#") return
      const el = document.getElementById(href.slice(1))
      if (!el) return
      if (e) e.preventDefault()
      if (href === "#top") {
        window.scrollTo({ top: 0, behavior: "instant" })
        return
      }
      el.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })
    },
    [reduced],
  )

  const openSearch = () => go("#talk")

  useIso(() => {
    const r = rootRef.current
    if (!r) return
    const absTop = (el: HTMLElement) => {
      let y = 0
      let n: HTMLElement | null = el
      while (n) {
        y += n.offsetTop
        n = n.offsetParent as HTMLElement | null
      }
      return y
    }
    const ctx = gsap.context(() => {
      const mm = gsap.matchMedia()
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const q = gsap.utils.selector(r)
        // the intro: masked headline lines rise, the window lifts into place
        const intro = gsap.timeline({ defaults: { ease: "expo.out" } })
        intro
          .from(q(".cnl-nav"), { y: -24, autoAlpha: 0, duration: 1, clearProps: "transform,opacity,visibility" })
          .from(q("[data-line]"), { yPercent: 115, rotate: 2.5, duration: 1.3, stagger: 0.1 }, 0.1)
          .from(q(".cnl-hero-copy [data-intro]"), { y: 18, autoAlpha: 0, duration: 1.1, stagger: 0.08 }, 0.3)
          .from(q("[data-hero-stage]"), { y: 110, autoAlpha: 0, scale: 0.94, duration: 1.6 }, 0.35)

        // the hero window opens to full bleed as you scroll to it
        const hv = r.querySelector(".cnl-hero-vista") as HTMLElement | null
        if (hv) {
          const st = { start: 0, end: () => Math.max(220, absTop(hv) - window.innerHeight * 0.08), scrub: 0.6 }
          gsap.to(hv, { "--cnl-in": "0px", "--cnl-r": "0px", ease: "none", scrollTrigger: st })
          gsap.fromTo(hv.querySelector("[data-vista-media]"), { scale: 1.08 }, { scale: 1, ease: "none", scrollTrigger: st })
          gsap.to(hv.querySelector("[data-chat]"), { y: -50, ease: "none", scrollTrigger: { trigger: hv, start: "top 40%", end: "bottom top", scrub: true } })
          // a little depth under the pointer
          const drift = hv.querySelector("[data-vista-drift]")
          const xTo = gsap.quickTo(drift, "x", { duration: 1.2, ease: "power3.out" })
          const yTo = gsap.quickTo(drift, "y", { duration: 1.2, ease: "power3.out" })
          const bubbles = Array.from(hv.querySelectorAll("[data-depth]")) as HTMLElement[]
          const move = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return
            const b = hv.getBoundingClientRect()
            const nx = (e.clientX - b.left) / b.width - 0.5
            const ny = (e.clientY - b.top) / b.height - 0.5
            xTo(nx * -26)
            yTo(ny * -16)
            bubbles.forEach((el) => {
              const d = Number(el.dataset.depth || 1)
              gsap.to(el, { xPercent: nx * d * 3, yPercent: ny * d * 4, duration: 1, ease: "power3.out", overwrite: "auto" })
            })
          }
          hv.addEventListener("pointermove", move)
          return () => hv.removeEventListener("pointermove", move)
        }
      })
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // every other window opens out of a smaller frame and drifts as it passes
        ;(Array.from(r.querySelectorAll(".cnl-vista")) as HTMLElement[])
          .filter((v) => !v.classList.contains("cnl-hero-vista"))
          .forEach((v) => {
            const pc = v.closest(".cnl-canvas-pin") as HTMLElement | null
            const big = v.classList.contains("cnl-cta-vista")
            gsap.fromTo(
              v,
              { clipPath: big ? "inset(12% 9% 12% 9% round 40px)" : "inset(7% 5% 7% 5% round 28px)" },
              { clipPath: "inset(0% 0% 0% 0% round 14px)", ease: "none", scrollTrigger: { trigger: v, start: "top 96%", end: big ? "top 25%" : "top 45%", scrub: 0.5, pinnedContainer: pc || undefined } },
            )
            gsap.fromTo(v.querySelector("[data-vista-media]"), { yPercent: -6 }, { yPercent: 6, ease: "none", scrollTrigger: { trigger: v, start: "top bottom", end: "bottom top", scrub: true, pinnedContainer: pc || undefined } })
          })

        // section headings brighten word by word as they scroll in
        ;(Array.from(r.querySelectorAll("[data-scrub]")) as HTMLElement[]).forEach((h) => {
          gsap.fromTo(h.querySelectorAll("[data-word]"), { opacity: 0.13 }, { opacity: 1, stagger: 0.12, ease: "none", scrollTrigger: { trigger: h, start: "top 85%", end: "top 40%", scrub: true } })
        })

        // everything else rises in once
        const items = Array.from(r.querySelectorAll("[data-reveal]")) as HTMLElement[]
        gsap.set(items, { autoAlpha: 0, y: 28 })
        ScrollTrigger.batch(items, {
          start: "top 90%",
          once: true,
          onEnter: (b) => gsap.to(b, { autoAlpha: 1, y: 0, duration: 1.1, ease: "expo.out", stagger: 0.08, overwrite: true }),
        })
      })
    }, r)
    const raf = requestAnimationFrame(() => {
      ScrollTrigger.refresh()
      if (["#customers", "#product", "#demo", "#kutipan", "#talk", "#hasil"].includes(window.location.hash)) {
        const section = window.location.hash === "#hasil" ? "talk" : window.location.hash.slice(1)
        document.getElementById(section)?.scrollIntoView({ behavior: "instant", block: "start" })
      }
    })
    const onLoad = () => ScrollTrigger.refresh()
    window.addEventListener("load", onLoad)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener("load", onLoad)
      ctx.revert()
    }
  }, [])

  const vars = {
    "--cnl-day": pal.bg,
    "--cnl-night-bg": pal.night,
    "--cnl-accent": pal.accent,
    "--cnl-agent": pal.agent,
    ...(style || {}),
  } as React.CSSProperties

  return (
    <div ref={rootRef} className={"cnl-root" + (className ? " " + className : "")} data-scheme={theme} style={vars}>
      <style>{CNL_CSS}</style>
      <Nav brand={brand} logo={logo} nav={nav} login={login} theme={theme} onToggleTheme={toggleTheme} onNav={go} />
      <main>
        <Hero
          announcement={announcement}
          title={title}
          subtitle={subtitle}
          image={img.hero}

          height={height}
          scenarios={scenarios.length ? scenarios : DEFAULT_SCENARIOS}
          brand={brand}
          reduced={reduced}
          liveCalls={liveCalls}
          onNav={go}
        />
        {logos && logos.length ? <Logos logos={logos} label={logosLabel} /> : null}
        <RegulationFeatures />
        {canvas && canvas.steps.length ? <Canvas data={canvas} image={img.canvas} reduced={reduced} /> : null}
        <Call reduced={reduced} />
        {quotes && quotes.items.length ? <Quotes kicker={quotes.kicker} items={quotes.items} /> : null}
        <EditorialQuotes reduced={reduced} />
        {cta ? <Cta data={cta} image={img.cta} reduced={reduced} /> : null}
      </main>
      {footer ? <Footer brand={brand} logo={logo} data={footer} onNav={go} /> : null}
    </div>
  )
}
