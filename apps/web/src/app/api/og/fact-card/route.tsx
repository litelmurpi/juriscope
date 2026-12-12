import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { diffArticleText } from "@juriscope/legal-engine";
import { ImageResponse } from "next/og";
import { resolveArticleDiffContext } from "@/lib/workspace/article-source";
import { articleRefSchema, diffContextStatusSchema, frbrSchema } from "@/lib/workspace/contract";
import { workspaceError } from "@/lib/workspace/http";

export const runtime = "nodejs";

type Article = NonNullable<
  Exclude<Awaited<ReturnType<typeof resolveArticleDiffContext>>, Response>["after"]
>;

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

function EmptyVersion({ label, subtitle, message, width }: { label: string; subtitle: string; message: string; width: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width, height: 380, padding: 24, border: "1px dashed #c8c8c8", borderRadius: 14, background: "#fafafa" }}>
      <div style={{ display: "flex", flexDirection: "column", height: 88, flexShrink: 0, gap: 7 }}>
        <div style={{ color: "#555555", fontSize: 17 }}>{label}</div>
        <div style={{ ...lineClamp, fontSize: 18, lineHeight: 1.2, WebkitLineClamp: 2, color: "#444444" }}>{subtitle}</div>
      </div>
      <div style={{ fontSize: 22, lineHeight: 1.35, color: "#666666" }}>{message}</div>
    </div>
  );
}

const ALLOWED_FACT_CARD_PARAMS = new Set([
  "ref",
  "before",
  "diffStatus",
  "opponentFrbr",
  "beforeVersion",
  "afterVersion",
]);

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const ref = articleRefSchema.safeParse(params.get("ref"));
  const beforeRef = articleRefSchema.optional().safeParse(params.get("before") ?? undefined);
  const diffStatus = diffContextStatusSchema.optional().safeParse(params.get("diffStatus") ?? undefined);
  const opponentFrbr = frbrSchema.optional().safeParse(params.get("opponentFrbr") ?? undefined);
  const beforeVersion = params.get("beforeVersion")?.trim().slice(0, 120) || undefined;
  const afterVersion = params.get("afterVersion")?.trim().slice(0, 120) || undefined;
  if (
    !ref.success ||
    !beforeRef.success ||
    !diffStatus.success ||
    !opponentFrbr.success ||
    params.getAll("ref").length !== 1 ||
    params.getAll("before").length > 1 ||
    params.getAll("diffStatus").length > 1 ||
    params.getAll("opponentFrbr").length > 1 ||
    params.getAll("beforeVersion").length > 1 ||
    params.getAll("afterVersion").length > 1 ||
    [...params.keys()].some((key) => !ALLOWED_FACT_CARD_PARAMS.has(key))
  ) {
    return workspaceError("invalid_request", 400);
  }

  try {
    const pair = await resolveArticleDiffContext(
      ref.data,
      beforeRef.data,
      diffStatus.data,
      opponentFrbr.data,
    );
    if (pair instanceof Response) return pair;
    const { after, before, opponentMeta } = pair;
    const headingLabel = after?.label ?? before?.label ?? "Pasal";
    const afterText = after?.text.replace(/\s+/g, " ").trim() ?? "";
    const beforeText = before?.text.replace(/\s+/g, " ").trim() ?? "";
    const changes = beforeText && afterText ? diffArticleText(beforeText, afterText) : [];
    const prefix = changes.length > 1 && changes[0].type === "equal" ? changes[0].value.length : 0;
    const start = Math.max(0, prefix - 55);
    const [newsreader, instrumentSans] = await Promise.all([
      readFile(join(process.cwd(), "src/lib/export/fonts/newsreader.ttf")),
      readFile(join(process.cwd(), "src/lib/export/fonts/instrument-sans.ttf")),
    ]);

    const showAddedEmptyBefore = diffStatus.data === "added" && !before && !!after;
    const showDeletedEmptyAfter = diffStatus.data === "deleted" && !!before && !after;
    const isTwoColumn = Boolean(before || showAddedEmptyBefore || showDeletedEmptyAfter);

    const image = new ImageResponse(
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: 56, color: "#171717", background: "#f7f7f7", fontFamily: "Instrument Sans" }}>
        <div style={{ display: "flex", fontSize: 20, color: "#555555" }}>Juriscope · Kartu fakta</div>
        <div style={{ display: "flex", fontFamily: "Newsreader", fontSize: 65, lineHeight: 1.12, marginTop: 23, marginBottom: 27, letterSpacing: "-0.04em" }}>
          {headingLabel}
        </div>
        <div style={{ display: "flex", gap: 28 }}>
          {before && (
            <Version
              label={showDeletedEmptyAfter ? "Sebelum (Dihapus)" : "Sebelum"}
              article={before}
              quote={excerpt(beforeText, showDeletedEmptyAfter ? 0 : start, 255)}
              width={530}
            />
          )}
          {showAddedEmptyBefore && (
            <EmptyVersion
              label="Versi pembanding"
              subtitle={beforeVersion ?? opponentMeta?.title ?? "Versi pembanding"}
              message="Belum termuat pada versi pembanding (pasal ditambahkan)."
              width={530}
            />
          )}
          {after && (
            <Version
              label={isTwoColumn ? (showAddedEmptyBefore ? "Sesudah (Baru)" : "Sesudah") : "Versi yang ditinjau"}
              article={after}
              quote={excerpt(afterText, start, isTwoColumn ? 255 : 430)}
              width={isTwoColumn ? 530 : 1088}
            />
          )}
          {showDeletedEmptyAfter && (
            <EmptyVersion
              label="Sesudah"
              subtitle={afterVersion ?? opponentMeta?.title ?? "Versi pembanding"}
              message="Pasal ini tidak termuat / dihapus pada versi pembanding."
              width={530}
            />
          )}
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
