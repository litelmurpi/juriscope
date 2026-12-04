import { unstable_cache } from "next/cache";
import { getDocumentProxy } from "unpdf";

const officialHosts = new Set(["peraturan.go.id", "www.peraturan.go.id", "peraturan.bpk.go.id"]);
const maxPdfBytes = 4 * 1024 * 1024;
const maxTextLength = 180_000;
const maxPages = 120;
const articleHeading = /^Pasal\s+(\d{1,4}(?:\s*[A-Z])?)$/i;

type Article = { number: string; text: string; page: number };

function officialUrl(value: string, base?: string) {
  const url = URL.parse(value, base);
  if (!url || url.protocol !== "https:" || url.username || url.password || url.port || !officialHosts.has(url.hostname)) return null;
  const allowedPath = url.hostname === "peraturan.bpk.go.id"
    ? /^(?:\/details\/\d+\/[^/]+\/?|\/download\/\d+\/[^/]+\.pdf)$/i
    : /^(?:\/id\/[^/]+\/?|\/files\/[^/]+\.pdf)$/i;
  if (!allowedPath.test(url.pathname)) return null;
  url.hash = "";
  url.search = "";
  return url;
}

async function fetchOfficial(url: URL, signal: AbortSignal) {
  for (let redirects = 0; redirects <= 2; redirects++) {
    const response = await fetch(url, { redirect: "manual", cache: "no-store", signal });
    if (response.status < 300 || response.status >= 400) {
      if (!response.ok) throw Error("Naskah resmi tidak merespons");
      return response;
    }

    const redirect = response.headers.get("location");
    await response.body?.cancel();
    const target = redirect && officialUrl(redirect, url.href);
    if (!target) break;
    url = target;
  }
  throw Error("Tautan naskah resmi tidak valid");
}

async function readBounded(response: Response, max: number) {
  if (!response.body) return null;
  if (Number(response.headers.get("content-length")) > max) {
    await response.body.cancel();
    return null;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, size);
      size += value.length;
      if (size > max) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
}

function documentUrl(html: string, source: URL, path: string) {
  const links = new Map<string, URL>();
  for (const [, href] of html.matchAll(/\bhref\s*=\s*["']([^"']+)["']/gi)) {
    const link = officialUrl(href.replaceAll("&amp;", "&"), source.href);
    if (!link || !/\.pdf$/i.test(link.pathname)) continue;
    const filename = decodeURIComponent(link.pathname.split("/").at(-1) ?? "").replaceAll("+", " ").toLowerCase();
    if (!filename.startsWith("lampiran")) links.set(filename, link);
  }

  if (path.startsWith("akn/id/act/uud/1945/")) {
    const version = path.split("/").at(-1);
    const amendments = new Map([
      ["perubahan-1", "pertama"], ["perubahan-2", "kedua"],
      ["perubahan-3", "ketiga"], ["perubahan-4", "keempat"],
    ]);
    const amendment = amendments.get(version ?? "");
    const matches = [...links].filter(([name]) => amendment
      ? name.includes("perubahan " + amendment)
      : version === "original" && !name.includes("perubahan"));
    return matches.length === 1 ? matches[0][1] : null;
  }

  return links.size === 1 ? [...links.values()][0] : null;
}

function readArticles(pages: string[][]) {
  const articles: Article[] = [];
  const seen = new Set<string>();
  let current: Article | undefined;
  let explanation = false;
  const romanArticles = pages.some((lines) => lines.includes("Pasal I")) &&
    pages.some((lines) => lines.includes("Pasal II"));
  const numericArticles = pages.some((lines) => lines.includes("Pasal 2"));

  for (const [index, lines] of pages.entries()) {
    for (const line of lines) {
      if (line === "PENJELASAN") {
        explanation = true;
        break;
      }
      const heading = romanArticles ? /^Pasal\s+([IVXLCDM]+)$/.exec(line) : articleHeading.exec(line);
      const number = heading?.[1].replace(/\s/g, "").toUpperCase() ??
        (!romanArticles && numericArticles && !articles.length && line === "Pasal I" ? "1" : undefined);
      if (number) {
        current = undefined;
        if (!seen.has(number)) {
          seen.add(number);
          current = { number, text: "", page: index + 1 };
          articles.push(current);
        }
      } else if (/^BAB\s+[IVXLCDM]+\b|^Agar setiap orang mengetahui/i.test(line)) {
        current = undefined;
      } else if (current && line) {
        current.text += (current.text ? "\n" : "") + line;
      }
    }
    if (explanation) break;
  }
  return articles.filter((article) => article.text.length > 0);
}

async function readSource(sourceHref: string, path: string) {
  const source = officialUrl(sourceHref);
  if (!source) return { state: "unavailable" } as const;
  const signal = AbortSignal.timeout(7000);
  let pdfUrl = source;
  if (!/\.pdf$/i.test(source.pathname)) {
    const response = await fetchOfficial(source, signal);
    const html = await readBounded(response, 1_500_000);
    const found = html && documentUrl(html.toString("utf8"), source, path);
    if (!found) return { state: "unavailable" } as const;
    pdfUrl = found;
  }

  const response = await fetchOfficial(pdfUrl, signal);
  const file = await readBounded(response, maxPdfBytes);
  if (!file) return { state: "too-large", pdfUrl: pdfUrl.href } as const;
  if (file.subarray(0, 5).toString("ascii") !== "%PDF-") throw Error("Sumber tidak memberikan PDF");

  const pdf = await getDocumentProxy(new Uint8Array(file), { isEvalSupported: false });
  const pages: string[][] = [];
  let length = 0;

  try {
    for (let pageNumber = 1; pageNumber <= Math.min(pdf.numPages, maxPages); pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const { items } = await page.getTextContent();
      const lines = items.map((item) => "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "")
        .join("").split("\n").map((line) => line.trim().replace(/\s+/g, " "))
        .filter((line) => line && !/^SK\s+No\s+\d|^www\.[\w.-]+\.go\.id$|^-\s*\d+\s*-$|^Pasal\s+\d+[A-Z]?\s*[.\s…]+$/i.test(line));
      page.cleanup();
      length += lines.join("\n").length;
      if (length > maxTextLength) break;
      pages.push(lines);
    }

    const partial = pages.length < pdf.numPages;
    const articles = readArticles(pages);
    if (partial && !pages.some((lines) => lines.includes("PENJELASAN"))) articles.pop();
    if (articles.length) return { state: "ready", articles, partial, pdfUrl: pdfUrl.href } as const;

    const text = pages.map((lines) => lines.join("\n")).filter(Boolean).join("\n\n");
    if (text.length < 120) return { state: "unreadable", pdfUrl: pdfUrl.href } as const;
    return { state: "text", text, partial, pdfUrl: pdfUrl.href } as const;
  } finally {
    await pdf.destroy();
  }
}

const readCached = unstable_cache(readSource, ["official-regulation-reader-v2"], { revalidate: 86400 });

export async function readOfficialRegulation(source: string | null, path: string) {
  if (!source) return { state: "unavailable" } as const;
  try {
    return await readCached(source, path);
  } catch {
    return { state: "offline" } as const;
  }
}
