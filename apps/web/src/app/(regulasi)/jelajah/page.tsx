import type { Metadata } from "next";
import { JuriscopePageFrame } from "@/components/juriscope-landing";
import { JelajahView } from "./jelajah-view";

export const metadata: Metadata = {
  title: "Jelajahi Regulasi | Juriscope",
  description:
    "Telusuri undang-undang dan peraturan Indonesia terbaru dengan ringkasan bahasa manusia, perbandingan pasal kata demi kata, dan rujukan dokumen resmi.",
};

export default function JelajahPage() {
  return (
    <JuriscopePageFrame currentPage="/jelajah">
      <JelajahView />
    </JuriscopePageFrame>
  );
}
