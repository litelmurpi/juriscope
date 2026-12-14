"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { LogIn, X } from "lucide-react";

export interface LoginPromptModalProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  loginHref: string;
  loginLabel?: string;
  cancelLabel?: string;
  /** Optional leading icon shown top-left (e.g. context icon). */
  icon?: React.ReactNode;
  onClose: () => void;
  /** Runs when the primary link is clicked, before navigation. Defaults to onClose. */
  onLogin?: () => void;
  /** Defaults to document.body so sticky/transformed ancestors never trap the fixed overlay. */
  portalTarget?: Element | null;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Self-contained styles: explicit light/dark values so the modal looks the same under
// .cnl-root, .ws-root and .shell without relying on page tokens or CSS modules.
const CSS = `
.lpm{--lpm-card:#fff;--lpm-ink:#141414;--lpm-mute:#555;--lpm-line:#e3e3e3;--lpm-line-strong:#c9c9c9;--lpm-soft:#efefef;--lpm-primary:#141414;--lpm-primary-ink:#fff;--lpm-primary-hover:#333;position:fixed;inset:0;z-index:90;display:flex;align-items:center;justify-content:center;padding:20px 16px;background:rgba(12,12,12,.48);-webkit-backdrop-filter:blur(4px);backdrop-filter:blur(4px);font-family:var(--font-sans),system-ui,sans-serif;-webkit-font-smoothing:antialiased;animation:lpm-fade .18s ease-out}
:where(.dark) .lpm,[data-scheme="dark"] .lpm{--lpm-card:#181818;--lpm-ink:#f2f2f2;--lpm-mute:#a6a6a6;--lpm-line:rgba(255,255,255,.12);--lpm-line-strong:rgba(255,255,255,.24);--lpm-soft:#242424;--lpm-primary:#eee;--lpm-primary-ink:#111;--lpm-primary-hover:#d4d4d4;color-scheme:dark}
[data-scheme="light"] .lpm{color-scheme:light}
.lpm-card{box-sizing:border-box;width:100%;max-width:440px;padding:24px;border-radius:14px;border:1px solid var(--lpm-line);background:var(--lpm-card);color:var(--lpm-ink);box-shadow:0 24px 50px -24px rgba(0,0,0,.55);animation:lpm-pop .2s cubic-bezier(.22,1,.36,1)}
.lpm-top{display:flex;align-items:center;justify-content:space-between;margin:-8px -8px 4px 0}
.lpm-icon{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border-radius:10px;background:var(--lpm-soft);color:var(--lpm-ink)}
.lpm-close{margin-left:auto;display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;padding:0;border:0;border-radius:999px;background:transparent;color:var(--lpm-mute);cursor:pointer;transition:background-color .2s,color .2s}
.lpm-close:hover{background:var(--lpm-soft);color:var(--lpm-ink)}
.lpm-title{margin:0;font-family:var(--font-serif),Georgia,serif;font-weight:400;font-size:24px;line-height:1.18;letter-spacing:-.02em;color:var(--lpm-ink)}
.lpm-desc{margin:10px 0 0;font-size:14.5px;line-height:1.6;color:var(--lpm-mute)}
.lpm-desc strong{color:var(--lpm-ink);font-weight:600}
.lpm-actions{margin-top:22px;display:flex;flex-wrap:wrap;align-items:center;gap:10px}
.lpm-btn{box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:8px;height:40px;margin:0;border-radius:999px;font:inherit;font-size:13.5px;line-height:1;text-decoration:none;cursor:pointer;transition:background-color .2s,border-color .2s,color .2s}
.lpm-primary{padding:0 18px;border:1px solid var(--lpm-primary);background:var(--lpm-primary);color:var(--lpm-primary-ink);font-weight:600}
.lpm-primary:hover{background:var(--lpm-primary-hover);border-color:var(--lpm-primary-hover);color:var(--lpm-primary-ink)}
.lpm-cancel{padding:0 16px;border:1px solid var(--lpm-line);background:var(--lpm-card);color:var(--lpm-mute);font-weight:500}
.lpm-cancel:hover{background:var(--lpm-soft);border-color:var(--lpm-line-strong);color:var(--lpm-ink)}
.lpm-close:focus-visible,.lpm-btn:focus-visible{outline:2px solid var(--lpm-ink);outline-offset:2px}
@media (max-width:480px){.lpm-actions{flex-direction:column;align-items:stretch}}
@media (prefers-reduced-motion:reduce){.lpm,.lpm-card{animation:none}.lpm-close,.lpm-btn{transition:none}}
@keyframes lpm-fade{from{opacity:0}to{opacity:1}}
@keyframes lpm-pop{from{opacity:0;transform:translateY(6px) scale(.98)}to{opacity:1;transform:none}}
`;

export function LoginPromptModal({
  open,
  title,
  description,
  loginHref,
  loginLabel = "Masuk",
  cancelLabel = "Nanti saja",
  icon,
  onClose,
  onLogin,
  portalTarget,
}: LoginPromptModalProps) {
  const id = React.useId();
  const cardRef = React.useRef<HTMLDivElement | null>(null);
  const primaryRef = React.useRef<HTMLAnchorElement | null>(null);
  const onCloseRef = React.useRef(onClose);
  onCloseRef.current = onClose;

  React.useEffect(() => {
    if (!open) return;
    const trigger = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const raf = window.requestAnimationFrame(() => primaryRef.current?.focus());

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab" || !cardRef.current) return;
      const card = cardRef.current;
      const items = Array.from(card.querySelectorAll<HTMLElement>(FOCUSABLE));
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (event.shiftKey ? active === first || !card.contains(active) : active === last || !card.contains(active)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  const titleId = `${id}-title`;
  const descId = `${id}-desc`;

  return createPortal(
    <div className="lpm" role="presentation" onClick={onClose}>
      <style>{CSS}</style>
      <div
        ref={cardRef}
        className="lpm-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={descId}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="lpm-top">
          {icon ? (
            <span className="lpm-icon" aria-hidden="true">
              {icon}
            </span>
          ) : null}
          <button type="button" className="lpm-close" aria-label="Tutup dialog" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>
        <h2 id={titleId} className="lpm-title">
          {title}
        </h2>
        <p id={descId} className="lpm-desc">
          {description}
        </p>
        <div className="lpm-actions">
          <Link ref={primaryRef} href={loginHref} className="lpm-btn lpm-primary" onClick={onLogin ?? onClose}>
            <LogIn size={15} aria-hidden="true" />
            <span>{loginLabel}</span>
          </Link>
          <button type="button" className="lpm-btn lpm-cancel" onClick={onClose}>
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    portalTarget ?? document.body,
  );
}
