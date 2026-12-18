import type { ChatContext } from "@/lib/workspace/contract";

const INTENT_STORAGE_KEY = "juriscope:pending-intent";

export type PendingIntent =
  | {
      kind: "save_regulation";
      frbr: string;
      title: string;
      subtitle?: string;
      returnUrl: string;
    }
  | {
      kind: "start_chat";
      title: string;
      context: ChatContext;
      returnUrl: string;
    }
  | {
      kind: "vote_comment";
      commentId: string;
      articleRef: string;
      returnUrl: string;
    }
  | {
      kind: "open_composer";
      articleRef: string;
      stance?: "support" | "suggestion" | "oppose";
      body?: string;
      proposedText?: string;
      autoSubmitDraft?: boolean;
      returnUrl: string;
    }
  | {
      kind: "enable_notification";
      regulationId: string;
      regulationTitle: string;
      returnUrl: string;
    }
  | {
      kind: "open_notifications_filter";
      returnUrl: string;
    }
  | {
      kind: "save_preview_doc";
      docKey: string;
      returnUrl: string;
    };

export function savePendingIntent(intent: PendingIntent): boolean {
  try {
    sessionStorage.setItem(INTENT_STORAGE_KEY, JSON.stringify(intent));
    return true;
  } catch {
    return false;
  }
}

export function readPendingIntent(): PendingIntent | null {
  try {
    const raw = sessionStorage.getItem(INTENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.kind !== "string" || typeof record.returnUrl !== "string") return null;
    return parsed as PendingIntent;
  } catch {
    return null;
  }
}

export function clearPendingIntent(): void {
  try {
    sessionStorage.removeItem(INTENT_STORAGE_KEY);
  } catch {
    // Ignore storage access failures.
  }
}
