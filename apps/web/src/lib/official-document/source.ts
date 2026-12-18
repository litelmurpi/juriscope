import { lookup } from "node:dns/promises";
import type { LookupAddress } from "node:dns";
import { Agent, request } from "node:https";
import type { IncomingMessage } from "node:http";
import { BlockList } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import type { OfficialDocument, OfficialDocumentResult } from "./types";

const DNS_CACHE_TTL_MS = 60_000;
const DNS_CACHE_MAX_ENTRIES = 128;
const dnsCache = new Map<string, { addresses: LookupAddress[]; expires: number }>();

type Failure = Extract<OfficialDocumentResult, { state: "failed" }>;
type Role = OfficialDocument["sources"][number]["role"];

export class SourceFailure extends Error {
  readonly reason: Failure["reason"];
  readonly url: string | null;
  constructor(reason: Failure["reason"], url: string | null, detail: string) {
    super(detail);
    this.reason = reason;
    this.url = url;
  }
}

function officialUrl(value: string, base?: URL) {
  // URL normalizes an explicit :443 to an empty port, so also inspect the authority.
  const authority = /^(?:https:)?\/\/([^/?#]*)/i.exec(value.trim())?.[1];
  const url = URL.parse(value, base?.href);
  if (!url || /[\\\x00-\x1f\x7f]/.test(value) || url.protocol !== "https:" || url.username || url.password || url.port ||
      (/^[a-z][a-z0-9+.-]*:/i.test(value.trim()) && !authority) ||
      authority?.includes(":") || authority?.includes("@") || !(
        ["peraturan.go.id", "www.peraturan.go.id", "peraturan.bpk.go.id", "jdihn.go.id"].includes(url.hostname) ||
        /^jdih(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+\.go\.id$/.test(url.hostname)
      )) return null;
  url.hash = "";
  return url;
}

const blocked = new BlockList();
for (const [network, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) blocked.addSubnet(network, prefix, "ipv4");
for (const [network, prefix] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) blocked.addSubnet(network, prefix, "ipv6");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");

async function resolvePublicAddresses(url: URL, signal: AbortSignal): Promise<LookupAddress[]> {
  const host = url.hostname.toLowerCase();
  const cached = dnsCache.get(host);
  if (cached) {
    dnsCache.delete(host);
    if (cached.expires > Date.now()) {
      dnsCache.set(host, cached);
      return cached.addresses;
    }
  }

  const addresses = await new Promise<LookupAddress[]>((resolve, reject) => {
    const abort = () => reject(signal.reason);
    signal.addEventListener("abort", abort, { once: true });
    lookup(url.hostname, { all: true }).then(resolve, reject).finally(() => signal.removeEventListener("abort", abort));
  });
  if (!addresses.length || addresses.some(({ address, family }) =>
    family === 4 ? blocked.check(address, "ipv4") :
      !publicV6.check(address, "ipv6") || blocked.check(address, "ipv6"))) {
    throw new SourceFailure("source-unreachable", url.href, "DNS sumber tidak mengarah ke alamat publik.");
  }

  dnsCache.set(host, { addresses, expires: Date.now() + DNS_CACHE_TTL_MS });
  while (dnsCache.size > DNS_CACHE_MAX_ENTRIES) {
    const oldest = dnsCache.keys().next().value;
    if (!oldest) break;
    dnsCache.delete(oldest);
  }
  return addresses;
}

async function get(url: URL, signal: AbortSignal, agent?: Agent) {
  signal.throwIfAborted();
  const addresses = await resolvePublicAddresses(url, signal);
  signal.throwIfAborted();
  // Keep the original hostname for Host, SNI and TLS verification, but connect only to the checked IP.
  const pinned = addresses.find(({ family }) => family === 4) ?? addresses[0];
  return new Promise<IncomingMessage>((resolve, reject) => {
    const req = request(url, {
      agent: agent ?? false, family: pinned.family, signal,
      lookup: (_host, _options, callback) => callback(null, pinned.address, pinned.family),
      headers: { "user-agent": "Mozilla/5.0 (compatible; Juriscope Official Document Reader)" },
    }, (response) => {
      clearTimeout(connectionTimer);
      resolve(response);
    });
    const connectionTimer = setTimeout(() => req.destroy(new Error("ETIMEDOUT menunggu header sumber")), 16_000);
    req.once("error", (error) => { clearTimeout(connectionTimer); reject(error); });
    req.end();
  });
}

export async function openOfficial(url: URL, signal: AbortSignal, agent?: Agent) {
  for (let redirects = 0; redirects <= 4; redirects++) {
    let response: IncomingMessage | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        response = await get(url, signal, agent);
      } catch (error) {
        if (error instanceof SourceFailure) throw error;
        if (attempt === 0 && !signal.aborted) continue;
        const message = error instanceof Error ? error.message : "Koneksi sumber gagal.";
        const timeout = signal.aborted || (error instanceof Error && error.name === "AbortError") || message.includes("ETIMEDOUT");
        throw new SourceFailure(timeout ? "timeout" : "source-unreachable", url.href, message);
      }
      if (response.statusCode !== 429 || attempt === 1) break;
      const wait = Number(response.headers["retry-after"] ?? 1);
      response.destroy();
      if (!Number.isFinite(wait) || wait > 3) break;
      await delay(Math.max(wait, 0.5) * 1000, undefined, { signal });
    }
    if (!response) break;
    const status = response.statusCode ?? 0;
    if (status >= 200 && status < 300) return { response, url };
    response.destroy();
    if (![301, 302, 303, 307, 308].includes(status)) {
      throw new SourceFailure(status === 429 ? "rate-limited" : "source-unreachable", url.href, "HTTP " + status);
    }
    const target = response.headers.location && officialUrl(response.headers.location, url);
    if (!target) break;
    url = target;
  }
  throw new SourceFailure("source-unreachable", url.href, "Pengalihan sumber tidak valid atau terlalu banyak.");
}

function linkRole(description: string): Role {
  if (/lampiran|\b(?:lmp|lamp)\b/i.test(description)) return "attachment";
  if (/penjelasan|pjl(?=\.pdf\b|\b)/i.test(description)) return "elucidation";
  if (/batang tubuh|bt(?=\.pdf\b)|\bbt\b/i.test(description)) return "body";
  return "combined";
}

export function pdfLinks(html: string, source: URL, frbr: string) {
  const links = new Map<string, { url: URL; role: Role; filename: string }>();
  for (const [tag, element] of html.matchAll(/<(a|iframe|embed|object)\b[^>]*>/gi)) {
    const href = /\s(?:href|src|data)\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!href) continue;
    const url = officialUrl(href.replace(/&amp;|&#38;|&#x26;/gi, "&"), source);
    if (!url) continue;
    // The BPK detail page also links to previews and unrelated constitutional judgments.
    if (url.hostname === "peraturan.bpk.go.id" && !/^\/download\//i.test(url.pathname)) continue;
    const decode = (value: string) => {
      try { return decodeURIComponent(value).replaceAll("+", " "); } catch { return value; }
    };
    const filename = decode(url.pathname.split("/").at(-1) ?? "");
    if (/^(?:abstrak|abstract|ringkasan|naskah[\s_-]+akademik)\b/i.test(filename)) continue;
    const description = decode(url.pathname + url.search);
    const ojkDownload = url.hostname === "jdih.ojk.go.id" && /^\/Web\/ViewPeraturan\/DownloadDokumen\//i.test(url.pathname);
    if (!ojkDownload && !/\sdownload(?:\s|=|>)/i.test(tag) &&
        !/\.pdf(?:$|[?&])|\/download(?:\/|\?)|\/unduh(?:\/|\?)/i.test(description)) continue;
    if (element.toLowerCase() === "a" && /\.(?:png|jpe?g|zip|docx?)(?:$|[?&])/i.test(description)) continue;
    links.set(url.href, { url, role: linkRole(filename + " " + url.search.replace(/_/g, " ")), filename });
  }

  let candidates = [...links.values()];
  if (frbr.startsWith("akn/id/act/uud/1945/")) {
    const version = frbr.split("/").at(-1);
    const orders = ["pertama", "kedua", "ketiga", "keempat"];
    const order = version?.startsWith("perubahan-") ? orders[Number(version.slice(10)) - 1] : undefined;
    candidates = candidates.filter(({ filename }) => order
      ? filename.toLowerCase().includes("perubahan " + order)
      : version === "original" && !/perubahan/i.test(filename));
  }
  return candidates;
}

export function officialSourceUrl(value: string): string | null {
  return officialUrl(value)?.href ?? null;
}

export function isOfficialSourceUrl(value: string): boolean {
  return officialUrl(value) !== null;
}

export function validateSource(value: string) {
  const url = officialUrl(value);
  if (!url) throw new SourceFailure("source-unreachable", value, "Sumber harus berupa URL HTTPS domain pemerintah.");
  return url;
}
