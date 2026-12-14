import { describe, expect, it } from "vitest";
import { formatInlineSourceLabel, resolveWebCitationHref } from "../citation-links";
import type { SourceCitation } from "../contract";

const cite = (over: Partial<SourceCitation>) =>
  ({ unitId: "akn/id/act/uu/2023/6#pasal-154a", label: "Pasal 154A UU 6/2023", href: "/pasal/akn/id/act/uu/2023/6#pasal-154a", quote: "", side: "after", ...over }) as SourceCitation;

describe("assistant citation links", () => {
  it("maps saved PDF/download hrefs to the web reader", () => {
    expect(resolveWebCitationHref(cite({ href: "https://peraturan.go.id/files/uu6-2023.pdf#page=40" }))).toBe("/pasal/akn/id/act/uu/2023/6#pasal-154a");
    expect(resolveWebCitationHref(cite({ href: "https://peraturan.bpk.go.id/Download/123", unitId: "/akn/id/act/uu/2023/6" }))).toBe("/pasal/akn/id/act/uu/2023/6");
    expect(resolveWebCitationHref(cite({ href: "https://peraturan.bpk.go.id/Details/123" }))).toBe("https://peraturan.bpk.go.id/Details/123");
  });

  it("shows a descriptive label instead of a bare marker", () => {
    expect(formatInlineSourceLabel(cite({ label: "Pasal 154A UU 6/2023 (Teks Katalog Resmi)" }))).toBe("Pasal 154A UU 6/2023");
    expect(formatInlineSourceLabel(cite({ label: "Sumber 1", href: "https://www.peraturan.bpk.go.id/Details/1" }))).toBe("peraturan.bpk.go.id");
  });
});
