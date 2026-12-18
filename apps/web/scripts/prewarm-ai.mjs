const ARTICLE_REFS = ["umkm-4", "umkm-7", "ite-3", "ite-6", "kerja-5", "kerja-9"];
const PERSONAS = ["warga", "mahasiswa", "pekerja", "umkm"];

async function prewarmAiCache() {
  const baseUrl = new URL(process.argv[2] ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000");
  const localHosts = ["localhost", "127.0.0.1", "[::1]"];
  if (!localHosts.includes(baseUrl.hostname) && process.env.PREWARM_ALLOW_REMOTE !== "1") {
    throw new Error("Remote pre-warm requires PREWARM_ALLOW_REMOTE=1.");
  }

  const counts = { ai: 0, cache: 0, fallback: 0 };
  for (const articleRef of ARTICLE_REFS) {
    for (const persona of PERSONAS) {
      const response = await fetch(new URL("/api/ai/explain", baseUrl), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: baseUrl.origin,
        },
        body: JSON.stringify({ articleRef, persona }),
      });

      if (!response.ok) {
        throw new Error(`POST /api/ai/explain failed for ${articleRef} (${persona}): HTTP ${response.status}`);
      }

      const data = await response.json();
      const mode = data?.mode ?? "fallback";
      counts[mode] = (counts[mode] ?? 0) + 1;
      console.log(`[${mode}] ${articleRef} (${persona})`);
    }
  }

  console.log(`Pre-warm complete: ai=${counts.ai}, cache=${counts.cache}, fallback=${counts.fallback}`);
}

prewarmAiCache().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
