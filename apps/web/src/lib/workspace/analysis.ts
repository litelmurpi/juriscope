import "server-only";

import { diffArticleText, parseRegulationText, scanArticleRisks } from "@juriscope/legal-engine";
import { type AnalysisUnit, type SandboxAnalyzeResponse } from "./contract";

function indexUnits(text: string) {
  const occurrences = new Map<string, number>();
  return new Map(parseRegulationText(text).map((unit) => {
    const isPart = /^Bagian\s/i.test(unit.articleNumber);
    const key = (isPart ? (unit.chapterLabel?.match(/^BAB\s+\S+/i)?.[0] ?? "") + "/" : "")
      + unit.articleNumber.toLowerCase();
    const count = (occurrences.get(key) ?? 0) + 1;
    occurrences.set(key, count);
    return [key + ":" + count, unit] as const;
  }));
}

export function analyzeComparison(oldText: string, newText: string): SandboxAnalyzeResponse {
  const oldUnits = indexUnits(oldText);
  const newUnits = indexUnits(newText);
  const units: AnalysisUnit[] = [];
  const stats = { changedUnits: 0, added: 0, removed: 0, riskCount: 0 };

  for (const id of new Set([...newUnits.keys(), ...oldUnits.keys()])) {
    const oldUnit = oldUnits.get(id);
    const newUnit = newUnits.get(id);
    const before = oldUnit?.body ?? "";
    const after = newUnit?.body ?? "";
    const changeType = !oldUnit ? "added" : !newUnit ? "removed" : before === after ? "unchanged" : "modified";
    const risks = changeType === "unchanged" ? [] : scanArticleRisks(before, after);
    const unit = (newUnit ?? oldUnit)!;
    units.push({
      id,
      label: unit.articleNumber,
      chapterLabel: unit.chapterLabel,
      changeType,
      oldText: before,
      newText: after,
      segments: diffArticleText(before, after),
      risks,
    });
    if (changeType !== "unchanged") stats.changedUnits++;
    if (changeType === "added") stats.added++;
    if (changeType === "removed") stats.removed++;
    stats.riskCount += risks.length;
  }

  return { oldText, newText, noChanges: stats.changedUnits === 0, stats, units };
}
