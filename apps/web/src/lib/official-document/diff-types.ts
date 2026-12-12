import type { RiskFlag } from "@juriscope/legal-engine";
import type { OfficialDocumentResult } from "./types";

export interface OfficialDiffVersionCandidate {
  frbr: string;
  title: string;
  type: string;
  number: string | null;
  year: number | null;
  amendmentOrder: number;
  shortCode: string;
  status?: string | null;
}

export interface OfficialDiffWorkSummary {
  frbr: string;
  title: string;
  shortCode: string;
  type: string;
  type_name?: string | null;
  number?: string | null;
  year?: number | null;
  status?: string | null;
  sourceUrl?: string | null;
  pageCount?: number;
  extractionMethod?: "text-layer" | "ocr";
}

export type OfficialDiffStatus = "modified" | "added" | "deleted";

export interface OfficialDiffInlineSegment {
  type: "equal" | "del" | "add";
  text: string;
}

export interface OfficialDiffLineRow {
  type: "context" | "del" | "add";
  oldLineNumber: number | null;
  newLineNumber: number | null;
  segments: OfficialDiffInlineSegment[];
  text: string;
}

export interface OfficialDiffUnitPayload {
  id: string;
  articleNumber: string;
  label: string;
  chapter: string | null;
  status: OfficialDiffStatus;
  beforeRef: string | null;
  afterRef: string | null;
  beforePage: number | null;
  afterPage: number | null;
  amendmentInstruction: string | null;
  oldText: string;
  newText: string;
  addedLines: number;
  removedLines: number;
  lines: OfficialDiffLineRow[];
  riskFlags: RiskFlag[];
}

export interface OfficialDiffSummaryStats {
  modifiedCount: number;
  addedCount: number;
  deletedCount: number;
  unchangedCount: number;
  addedLines: number;
  removedLines: number;
  riskyUnitCount: number;
  totalRiskFlags: number;
}

export type OfficialDiffFailureReason = Extract<
  OfficialDocumentResult,
  { state: "failed" }
>["reason"];

export type OfficialDiffApiResponse =
  | {
      state: "ready";
      mode: "auto" | "manual";
      pairingReason: string;
      candidates: OfficialDiffVersionCandidate[];
      beforeFrbr: string;
      afterFrbr: string;
      beforeWork: OfficialDiffWorkSummary;
      afterWork: OfficialDiffWorkSummary;
      comparisonMode: "amendment" | "consolidated";
      summary: OfficialDiffSummaryStats;
      units: OfficialDiffUnitPayload[];
    }
  | {
      state: "unpaired";
      reason: "no_amendment_found" | "metadata_unavailable";
      pairingReason: string;
      currentFrbr: string;
      currentWork: OfficialDiffWorkSummary | null;
      candidates: OfficialDiffVersionCandidate[];
    }
  | {
      state: "unavailable";
      failedSide: "before" | "after" | "both";
      reason: OfficialDiffFailureReason;
      pairingReason: string;
      beforeFrbr: string;
      afterFrbr: string;
      beforeWork: OfficialDiffWorkSummary;
      afterWork: OfficialDiffWorkSummary;
      candidates: OfficialDiffVersionCandidate[];
      sourceUrl: string | null;
      beforeSourceUrl: string | null;
      afterSourceUrl: string | null;
      message: string;
    };
