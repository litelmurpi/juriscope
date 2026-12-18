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
export type OfficialDiffChainStatus = "complete" | "incomplete" | "single";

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
  identityCorrected?: boolean;
  labelSource?: "raw" | "normalized";
  partialWarning?: string | null;
  unitTruncated?: boolean;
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
      chainStatus?: OfficialDiffChainStatus;
      chainWarning?: string | null;
      chainFrbrs?: string[];
      candidates: OfficialDiffVersionCandidate[];
      beforeFrbr: string;
      afterFrbr: string;
      beforeWork: OfficialDiffWorkSummary;
      afterWork: OfficialDiffWorkSummary;
      comparisonMode: "amendment" | "consolidated";
      /** Manual pair without an amendment relation; shown with a label and never persisted. */
      freeComparison?: boolean;
      summary: OfficialDiffSummaryStats;
      units: OfficialDiffUnitPayload[];
      truncated?: boolean;
      totalUnitsCount?: number;
      truncationNotice?: string | null;
    }
  | {
      state: "unpaired";
      reason:
        | "no_amendment_found"
        | "metadata_unavailable"
        | "metadata_busy"
        | "metadata_offline"
        | "search_busy"
        | "search_offline"
        | "unsupported_document_type";
      pairingReason: string;
      chainStatus?: OfficialDiffChainStatus;
      chainWarning?: string | null;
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
