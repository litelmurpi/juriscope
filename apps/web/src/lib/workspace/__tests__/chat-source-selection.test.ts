import { describe, expect, it } from "vitest";
import type { OfficialNode } from "../../official-document/types";
import { selectChatDocumentSources } from "../chat-source-selection";

const path = "akn/id/act/uu/2023/6";
function node(id: string, label: string, children: OfficialNode[] = []): OfficialNode {
  return { id, label, kind: "article", heading: null, lines: [], children, pageStart: 1, pageEnd: 1 };
}
const opening = Array.from({ length: 8 }, (_, i) => ({ number: String(i + 1), anchor: `pasal-${i + 1}`, text: "Pengaturan umum perizinan kegiatan investasi dan administrasi." }));

describe("chat source selection", () => {
  it("recognizes conversational suffixes without requiring formal legal terms", () => {
    const sources = selectChatDocumentSources([
      ...opening,
      { number: "88A", anchor: "upah", text: "Upah dibayar sesuai perjanjian kerja." },
    ], [], path, "Lalu upahnya bagaimana?");
    expect(sources.some((source) => source.unitId.endsWith("#upah"))).toBe(true);
  });

  it("covers dismissal and pay separately even when many pay articles dominate the corpus", () => {
    const wages = Array.from({ length: 15 }, (_, index) => ({ number: String(index), anchor: `upah-${index}`, text: "Upah pekerja pengupahan pembayaran upah gaji." }));
    const dismissal = { number: "154A", anchor: "phk", text: "Pemutusan hubungan kerja dilaksanakan sesuai ketentuan yang berlaku." };
    const sources = selectChatDocumentSources([...wages, dismissal], [], path, "Kalau saya dipecat, bagaimana dengan gaji dan pesangon?");
    expect(sources.some((source) => source.unitId.endsWith("#phk"))).toBe(true);
    expect(sources.some((source) => source.unitId.includes("#upah-"))).toBe(true);
    expect(sources.length).toBeLessThanOrEqual(6);
  });

  it("finds employment provisions beyond the opening articles and retains nested amendment identity", () => {
    const article = { number: "50", anchor: "lampiran-1-pasal-81-angka-2-pasal-50", text: "Hubungan kerja terjadi karena adanya perjanjian kerja antara pengusaha dan pekerja atau buruh." };
    const nested = node("lampiran-1", "LAMPIRAN", [node("parent", "Pasal 81", [node("change", "Angka 2", [node(article.anchor, "Pasal 50")])])]);
    nested.kind = "attachment";
    const sources = selectChatDocumentSources([...opening, article], [nested], path, "UU 6/2023 tentang apa dan dampaknya ke pekerja digital?");
    expect(sources.some((source) => source.unitId === path + "#" + article.anchor)).toBe(true);
    const source = sources.find((item) => item.unitId.endsWith(article.anchor))!;
    expect(source.label).toContain("LAMPIRAN → Pasal 81 → Angka 2");
    expect(source.text).toBe(article.text);
    expect(source.context).toContain("kemiripan bukan bukti");
    expect(sources.length).toBeLessThanOrEqual(6);
  });

  it("retrieves evidence deep inside a long article rather than truncating its opening", () => {
    const text = "Ketentuan administrasi umum. ".repeat(300) + "Pekerja berhak menerima upah sesuai perjanjian kerja.";
    const sources = selectChatDocumentSources([{ number: "88", anchor: "pasal-88", text }], [], path, "Bagaimana upah pekerja?");
    expect(sources.some((source) => source.text.includes("Pekerja berhak menerima upah"))).toBe(true);
    for (const source of sources) {
      expect(text).toContain(source.text);
      expect(source.text.length).toBeLessThanOrEqual(1500);
    }
  });

  it("keeps an explicitly requested article and does not substitute a topical match", () => {
    const articles = [...opening, { number: "50", anchor: "pasal-50", text: "Perjanjian kerja pekerja." }];
    expect(selectChatDocumentSources(articles, [], path, "Apa isi Pasal 99 UU 6/2023 untuk pekerja?")).toEqual([]);
    expect(selectChatDocumentSources(articles, [], path, "Pasal 2 UU 6/2023 tentang apa?").every((source) => source.unitId.endsWith("#pasal-2"))).toBe(true);
  });

  it("retains Roman numbers and excludes elucidation from substantive sources", () => {
    const explanation = node("penjelasan", "PENJELASAN", [node("explained", "Pasal I")]);
    explanation.kind = "elucidation";
    const sources = selectChatDocumentSources([
      { number: "I", anchor: "pasal-i", text: "Undang-Undang ini menetapkan peraturan." },
      { number: "I", anchor: "explained", text: "Pekerja dan buruh dalam perjanjian kerja." },
    ], [explanation], path, "Apa isi Pasal I UU 6/2023?");
    expect(sources).toHaveLength(1);
    expect(sources[0].unitId).toBe(path + "#pasal-i");
  });

  it("returns a bounded overview with a relevance limitation when no topic matches", () => {
    const sources = selectChatDocumentSources(opening, [], path, "Bagaimana hak astronot?");
    expect(sources).toHaveLength(6);
    expect(sources[0].context).toContain("relevansi topik khusus belum ditemukan");
  });

  it("ranks the enumerating article first for 'apa saja' questions in a regional Perda", () => {
    const regional = "akn/id/act/perda-kab-nunukan/2024/1";
    const articles = [
      { number: "1", anchor: "pasal-1", text: "Pajak Daerah adalah kontribusi wajib kepada Daerah. Pajak Reklame adalah Pajak atas penyelenggaraan reklame. Pajak Daerah dipungut Daerah." },
      { number: "2", anchor: "pasal-2", text: "Jenis Pajak yang dipungut oleh Pemerintah Daerah terdiri atas: a. PBB-P2; b. BPHTB; c. Pajak Reklame." },
      { number: "44", anchor: "pasal-44", text: "Tarif Pajak MBLB ditetapkan sebesar 20% (dua puluh persen)." },
    ];
    const sources = selectChatDocumentSources(articles, articles.map((item) => node(item.anchor, "Pasal " + item.number)), regional,
      "pajak daerah apa saja yang diatur Perda Kabupaten Nunukan Nomor 1 Tahun 2024?");
    expect(sources[0].unitId).toBe(regional + "#pasal-2");
    expect(sources[0].label).toBe("Pasal 2 PERDA Kabupaten Nunukan 1/2024");
  });
});

