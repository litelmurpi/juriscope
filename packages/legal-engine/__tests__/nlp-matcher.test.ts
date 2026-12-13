import { expect, it } from "vitest";
import {
  clusterByTopic,
  cosineSimilarity,
  createTfIdfIndex,
  queryTfIdfSimilarity,
} from "../src";

it("reduces the weight of words shared by the whole corpus", () => {
  const first = "warga perlindungan";
  const second = "warga retribusi";
  expect(cosineSimilarity(first, second, [first, second, "warga pekerja"]))
    .toBeLessThan(cosineSimilarity(first, second));
});

it("clusters related aspirations and keeps unrelated remarks separate", () => {
  expect(clusterByTopic([
    "Perlindungan data pribadi warga",
    "Perlindungan data pribadi pekerja",
    "Kenaikan tarif retribusi pasar",
  ])).toEqual([
    { members: [0, 1], keywords: ["data", "perlindungan", "pribadi"] },
    { members: [2], keywords: ["kenaikan", "pasar", "retribusi"] },
  ]);
});

it("precomputes TF-IDF index matching cosineSimilarity and handles 200 articles under 100ms", () => {
  const texts = [
    "Penyelenggara sistem elektronik wajib menjaga keamanan data pribadi pengguna.",
    "Setiap orang dilarang menyebarkan data pribadi tanpa persetujuan pemilik data.",
    "Kementerian menerbitkan izin usaha mikro kecil berdasarkan verifikasi lapangan.",
    "Pelaku usaha wajib melaporkan insiden kebocoran keamanan data pribadi pengguna.",
  ];
  const index = createTfIdfIndex(texts);
  const results = queryTfIdfSimilarity(index, 0, 0, 5);
  expect(results.length).toBeGreaterThan(0);

  for (const hit of results) {
    const direct = cosineSimilarity(texts[0]!, texts[hit.index]!, texts);
    expect(hit.score).toBeCloseTo(direct, 10);
  }

  const largeCorpus = Array.from({ length: 200 }, (_, i) =>
    `Pasal ${i + 1} mengatur kewajiban penyelenggara sistem elektronik nomor ${i % 17} perlindungan data warga ${i % 13}`,
  );
  const start = performance.now();
  const largeIndex = createTfIdfIndex(largeCorpus);
  for (let i = 0; i < 50; i++) {
    queryTfIdfSimilarity(largeIndex, i, 0.12, 5);
  }
  const elapsed = performance.now() - start;
  expect(elapsed).toBeLessThan(100);
});
