import { searchRegulations } from "@/lib/pasal-id";
import { normalizeRegulationQuery } from "@/lib/regulation-search";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const query = normalizeRegulationQuery(params.get("q") ?? "");
  const rawLimit = Number(params.get("limit") ?? "5");
  const limit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, Math.trunc(rawLimit))) : 5;

  return Response.json(await searchRegulations(query, limit), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
