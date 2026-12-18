import { getOfficialDocument, lookupOfficialNodes } from "@/lib/official-document";
import { buildReaderManifest } from "@/lib/official-document/initial-document";
import { officialNodesQuery } from "@/lib/official-document/query";
import type { OfficialNode } from "@/lib/official-document/types";

export const runtime = "nodejs";
export const maxDuration = 120;

const failedStatus = {
  "no-source": 404, "scanned-needs-ocr": 422, "needs-ingestion": 422, "rate-limited": 429,
  "source-unreachable": 502, "not-pdf": 502, "parse-error": 502, timeout: 504,
};

function* chunks(nodes: OfficialNode[]): Generator<string> {
  yield "[";
  for (const [index, { children, ...node }] of nodes.entries()) {
    const opening = (index ? "," : "") + JSON.stringify(node).slice(0, -1) + ',"children":';
    for (let start = 0; start < opening.length; start += 32_768) yield opening.slice(start, start + 32_768);
    yield* chunks(children);
    yield "}";
  }
  yield "]";
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (params.get("view") === "outline") {
    const frbr = officialNodesQuery.shape.frbr.safeParse(params.get("frbr"));
    if (!frbr.success || params.has("ids")) return Response.json({ error: "invalid_query" }, { status: 400 });
    const result = await getOfficialDocument(frbr.data);
    return result.state === "ready"
      ? Response.json(buildReaderManifest(result))
      : Response.json(result, { status: failedStatus[result.reason] });
  }
  const parsed = officialNodesQuery.safeParse({ frbr: params.get("frbr"), ids: params.get("ids") });
  if (!parsed.success) return Response.json({ error: "invalid_query" }, { status: 400 });
  const result = await lookupOfficialNodes(parsed.data.frbr, [...new Set(parsed.data.ids)]);
  if (result.state === "failed") {
    return Response.json({ error: result.reason }, { status: failedStatus[result.reason] });
  }
  const nodes = chunks(result.nodes);
  const body = new ReadableStream<string>({
    start(controller) { controller.enqueue('{"nodes":'); },
    pull(controller) {
      const next = nodes.next();
      if (!next.done) controller.enqueue(next.value);
      else {
        controller.enqueue("}");
        controller.close();
      }
    },
  }).pipeThrough(new TextEncoderStream());
  return new Response(body, { headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": result.cacheable ? "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400" : "no-store",
  } });
}
