import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { articleSegments, describeTextChange, summarizeSources } from "../ai";

const before = `(1) Setiap Orang dengan sengaja dan tanpa hak
mendistribusikan dan/atau mentransmisikan Informasi Elektronik yang memiliki muatan yang melanggar
kesusilaan.
(2) Setiap Orang dengan sengaja dan tanpa hak mendistribusikan Informasi Elektronik yang memiliki muatan perjudian.
(3) Setiap Orang dengan sengaja dan tanpa hak mendistribusikan Informasi Elektronik yang memiliki muatan penghinaan.`;
const after = `(1) Setiap Orang dengan sengaja dan tanpa hak
menyiarkan, mempertunjukkan, mendistribusikan dan/ atau mentransmisikan Informasi Elektronik yang memiliki muatan yang melanggar
kesusilaan untuk diketahui umum.
(2) Setiap Orang dengan sengaja dan tanpa hak mendistribusikan Informasi Elektronik yang memiliki muatan perjudian.`;

describe("deterministic explanation fallback", () => {
  it("splits article text into whole ayat segments regardless of PDF line wraps", () => {
    expect(articleSegments(before)).toHaveLength(3);
    expect(articleSegments(before)[0]).toBe(
      "(1) Setiap Orang dengan sengaja dan tanpa hak mendistribusikan dan/atau mentransmisikan Informasi Elektronik yang memiliki muatan yang melanggar kesusilaan.",
    );
  });

  it("quotes the old and new wording instead of listing diff tokens", () => {
    const text = describeTextChange("Pasal 27", before, after);
    expect(text).toContain("Rumusan Pasal 27 berubah antara kedua versi.");
    expect(text).toContain('Sebelumnya: "(1) Setiap Orang dengan sengaja');
    expect(text).toContain('Sekarang: "(1) Setiap Orang dengan sengaja dan tanpa hak menyiarkan, mempertunjukkan');
    expect(text).toContain("muatan penghinaan");
    // unchanged ayat (2) is not quoted, and no comma-joined token salad
    expect(text).not.toContain("perjudian");
    expect(text).not.toMatch(/,\s*,|Dihapus:|Ditambahkan:/);
  });

  it("ignores whitespace-only differences such as 'dan/ atau'", () => {
    expect(describeTextChange("Pasal 5", "(1) Data dan/atau dokumen sah.", "(1) Data dan/ atau\ndokumen sah.")).toBe(
      "Teks Pasal 5 sama pada kedua versi.",
    );
  });

  it("uses readable sentences for comparison, added and deleted fallbacks", () => {
    const source = { unitId: "u", label: "Pasal 27", href: "/pasal/x#pasal-27" };
    const compared = summarizeSources(
      [{ ...source, side: "before", text: before }, { ...source, side: "after", text: after }],
      true,
      "modified",
    );
    expect(compared.summary).toMatch(/^Rumusan Pasal 27 berubah/);

    const added = summarizeSources([{ ...source, label: "Pasal 27A", side: "after", text: "Setiap Orang dilarang menyerang kehormatan." }], false, "added");
    expect(added.summary).toBe('Pasal 27A ditambahkan pada versi ini. Bunyinya: "Setiap Orang dilarang menyerang kehormatan."');

    const deleted = summarizeSources([{ ...source, side: "before", text: "Ketentuan lama." }], false, "deleted");
    expect(deleted.summary).toBe('Pasal 27 tidak lagi termuat pada versi pembanding. Bunyi sebelumnya: "Ketentuan lama."');
  });
});
