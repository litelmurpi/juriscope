import { notFound, redirect } from "next/navigation";
import { regulationPath } from "@/lib/pasal-id";

export default async function LegacyRegulationRedirectPage({
  params,
  searchParams,
}: {
  params: Promise<{ frbr: string[] }>;
  searchParams: Promise<{ tab?: string | string[]; draft?: string | string[]; mode?: string | string[] }>;
}) {
  const [{ frbr }, query] = await Promise.all([params, searchParams]);
  const path = regulationPath(frbr.join("/"));
  if (!path) notFound();

  const nextParams = new URLSearchParams();
  nextParams.set("mode", "baca");
  if (typeof query.tab === "string" && query.tab.trim()) {
    nextParams.set("tab", query.tab.trim());
  }
  if (typeof query.draft === "string" && query.draft.trim()) {
    nextParams.set("draft", query.draft.trim());
  }

  redirect(`/pasal/${path}?${nextParams.toString()}`);
}
