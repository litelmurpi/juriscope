import { renderRdpuPdf } from "@/lib/export/rdpu-pdf";
import { workspaceError } from "@/lib/workspace/http";
import { GET as getRdpuData } from "../route";

export const runtime = "nodejs";

const ALLOWED_PARAMS = new Set([
  "target",
  "before",
  "comparisonId",
  "diffStatus",
  "opponentFrbr",
  "beforeVersion",
  "afterVersion",
]);

const SINGLE_VALUE_PARAMS = [
  "before",
  "comparisonId",
  "diffStatus",
  "opponentFrbr",
  "beforeVersion",
  "afterVersion",
] as const;

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  if (
    [...params.keys()].some((key) => !ALLOWED_PARAMS.has(key)) ||
    SINGLE_VALUE_PARAMS.some((key) => params.getAll(key).length > 1)
  ) {
    return workspaceError("invalid_request", 400);
  }

  try {
    const data = await getRdpuData(request);
    if (!data.ok) return data;
    const file = await renderRdpuPdf(await data.json());
    return new Response(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'attachment; filename="surat-masukan-juriscope.pdf"',
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return workspaceError("internal_error", 500);
  }
}
