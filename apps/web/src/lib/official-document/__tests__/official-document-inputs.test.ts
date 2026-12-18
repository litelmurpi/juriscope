import { describe, expect, it } from "vitest";
import { resolveVerifiedOrdinals, VERIFIED_ORDINAL_CORRECTIONS } from "../corrections";
import { characterCount, garbledTextLayerLines, isGarbledTextLayerLine, readLayout, textLayerCoverage } from "../layout";
import { officialNodesQuery } from "../query";
import { pdfLinks, validateSource } from "../source";
import type { OfficialLine } from "../types";
import { articleRefPattern, findReferencedArticle } from "../../workspace/article-reference";

describe("official document input validation", () => {
  it.each([
    `! " # $% & &' ( ) )' & * +, - ) . / 0 !1`,
    "0 ! 2 23 4 $' ) ) ! 3 ) $",
    "9# $ % 30 & 3( 6 3) ! & !",
    "02 & $' 8 ;   7",
    "f,r{rr:rftxlTrffif{Tff,",
    "TIr:I+Tf.I{Il",
    "rftxlTrffif{Tff{",
  ])("rejects corrupt Nunukan PDF text %s", (line) => {
    expect(isGarbledTextLayerLine(line)).toBe(true);
  });

  it.each([
    "BUPATI NUNUKAN",
    "Pasal 1",
    "a.",
    "(1)",
    "Rp 1.000.000,00",
    "17-12-2026 / 17.12.2026",
    "I.   II.   III.   IV.",
    '"(1)"   "(2)"',
    "((1))   (2)   (3)",
    "$ 1.000.000 $ 2.000.000",
    "........................",
    "— — — — — — — —",
    "a) b) c)",
    "3276-********-0001",
    "****************1234",
    "53. Baku l,{rrtu Emlsi",
    "pertahanan keamanan, dan lingkung€rn hidup",
    "Tarif € 50 dibayarkan kepada petugas.",
    "Rujukan {Pasal 81} berlaku dalam hal ini.",
    "AB{12345678}",
    "Rp1.852.907.932.619,00",
    "1.   2.500   8.750,00   0,5%   (12)   2/3",
    "1   $7.00   $9.00   $12.50   $15.00",
    "{5}   {6}",
    "3 $7",
  ])("preserves readable source lines %s", (line) => {
    expect(isGarbledTextLayerLine(line)).toBe(false);
  });

  it.each([
    "______________", "* * * * * * * *", "= = = =", "# # # #",
    "|||", "(*) (*) (*)", "**********", "??????????",
  ])("preserves decoration %s", (line) => {
    expect(isGarbledTextLayerLine(line)).toBe(false);
  });

  it("uses adjacent garbled lines to detect an otherwise ambiguous glyph sequence", () => {
    const lines: OfficialLine[] = ["Pasal 1", "3 $7", "9# $ % 30 & 3( 6 3) ! & !", "3 $7", "02 & $' 8 ;   7"]
      .map((text) => ({ text, page: 1, indent: 0, align: "left" }));
    expect(garbledTextLayerLines(lines)).toEqual(lines.slice(2));
  });
  it.each([
    "http://peraturan.go.id/arsip.pdf", "https://peraturan.go.id:443/arsip.pdf",
    "https://peraturan.go.id:444/arsip.pdf", "https://user@peraturan.go.id/arsip.pdf",
    "https://user:pass@peraturan.go.id/arsip.pdf", "https://@peraturan.go.id/arsip.pdf",
    "https://peraturan.go.id./arsip.pdf", "https://go.id/arsip.pdf",
    "https://arsip.go.id/arsip.pdf", "https://peraturan.go.id.example.org/arsip.pdf",
    "https://127.0.0.1/arsip.pdf", "https://[::1]/arsip.pdf",
    "https://peraturan.go.id\\arsip.pdf", "https:///peraturan.go.id/arsip.pdf",
  ])("rejects disallowed URL forms", (url) => {
    expect(() => validateSource(url)).toThrow();
  });

  it.each(["peraturan.go.id", "www.peraturan.go.id", "peraturan.bpk.go.id", "jdihn.go.id", "jdih.ojk.go.id", "jdih.majalengkakab.go.id"])(
    "accepts an official HTTPS hostname", (host) => expect(validateSource("https://" + host + "/arsip.pdf").hostname).toBe(host),
  );

  it("extracts official PDF candidates with roles and skips untrusted hosts or abstracts", () => {
    const html = [
      '<a href="https://peraturan.go.id/files/uu11-2020bt.pdf">Batang Tubuh</a>',
      '<a href="/files/uu11-2020pjl.pdf">Penjelasan</a>',
      '<a href="https://peraturan.go.id/files/uu11-2020-lamp.pdf">Lampiran</a>',
      '<a href="https://peraturan.go.id/files/abstrak-uu11.pdf">Abstrak</a>',
      '<a href="https://arsip.go.id/files/uu11.pdf">Unofficial</a>',
      '<a href="https://peraturan.bpk.go.id/Home/Details/123">Preview</a>',
    ].join("\n");
    const found = pdfLinks(html, new URL("https://peraturan.go.id/id/uu-no-11-tahun-2020"), "akn/id/act/uu/2020/11");
    expect(found.map(({ url, role }) => [url.href, role])).toEqual([
      ["https://peraturan.go.id/files/uu11-2020bt.pdf", "body"],
      ["https://peraturan.go.id/files/uu11-2020pjl.pdf", "elucidation"],
      ["https://peraturan.go.id/files/uu11-2020-lamp.pdf", "attachment"],
    ]);
  });

  it("validates FRBR paths, distinct anchor syntax, and query limits", () => {
    const frbr = "akn/id/act/uu/2023/6";
    expect(officialNodesQuery.parse({ frbr, ids: "pasal-1,lampiran-1-pasal-10-2" }).ids).toHaveLength(2);
    for (const ids of ["", "Pasal 1", "pasal-1,", "../pasal-1", Array(65).fill("pasal-1").join(",")]) {
      expect(officialNodesQuery.safeParse({ frbr, ids }).success).toBe(false);
    }
    expect(officialNodesQuery.safeParse({ frbr: "https://peraturan.go.id/file.pdf", ids: "pasal-1" }).success).toBe(false);
    const unit = articleRefPattern.exec(frbr + "#lampiran-1-pasal-17-angka-2-pasal-41a-2-ayat-1-huruf-b");
    expect(unit?.slice(2)).toEqual(["lampiran-1-pasal-17-angka-2-pasal-41a-2", "1", "b"]);
    expect(articleRefPattern.exec(frbr + "#lampiran-1-pasal-78-pasal-22")?.slice(2)).toEqual([
      "lampiran-1-pasal-78-pasal-22", undefined, undefined,
    ]);
    const attachment = { number: "41A", anchor: "lampiran-1-pasal-41a-2" };
    const body = { number: "41A", anchor: "pasal-41a-2" };
    expect(findReferencedArticle([attachment, body], attachment.anchor)).toBe(attachment);
    expect(findReferencedArticle([attachment, body], "pasal-41a")).toBe(body);
    expect(findReferencedArticle([attachment, body], "pasal-41a-3")).toBeUndefined();
  });

  it("includes marginal text and handles empty text layers in coverage", () => {
    const body = characterCount("Pasal 12\n(1) Teks."), margin = characterCount("SK No 196161 A");
    expect(textLayerCoverage(body + margin, body + margin)).toBe(1);
    expect(textLayerCoverage(body, body + margin)).toBeLessThan(1);
    expect(textLayerCoverage(0, 0)).toBe(0);
  });

  it("tags top 26% and bottom 18% lines in readLayout edge map while excluding body lines", async () => {
    const height = 1008;
    const mockPage = {
      getViewport: () => ({ width: 612, height, convertToViewportPoint: (tx: number, ty: number) => [tx, height - ty] }),
      getTextContent: async () => ({
        items: [
          { str: "- 2 -", transform: [1, 0, 0, 1, 290, height - 251], width: 24, height: 12, fontName: "F1" },
          { str: "Pasal 1", transform: [1, 0, 0, 1, 280, height - 280], width: 40, height: 12, fontName: "F1" },
          { str: "SK No 176177 A", transform: [1, 0, 0, 1, 80, height - 850], width: 90, height: 10, fontName: "F1" },
        ],
        styles: { F1: { fontFamily: "serif" } },
      }),
    } as unknown as Parameters<typeof readLayout>[0];
    const result = await readLayout(mockPage, 2, false);
    expect(result.lines.map((line) => result.edges.get(line))).toEqual(["top", undefined, "bottom"]);
  });

  it("resolves documented verified ordinal corrections only for matching source and page", () => {
    const line676: OfficialLine = { text: "I Ketentuan Pasal 36 diubah sehingga berbunyi sebagai", indent: 0, align: "left", page: 676 };
    const line677: OfficialLine = { text: "L2. Ketentuan Pasal 46 diubah sehingga berbunyi sebagai", indent: 0, align: "left", page: 677 };
    const wrongPage: OfficialLine = { ...line676, page: 675 };
    const verified = resolveVerifiedOrdinals(
      "akn/id/act/uu/2023/6",
      "https://peraturan.go.id/files/uu-no-6-tahun-2023.pdf",
      [line676, line677, wrongPage],
    );
    expect(verified.get(line676)).toBe(9);
    expect(verified.get(line677)).toBe(12);
    expect(verified.has(wrongPage)).toBe(false);
    expect(resolveVerifiedOrdinals("akn/id/act/uu/2020/11", "https://peraturan.go.id/files/uu-no-6-tahun-2023.pdf", [line676]).size).toBe(0);
    const line8 = { ...line676, page: 8, text: "lO. Ketentuan Pasal 4O diubah, sehingga Pasal 4O berbunyi" };
    const wrongSource = { ...line8, page: 7 };
    const pp6 = resolveVerifiedOrdinals("akn/id/act/pp/2025/6",
      "https://peraturan.bpk.go.id/Download/375603/PP%20Nomor%206%20Tahun%202025.pdf", [line8, wrongSource]);
    expect(pp6).toEqual(new Map([[line8, 10]]));
    expect(VERIFIED_ORDINAL_CORRECTIONS.every((entry) => entry.reason.length > 0)).toBe(true);
  });
});
