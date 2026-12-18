import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { aiAnalyses } from "@/db/schema";
import { regulationExamples } from "@/lib/regulation-examples";
import {
  checkedCitations, evidenceSchema, excerptCitations, fallbackNotice, generateGrounded, readingNotice, summarizeSources,
  type GroundingSource,
} from "@/lib/ai";
import { resolveArticleDiffContext } from "@/lib/workspace/article-source";
import { aiExplainRequestSchema, aiExplanationSchema, type aiExplainResponseSchema, type CachedAiExplanation } from "@/lib/workspace/contract";
import { parseJson, workspaceError, workspaceJson } from "@/lib/workspace/http";

const resultSchema = z.object({
  summary: z.string().trim().min(1).max(1500),
  impact: z.string().trim().min(1).max(1500),
  watchOut: z.array(z.string().trim().min(1).max(500)).max(5),
  evidence: evidenceSchema,
});

const personas: Record<z.infer<typeof aiExplainRequestSchema>["persona"], string> = {
  warga: "warga umum", mahasiswa: "mahasiswa", pekerja: "pekerja termasuk pekerja gig", umkm: "pelaku UMKM",
};

function exampleSources(ref: string) {
  const [key, number] = ref.split("-");
  const example = Object.entries(regulationExamples).find(([slug]) => slug === key)?.[1];
  const article = example?.articles.find((item) => String(item.number) === number);
  if (!article) return workspaceError("not_found", 404);
  const citation = { unitId: ref, label: "Contoh Pasal " + number, href: "/pasal/" + ref };
  const sources: GroundingSource[] = [
    { ...citation, side: "before", text: article.before },
    { ...citation, side: "after", text: article.after },
  ];
  return { sources, perspectives: article.perspectives };
}

export async function POST(request: Request) {
  const input = await parseJson(request, aiExplainRequestSchema);
  if (input instanceof Response) return input;
  const { articleRef, beforeArticleRef, diffStatus, opponentFrbr, beforeVersion, afterVersion, persona } = input;
  const example = !articleRef.includes("#");
  const preview = example ? exampleSources(articleRef) : undefined;
  const resolved =
    preview ??
    (await resolveArticleDiffContext(articleRef, beforeArticleRef, diffStatus, opponentFrbr, { withRelocated: true }));
  if (resolved instanceof Response) return resolved;
  const { sources } = resolved;
  // Inserted articles of the same amendment (Pasal 27A/27B, penalties in Pasal 45) ground "moved, not removed".
  const related = "related" in resolved ? resolved.related : [];
  const groundingSources = [...sources, ...related];
  const opponentTitle =
    "opponentMeta" in resolved && resolved.opponentMeta ? resolved.opponentMeta.title : null;
  const { summary, changes, risks } = summarizeSources(sources, undefined, diffStatus);
  const sourceKind = example ? "example" as const : "official" as const;
  const notice = (example ? "Ini contoh simulasi. " : "") + readingNotice;
  const perspective = preview && !(preview instanceof Response) ? preview.perspectives[persona] : undefined;
  const fingerprint = createHash("sha256")
    .update(JSON.stringify({ sources: groundingSources, perspective, diffStatus, opponentFrbr, beforeVersion, afterVersion }))
    .digest("hex");
  const cacheArticleId = (beforeArticleRef || diffStatus || opponentFrbr)
    ? `${articleRef}::${diffStatus ?? "compare"}::${beforeArticleRef ?? ""}::${opponentFrbr ?? ""}`
    : articleRef;
  const db = getDb();

  if (db) {
    const rows = await db.select({ explanation: aiAnalyses.structuredExplanation }).from(aiAnalyses).where(and(
      eq(aiAnalyses.articleId, cacheArticleId), eq(aiAnalyses.persona, persona), eq(aiAnalyses.contextHash, fingerprint),
    )).catch(() => []);
    const row = rows[0]?.explanation;
    const cached = aiExplanationSchema.safeParse(row);
    if (cached.success && (row?.mode !== "fallback" || !process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim())) {
      const mode = row?.mode === "fallback" ? "fallback" : "cache";
      return workspaceJson<z.infer<typeof aiExplainResponseSchema>>({
        // Fallback rows may predate the current wording; always describe from the live sources.
        ...cached.data, ...(mode === "fallback" ? { summary } : {}), sourceKind, changes, risks, mode, notice: mode === "fallback" ? fallbackNotice + " " + notice : notice,
      });
    }
  }

  const compareContextLabel = afterVersion ?? opponentTitle ?? "versi pembanding";
  const priorContextLabel = beforeVersion ?? opponentTitle ?? "versi pembanding";
  const promptGuidance = diffStatus === "deleted"
    ? `Pasal ini tidak termuat / DIHAPUS pada ${compareContextLabel}. Ringkas ketentuan yang dihapus, jelaskan dampak penghapusannya bagi persona, ` +
      "watchOut dengan hal yang perlu diwaspadai, dan evidence dengan kutipan pendukung dari naskah sebelum dihapus."
    : diffStatus === "added"
      ? `Pasal ini DITAMBAHKAN pada versi yang sedang dibuka (belum ada pada ${priorContextLabel}). Ringkas ketentuan baru dan dampaknya bagi persona, ` +
        "watchOut dengan hal yang perlu diwaspadai, dan evidence dengan kutipan pendukung."
      : "Isi summary dengan inti teks atau perubahan yang terbukti, impact dengan dampak bagi persona, " +
        "watchOut dengan hal yang perlu diwaspadai, dan evidence dengan kutipan pendukung. " +
        "Jika hanya ada satu versi, jangan menyimpulkan ada perubahan.";

  const relocationGuidance = related.length
    ? " Sumber sisi after setelah sumber utama berasal dari peraturan perubahan yang sama (pasal sisipan dan ayat yang merujuknya). " +
      "Jika muatan pasal lama tidak ada lagi di pasal ini tetapi termuat di sumber tersebut, jelaskan bahwa ketentuannya dipindahkan atau dirumuskan ulang ke pasal itu " +
      "(sebutkan nomornya), bukan dihapus atau tidak lagi dipidana, dan jangan menyebut penghapusan tanpa menyebut pemindahannya."
    : "";
  const output = await generateGrounded(resultSchema, promptGuidance + relocationGuidance, groundingSources, { persona: personas[persona] },
    // NoObjectGenerated/503/JSON parse are transient: one retry inside the same 18 s budget.
    { timeoutMs: 18_000, attemptTimeoutMs: 12_000, maxRetries: 1 });
  const citations = output && checkedCitations(groundingSources, output.evidence);
  const structuredExplanation: CachedAiExplanation = output && citations
    ? { summary: output.summary, impact: output.impact, watchOut: output.watchOut, citations, mode: "ai" }
    : {
      mode: "fallback", summary,
      impact: perspective ?? "Penjelasan rinci dampaknya bagi " + personas[persona] +
        " belum tersedia saat ini. Bacalah kutipan pasal di atas dan cocokkan dengan naskah resmi.",
      watchOut: risks.map(({ message }) => message), citations: excerptCitations(sources),
    };
  if (db && (structuredExplanation.mode === "ai" || example && !process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim())) {
    await db.insert(aiAnalyses).values({ articleId: cacheArticleId, persona, contextHash: fingerprint, structuredExplanation })
      .onConflictDoUpdate({
        target: [aiAnalyses.articleId, aiAnalyses.persona],
        set: { contextHash: fingerprint, structuredExplanation, cachedAt: new Date() },
      }).catch(() => undefined);
  }

  const mode = structuredExplanation.mode ?? "fallback";
  return workspaceJson<z.infer<typeof aiExplainResponseSchema>>({
    ...structuredExplanation, sourceKind, changes, risks, mode,
    notice: mode === "fallback" ? fallbackNotice + " " + notice : notice,
  });
}
