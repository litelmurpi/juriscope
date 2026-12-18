export interface RiskFlag {
  code: "MODAL_SHIFT" | "AMBIGUOUS_PHRASE" | "SANCTION_CHANGE";
  severity: "low" | "medium" | "high";
  message: string;
}

const modalPairs = [
  ["wajib", "dapat"], ["dapat", "wajib"],
  ["harus", "dimungkinkan"], ["dimungkinkan", "harus"],
  ["dilarang", "dikecualikan"], ["dikecualikan", "dilarang"],
] as const;
const vaguePhrases = [
  "sebagaimana mestinya", "pihak tertentu", "kepentingan umum", "jika diperlukan", "seperlunya",
] as const;

function count(text: string, phrase: string) {
  return text.match(new RegExp("\\b" + phrase.replaceAll(" ", "\\s+") + "\\b", "gi"))?.length ?? 0;
}

function sanctionAmounts(text: string) {
  const amounts: string[] = [];
  const clauses = text.split(/(?<=[.!?])\s+(?![\d\s])|[;\n]/);
  for (const clause of clauses) {
    const cue = /\b(?:denda|sanksi|tarif|retribusi|penjara|kurungan|pidana)\b/i.exec(clause);
    if (!cue) continue;
    const tail = clause.slice(cue.index + cue[0].length);
    for (const amount of tail.matchAll(/\b(?:rp\.?\s*)?\d+(?:[.,]\d+)*(?:\s*(?:tahun|bulan|hari|juta|miliar|ribu|%)(?!\p{L}))?/giu)) {
      amounts.push(amount[0].toLowerCase().replace(/[.\s]/g, ""));
    }
  }
  return amounts.join("|");
}

export function scanArticleRisks(oldText: string, newText: string): RiskFlag[] {
  if (oldText === newText) return [];

  const flags: RiskFlag[] = [];
  for (const [before, after] of modalPairs) {
    if (count(oldText, before) > count(newText, before) && count(newText, after) > count(oldText, after)) {
      flags.push({
        code: "MODAL_SHIFT",
        severity: "high",
        message: `Pergeseran kata modal dari '${before}' menjadi '${after}'.`,
      });
    }
  }
  for (const phrase of vaguePhrases) {
    if (count(newText, phrase) > count(oldText, phrase)) {
      flags.push({ code: "AMBIGUOUS_PHRASE", severity: "medium", message: `Frasa '${phrase}' dapat ditafsirkan secara berbeda.` });
    }
  }
  const oldAmounts = sanctionAmounts(oldText);
  const newAmounts = sanctionAmounts(newText);
  if (oldAmounts !== newAmounts) {
    flags.push({ code: "SANCTION_CHANGE", severity: "high", message: "Angka atau satuan sanksi atau tarif berubah." });
  }
  return flags;
}
