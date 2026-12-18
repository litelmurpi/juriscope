import { createTfIdfIndex, queryTfIdfSimilarity } from "@juriscope/legal-engine";
import type { GroundingSource } from "../ai";
import type { OfficialNode } from "../official-document/types";

type Article = { number: string; anchor: string; text: string };
const filler = new Set("uu pp perppu perpres undang undangundang nomor no tahun pasal ini itu tentang apa apakah bagaimana dan atau yang di ke dari untuk dengan saya nya dampak dampaknya isinya isi jelaskan tolong dong buat bagi mengatur peraturan ringkasan umum gambaran lalu terus kalau gimana jika rujukan percakapan sebelumnya tersebut begitu".split(" "));

function topicalQuery(question: string) {
  const normalizedQuestion = question.replace(/\b(gaji|upah|phk|cuti|pesangon|pekerja|buruh)(?:nya|ku|mu)\b/gi, "$1");
  const cleaned = normalizedQuestion.replace(/\bpasal\s+(\d+[a-z]?|[ivxlcdm]+)\b/gi, "")
    // The region in a regional citation names the document, not the topic.
    .replace(/\b(?:kabupaten|kab|kota|provinsi|prov)\.?\s+\p{L}+(?:[\s-]+\p{L}+){0,3}?\s+(?:no(?:mor)?\.?\s*)?\d+/giu, "");
  const terms = [...new Set((cleaned.toLowerCase().match(/\p{L}+/gu) ?? []).filter((word) => word.length > 2 && !filler.has(word)))];
  const expanded = [...terms];
  const aspects: string[][] = [];
  const aliases: [RegExp, string[]][] = [
    [/\b(?:phk|dipecat|pemecatan|pesangon|pemutusan)\b/i, ["pemutusan", "hubungan", "kerja", "pesangon"]],
    [/\b(?:gaji|upah|penghasilan|dibayar|bayaran)\b/i, ["upah", "pengupahan", "pembayaran"]],
    [/\b(?:cuti|libur|istirahat|lembur)\b/i, ["cuti", "istirahat", "lembur", "waktu", "kerja"]],
    // "Apa saja ..." asks for an enumeration, usually stated as "jenis ... terdiri atas".
    [/\b(?:apa saja|jenis apa|jenis-jenis|macam-macam)\b/i, ["jenis", "terdiri"]],
    [/\b(?:ojol|freelance|freelancer|gig|pekerja digital|mitra platform)\b/i, ["pekerja", "buruh", "hubungan", "kerja", "perjanjian"]],
  ];
  for (const [pattern, words] of aliases) {
    if (pattern.test(normalizedQuestion)) { expanded.push(...words); aspects.push(words); }
  }
  if (terms.some((term) => /^(pekerja|buruh|ketenagakerjaan|phk|gaji|upah)$/.test(term))) {
    expanded.push("pekerja", "buruh", "ketenagakerjaan", "hubungan kerja", "perjanjian kerja");
  }
  return { terms, query: expanded.join(" "), aspects };
}

/** Rank verbatim windows across the document; headings locate nested amendment articles. */
export function selectChatDocumentSources(articles: Article[], nodes: OfficialNode[], path: string, question: string): GroundingSource[] {
  const locations = new Map<string, { labels: string[]; heading: string; excluded: boolean }>();
  function visit(items: OfficialNode[], labels: string[] = [], headings: string[] = [], excluded = false) {
    for (const node of items) {
      const hidden = excluded || node.kind.startsWith("elucidation");
      locations.set(node.id, { labels, heading: headings.join(" "), excluded: hidden });
      const structural = ["chapter", "part", "paragraph"].includes(node.kind);
      const heading = structural ? [node.heading, ...node.lines.filter((line) => !line.furniture).map((line) => line.text)].filter(Boolean).join(" ") : "";
      visit(node.children, node.label ? [...labels, node.label] : labels, heading ? [...headings, heading] : headings, hidden);
    }
  }
  visit(nodes);
  const requested = [...question.matchAll(/\bpasal\s+(\d{1,4}[a-z]?|[ivxlcdm]+)\b/gi)].map((match) => match[1].toUpperCase());
  const eligible = articles.filter((article) => article.text.trim() && !locations.get(article.anchor)?.excluded &&
    (!requested.length || requested.includes(article.number.toUpperCase())));
  if (!eligible.length) return [];
  const { terms, query, aspects } = topicalQuery(question);
  const windows = eligible.flatMap((article) => {
    const chunks: { article: Article; text: string; heading: string }[] = [];
    // Preserve exact source substrings, including windows beyond the first 4,800 characters.
    for (let start = 0; start < article.text.length; start += 1250) {
      // Start/end at word boundaries while retaining an exact substring for verification.
      const nextWhitespace = article.text.slice(start).search(/\s/);
      const from = start === 0 ? 0 : nextWhitespace < 0 ? article.text.length : start + nextWhitespace + 1;
      const limit = Math.min(from + 1500, article.text.length);
      const boundary = limit < article.text.length ? article.text.lastIndexOf(" ", limit) : limit;
      const to = boundary > from ? boundary : limit;
      if (to > from) chunks.push({ article, text: article.text.slice(from, to), heading: locations.get(article.anchor)?.heading ?? "" });
    }
    return chunks;
  });
  const ranked = terms.length ? queryTfIdfSimilarity(createTfIdfIndex([query, ...windows.map((window) => window.text + " " + window.heading)]), 0, 0.02, windows.length)
    .map((hit) => windows[hit.index - 1]) : [];
  const selected: typeof windows = [];
  const perArticle = new Map<string, number>();
  function add(window: (typeof windows)[number]) {
    if (selected.length >= 6 || selected.includes(window) || (perArticle.get(window.article.anchor) ?? 0) >= 2) return;
    selected.push(window);
    perArticle.set(window.article.anchor, (perArticle.get(window.article.anchor) ?? 0) + 1);
  }
  // Keep one overview passage for mixed questions; reserve the remaining slots for the topic.
  if (!requested.length && /\b(?:tentang apa|mengatur apa|gambaran|isinya apa)\b/i.test(question)) add(windows[0]);
  // Every explicitly requested article gets its best window, even without topical overlap.
  if (requested.length) {
    for (const article of eligible) add(ranked.find((window) => window.article === article) ?? windows.find((window) => window.article === article)!);
  }
  // Give each requested issue a source before filling the remaining slots.
  for (const aspect of aspects) {
    const relevant = ranked.find((window) => {
      const words = new Set(window.text.toLowerCase().match(/\p{L}+/gu) ?? []);
      const anchors = aspect.filter((word) => !["hubungan", "kerja", "waktu", "pekerja", "buruh", "perjanjian"].includes(word));
      return anchors.some((word) => words.has(word));
    });
    if (relevant) add(relevant);
  }
  for (const window of ranked) add(window);
  if (!ranked.length) {
    for (const article of eligible.slice(0, 6)) add(windows.find((window) => window.article === article)!);
  }
  const [, , , typeSlug, year, number] = path.split("/");
  // "perda-kab-nunukan" reads as "PERDA Kabupaten Nunukan".
  const regional = /^([a-z]+)-(kab|kota|prov)-(.+)$/.exec(typeSlug);
  const type = regional
    ? `${regional[1].toUpperCase()} ${({ kab: "Kabupaten", kota: "Kota", prov: "Provinsi" } as Record<string, string>)[regional[2]]} ${regional[3].split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ")}`
    : typeSlug.toUpperCase();
  return selected.map(({ article, text }) => {
    const location = locations.get(article.anchor);
    const nested = location?.labels.filter((label) => /^(?:LAMPIRAN|Pasal|Angka)\b/i.test(label)) ?? [];
    const scope = nested.length ? ` (${nested.join(" → ")})` : "";
    return {
      unitId: path + "#" + article.anchor,
      href: "/pasal/" + path + "#" + article.anchor,
      label: `Pasal ${article.number} ${type} ${number}/${year}${scope}`,
      side: "after" as const, text,
      context: "Cuplikan terpilih dari naskah asli resmi, bukan keseluruhan peraturan atau teks konsolidasi. " +
        (location?.heading ? "Bagian dokumen: " + location.heading + ". " : "") +
        (ranked.length ? "Dipilih berdasarkan kemiripan topik; kemiripan bukan bukti bahwa aturan berlaku pada pengguna. " : "Cuplikan awal; relevansi topik khusus belum ditemukan. ") +
        "Jangan menyimpulkan status hukum terkini; periksa perubahan dan ketentuan peralihan.",
    };
  });
}
