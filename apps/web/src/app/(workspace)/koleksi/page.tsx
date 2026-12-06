import type { Metadata } from "next";
import { CollectionView } from "@/components/workspace/collection-view";
import { WorkspaceShell } from "@/components/workspace/workspace-shell";
import { getCollectionPageData } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Koleksi saya | Juriscope",
};

export default async function CollectionPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; jenis?: string | string[] }>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q : undefined;
  const kind = typeof params.jenis === "string" ? params.jenis : undefined;
  const data = await getCollectionPageData({ q, kind });

  return (
    <WorkspaceShell activeNav="collection" headerLabel="Koleksi saya" user={data.user}>
      <CollectionView data={data} />
    </WorkspaceShell>
  );
}
