import { describe, expect, it, vi } from "vitest";
import {
  fitDiffPayloadWithinBudget,
  loadStageDocumentsInBatches,
} from "../diff-route-helpers";
import type { OfficialDiffApiResponse, OfficialDiffUnitPayload } from "../diff-types";
import type { OfficialDocumentResult } from "../types";

vi.mock("server-only", () => ({}));
vi.mock("@/db", () => ({}));
vi.mock("@/lib/auth", () => ({}));

const { getRdpuDataMock } = vi.hoisted(() => ({
  getRdpuDataMock: vi.fn(),
}));

vi.mock("../../../app/api/export/rdpu/route", () => ({
  GET: getRdpuDataMock,
}));

vi.mock("@/lib/export/rdpu-pdf", () => ({
  renderRdpuPdf: vi.fn(async () => Buffer.from("%PDF-1.4\n%mock-rdpu\n")),
}));

vi.mock("@/lib/workspace/http", async () => {
  return vi.importActual<typeof import("../../workspace/http")>("../../workspace/http");
});

import { GET as getRdpuPdf } from "../../../app/api/export/rdpu/pdf/route";
import { summarizeSources } from "../../ai";

function makeReadyDoc(frbr: string): OfficialDocumentResult {
  return {
    state: "ready",
    outline: [],
    document: {
      frbr,
      sources: [{ url: "https://peraturan.go.id/doc.pdf", role: "body", pages: 1 }],
      pageCount: 1,
      extraction: {
        method: "text-layer",
        parserVersion: "1",
        extractedAt: "2026-12-12T00:00:00.000Z",
        coverage: 1,
        issues: [],
      },
      nodes: [],
    },
  };
}

describe("diff-route-helpers & RDPU PDF export", () => {
  it("loads cold-cache multi-stage PDFs in batches of at most 3 and retries busy stages", async () => {
    let active = 0;
    let maxActive = 0;
    let baseAttempts = 0;

    const results = await loadStageDocumentsInBatches(
      [
        "akn/id/act/uu/2008/11",
        "akn/id/act/uu/2016/19",
        "akn/id/act/uu/2020/1",
        "akn/id/act/uu/2024/1",
      ],
      {
        beforeFrbr: "akn/id/act/uu/2016/19",
        afterFrbr: "akn/id/act/uu/2024/1",
        retryDelaysMs: [0],
      },
      async (frbr) => {
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise((r) => setTimeout(r, 5));
        active--;
        if (frbr === "akn/id/act/uu/2008/11") {
          baseAttempts++;
          if (baseAttempts === 1) {
            return { state: "failed", reason: "rate-limited", sourceUrl: null };
          }
        }
        return makeReadyDoc(frbr);
      },
    );

    expect(maxActive).toBeLessThanOrEqual(3);
    expect(baseAttempts).toBe(2);
    expect(results.get("akn/id/act/uu/2008/11")?.state).toBe("ready");
    expect(results.get("akn/id/act/uu/2016/19")?.state).toBe("ready");
    expect(results.get("akn/id/act/uu/2020/1")?.state).toBe("ready");
    expect(results.get("akn/id/act/uu/2024/1")?.state).toBe("ready");
  });

  it("caps even a single oversized hunk strictly below 3.5 MB", () => {
    const bigLine = "Ketentuan ini sangat panjang untuk menguji batas ukuran payload. ".repeat(20);
    const oversizedUnit: OfficialDiffUnitPayload = {
      id: "pasal-1",
      articleNumber: "1",
      label: "Pasal 1",
      chapter: null,
      status: "modified",
      beforeRef: "akn/id/act/uu/2008/11#pasal-1",
      afterRef: "akn/id/act/uu/2024/1#pasal-1",
      beforePage: 1,
      afterPage: 1,
      amendmentInstruction: null,
      oldText: "Lama",
      newText: "Baru",
      addedLines: 3000,
      removedLines: 0,
      lines: Array.from({ length: 3000 }, (_, i) => ({
        type: "add",
        oldLineNumber: null,
        newLineNumber: i + 1,
        segments: [{ type: "add", text: bigLine }],
        text: bigLine,
      })),
      riskFlags: [],
    };

    const fitted = fitDiffPayloadWithinBudget(
      (units, { truncated, truncationNotice }): Extract<OfficialDiffApiResponse, { state: "ready" }> => ({
        state: "ready",
        mode: "manual",
        pairingReason: "test",
        candidates: [],
        beforeFrbr: "akn/id/act/uu/2008/11",
        afterFrbr: "akn/id/act/uu/2024/1",
        beforeWork: { frbr: "akn/id/act/uu/2008/11", title: "UU 11/2008", shortCode: "UU 11/2008", type: "uu" },
        afterWork: { frbr: "akn/id/act/uu/2024/1", title: "UU 1/2024", shortCode: "UU 1/2024", type: "uu" },
        comparisonMode: "amendment",
        summary: {
          modifiedCount: 1,
          addedCount: 0,
          deletedCount: 0,
          unchangedCount: 0,
          addedLines: 3000,
          removedLines: 0,
          riskyUnitCount: 0,
          totalRiskFlags: 0,
        },
        units,
        ...(truncated ? { truncated: true, truncationNotice } : {}),
      }),
      [oversizedUnit],
      3_500_000,
    );

    const bytes = Buffer.byteLength(JSON.stringify(fitted), "utf8");
    expect(bytes).toBeLessThanOrEqual(3_500_000);
    expect(fitted.truncated).toBe(true);
    expect(fitted.units[0]?.unitTruncated).toBe(true);
    expect(fitted.units[0]!.lines.length).toBeLessThan(3000);
  });

  it("populates fallback changes for added and deleted statuses in summarizeSources", () => {
    const added = summarizeSources(
      [{ unitId: "u1", label: "Pasal 16A", href: "/pasal/akn/id/act/uu/2024/1#pasal-16a", side: "after", text: "Penyelenggara wajib melindungi anak." }],
      false,
      "added",
    );
    expect(added.changes.length).toBeGreaterThan(0);
    expect(added.changes.some((c) => c.type === "add")).toBe(true);

    const deleted = summarizeSources(
      [{ unitId: "u2", label: "Pasal 27", href: "/pasal/akn/id/act/pp/2013/99#pasal-27", side: "before", text: "Ketentuan lama yang dihapus." }],
      false,
      "deleted",
    );
    expect(deleted.changes.length).toBeGreaterThan(0);
    expect(deleted.changes.some((c) => c.type === "del")).toBe(true);
  });

  it("serves 200 application/pdf (%PDF-) for GET /api/export/rdpu/pdf with diffStatus=modified|added|deleted", async () => {
    for (const diffStatus of ["modified", "added", "deleted"] as const) {
      getRdpuDataMock.mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            regulation: {
              title: "UU ITE",
              ref: "akn/id/act/uu/2024/1",
              status: "Berlaku",
              sourceUrl: "https://peraturan.go.id/uu.pdf",
              beforeLabel: "UU 11/2008",
              afterLabel: "UU 1/2024",
            },
            summary: { articleCount: 1, riskCount: 0 },
            articles: [],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );

      const req = new Request(
        `https://juriscope.id/api/export/rdpu/pdf?target=${encodeURIComponent("akn/id/act/uu/2024/1#pasal-5")}&diffStatus=${diffStatus}&opponentFrbr=${encodeURIComponent("akn/id/act/uu/2008/11")}`,
      );
      const res = await getRdpuPdf(req);
      expect(res.status).toBe(200);
      expect(res.headers.get("Content-Type")).toBe("application/pdf");
      const bytes = Buffer.from(await res.arrayBuffer());
      expect(bytes.subarray(0, 5).toString("utf8")).toBe("%PDF-");
    }
  });
});
