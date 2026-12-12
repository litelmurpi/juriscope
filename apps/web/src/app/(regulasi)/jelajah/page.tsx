import type { Metadata } from "next";
import { getOptionalWorkspaceUser } from "@/app/(workspace)/_data";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { searchRegulations } from "@/lib/pasal-id";
import type { RegulationKindCode } from "@/lib/regulation-catalog";
import { normalizeRegulationQuery } from "@/lib/regulation-search";
import { JelajahView } from "./jelajah-view";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Jelajahi & Cari Regulasi | Juriscope",
  description:
    "Cari undang-undang dan peraturan Indonesia, pantau perubahan terbaru, baca ringkasan bahasa manusia, dan aktifkan notifikasi pembaruan.",
};

const VALID_KINDS = new Set<RegulationKindCode>(["uu", "pp", "perpres", "perppu", "permen", "perda"]);

export default async function JelajahPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[]; jenis?: string | string[] }>;
}) {
  const [user, params] = await Promise.all([
    getOptionalWorkspaceUser(),
    searchParams,
  ]);

  const rawQ = normalizeRegulationQuery(typeof params.q === "string" ? params.q : "");
  const initialSearch = rawQ.length >= 2 ? await searchRegulations(rawQ, 20) : null;

  const rawJenis = typeof params.jenis === "string" ? params.jenis.toLowerCase() : "";
  const initialKind =
    !rawQ && VALID_KINDS.has(rawJenis as RegulationKindCode)
      ? (rawJenis as RegulationKindCode)
      : null;

  return (
    <JuriscopePageFrame currentPage="/jelajah" isLoggedIn={Boolean(user)}>
      <JelajahView
        initialUser={user ? { id: user.id, name: user.name } : null}
        initialKind={initialKind}
        initialQuery={rawQ}
        initialSearch={initialSearch}
      />
    </JuriscopePageFrame>
  );
}
