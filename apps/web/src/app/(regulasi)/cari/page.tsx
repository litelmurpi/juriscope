import { redirect } from "next/navigation";
import { normalizeRegulationQuery } from "@/lib/regulation-search";

export default async function SearchRedirectPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const query = normalizeRegulationQuery(typeof q === "string" ? q : "");

  if (query.length >= 2) {
    redirect(`/jelajah?${new URLSearchParams({ q: query })}`);
  }
  redirect("/jelajah");
}
