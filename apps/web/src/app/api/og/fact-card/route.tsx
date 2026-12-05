import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { diffArticleText } from "@juriscope/legal-engine";
import { ImageResponse } from "next/og";
import { resolveArticlePair } from "@/lib/workspace/article-source";
import { articleRefSchema } from "@/lib/workspace/contract";
import { workspaceError } from "@/lib/workspace/http";

export const runtime = "nodejs";

type Article = Exclude<Awaited<ReturnType<typeof resolveArticlePair>>, Response>["after"];

const lineClamp = { display: "-webkit-box", WebkitBoxOrient: "vertical", textOverflow: "ellipsis", overflow: "hidden" } as const;

function excerpt(text: string, start: number, limit: number) {
  const part = text.slice(start, start + limit);
  const end = start + part.length < text.length ? part.replace(/\s+\S*$/, "") + "…" : part;
  return (start ? "…" + end.replace(/^\S*\s+/, "") : end).trim();
}

function Version({ label, article, quote, width }: { label: string; article: Article; quote: string; width: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width, height: 380, padding: 24, border: "1px solid #dcdcdc", borderRadius: 14, background: "#ffffff" }}>
      <div style={{ display: "flex", flexDirection: "column", height: 88, flexShrink: 0, gap: 7 }}>
        <div style={{ color: "#555555", fontSize: 17 }}>{label}</div>
        <div style={{ ...lineClamp, fontSize: 18, lineHeight: 1.2, WebkitLineClamp: 2 }}>{article.title}</div>
      </div>
      <div style={{ ...lineClamp, fontSize: 24, lineHeight: 1.32, wordBreak: "break-word", WebkitLineClamp: 5 }}>{quote}</div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: "auto", color: "#555555", fontSize: 14, gap: 4, borderTop: "1px solid #e3e3e3", paddingTop: 9 }}>
        <div>{`Sumber resmi · ${article.label} · hal. ${article.page}`}</div>
        <div style={{ wordBreak: "break-all" }}>{article.sourceUrl}</div>
      </div>
    </div>
  );
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const ref = articleRefSchema.safeParse(params.get("ref"));
  const beforeRef = articleRefSchema.optional().safeParse(params.get("before") ?? undefined);
  if (!ref.success || !beforeRef.success || params.getAll("ref").length !== 1
    || params.getAll("before").length > 1 || [...params.keys()].some((key) => key !== "ref" && key !== "before")) {
    return workspaceError("invalid_request", 400);
  }

  try {
    const pair = await resolveArticlePair(ref.data, beforeRef.data);
    if (pair instanceof Response) return pair;
    const { after, before } = pair;
    const afterText = after.text.replace(/\s+/g, " ").trim();
    const beforeText = before?.text.replace(/\s+/g, " ").trim() ?? "";
    const changes = beforeText ? diffArticleText(beforeText, afterText) : [];
    const prefix = changes.length > 1 && changes[0].type === "equal" ? changes[0].value.length : 0;
    const start = Math.max(0, prefix - 55);
    const [newsreader, instrumentSans] = await Promise.all([
      readFile(join(process.cwd(), "src/lib/export/fonts/newsreader.ttf")),
      readFile(join(process.cwd(), "src/lib/export/fonts/instrument-sans.ttf")),
    ]);

    const image = new ImageResponse(
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 56, color: "#171717", background: "#f7f7f7", fontFamily: "Instrument Sans" }}>
        <div style={{ display: "flex", fontSize: 20, color: "#555555" }}>Juriscope · Kartu fakta</div>
        <div style={{ display: "flex", fontFamily: "Newsreader", fontSize: 65, lineHeight: 1.12, marginTop: 23, marginBottom: 27, letterSpacing: "-0.04em" }}>
          {after.label}
        </div>
        <div style={{ display: "flex", gap: 28 }}>
          {before && <Version label="Sebelum" article={before} quote={excerpt(beforeText, start, 255)} width={530} />}
          <Version
            label={before ? "Sesudah" : "Versi yang ditinjau"}
            article={after}
            quote={excerpt(afterText, start, before ? 255 : 430)}
            width={before ? 530 : 1088}
          />
        </div>
      </div>,
      {
        width: 1200,
        height: 630,
        fonts: [
          { name: "Newsreader", data: newsreader, weight: 400 },
          { name: "Instrument Sans", data: instrumentSans, weight: 400 },
        ],
        headers: {
          "Content-Disposition": 'attachment; filename="kartu-fakta-juriscope.png"',
          "Cache-Control": "no-store",
        },
      },
    );
    return new Response(await image.arrayBuffer(), { headers: image.headers });
  } catch {
    return workspaceError("internal_error", 500);
  }
}
