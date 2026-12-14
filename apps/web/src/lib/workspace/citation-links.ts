import { toUnifiedPasalHref } from "../regulation-search";
import type { SourceCitation } from "./contract";

const PDF_OR_DOWNLOAD_HREF = /\.pdf(?:$|[?#])|\/download(?:\/|$|[?#])/i;

// Older saved chats may still point at PDF downloads; open Juriscope's web reader instead.
export function resolveWebCitationHref(source: SourceCitation): string {
  if (PDF_OR_DOWNLOAD_HREF.test(source.href) && /^\/?akn\//.test(source.unitId)) {
    return `/pasal/${source.unitId.replace(/^\/+/, "")}`;
  }
  return toUnifiedPasalHref(source.href);
}

export function formatInlineSourceLabel(source: SourceCitation): string {
  const label = source.label.replace(/\s*\(Teks Katalog Resmi\)\s*$/i, "").trim();
  if (label && !/^(sumber|source|tautan|link)(\s*\d+)?$/i.test(label)) {
    return label.length > 48 ? label.slice(0, 47).trimEnd() + "…" : label;
  }
  return URL.parse(source.href)?.hostname.replace(/^www\./, "") ?? source.label;
}
