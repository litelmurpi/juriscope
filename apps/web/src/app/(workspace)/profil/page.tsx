import type { Metadata } from "next";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { ProfileView } from "@/components/workspace/profile-view";
import { getProfilePageData } from "../_data";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Profil saya | Juriscope",
};

function firstString(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}

export default async function ProfilePage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string | string[];
    q?: string | string[];
    jenis?: string | string[];
    aktivitas?: string | string[];
  }>;
}) {
  const params = await searchParams;
  const data = await getProfilePageData({
    tab: firstString(params.tab),
    q: firstString(params.q),
    kind: firstString(params.jenis),
    activityKind: firstString(params.aktivitas),
  });

  return (
    <JuriscopePageFrame currentPage="/profil" isLoggedIn>
      <div className="ws-embedded min-h-[calc(100dvh-68px)]">
        <ProfileView data={data} />
      </div>
    </JuriscopePageFrame>
  );
}
