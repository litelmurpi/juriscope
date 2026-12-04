import { searchRegulations } from "@/lib/pasal-id";
import { normalizeRegulationQuery } from "@/lib/regulation-search";

export async function GET(request: Request) {
  const query = normalizeRegulationQuery(new URL(request.url).searchParams.get("q") ?? "");
  return Response.json(await searchRegulations(query), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
