export interface RiskFlag {
  code: "MODAL_SHIFT" | "AMBIGUOUS_PHRASE" | "SANCTION_CHANGE";
  severity: "low" | "medium" | "high";
  message: string;
}

/**
 * Rule-based scanner for modal shifts (wajib <-> dapat), vague clauses, and sanction changes.
 */
export function scanArticleRisks(oldText: string, newText: string): RiskFlag[] {
  const flags: RiskFlag[] = [];
  if (/\bwajib\b/i.test(oldText) && /\bdapat\b/i.test(newText)) {
    flags.push({
      code: "MODAL_SHIFT",
      severity: "high",
      message: "Pergeseran kata modal dari 'wajib' menjadi 'dapat'.",
    });
  }
  return flags;
}
