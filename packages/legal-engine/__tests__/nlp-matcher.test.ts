import { expect, it } from "vitest";
import { clusterByTopic, cosineSimilarity } from "../src";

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
