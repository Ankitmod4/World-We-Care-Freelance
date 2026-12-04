/**
 * Minimal Open-Graph link preview fetcher. Server-only.
 *
 * A member chooses the URL and our server opens it, so it must never
 * be able to open anything the member couldn't reach themselves. Only
 * public addresses, checked at every redirect; a short timeout; and only
 * the first part of the page is read.
 */

import { lookup } from "node:dns";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";

export interface LinkPreview {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  siteName?: string;
}

/**
 * Every address that isn't the public internet: this machine, the
 * private network it sits in, and the cloud provider's metadata
 * service, which hands out credentials to anything that can reach it.
 */
const PRIVATE = new BlockList();
for (const [net, bits] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16],
  ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15],
  ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4],
] as const) PRIVATE.addSubnet(net, bits, "ipv4");

/** Public IPv6 is all inside 2000::/3. These two ranges in it wrap an IPv4 address. */
const PUBLIC_V6 = new BlockList();
PUBLIC_V6.addSubnet("2000::", 3, "ipv6");
const WRAPPED_V4 = new BlockList();
WRAPPED_V4.addSubnet("2002::", 16, "ipv6");
WRAPPED_V4.addSubnet("2001::", 23, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const kind = isIP(ip);
  if (kind === 4) return !PRIVATE.check(ip, "ipv4");
  return kind === 6 && PUBLIC_V6.check(ip, "ipv6") && !WRAPPED_V4.check(ip, "ipv6");
}

/**
 * The DNS answer is checked as the connection is made, and the
 * connection uses that same answer. Checking the name first and
 * connecting afterwards lets a hostile domain answer differently the
 * second time.
 */
const publicLookup: LookupFunction = (hostname, options, done) => {
  lookup(hostname, { ...options, all: true }, (err, found) => {
    if (err) return done(err, "", 4);
    const ok = found.filter((a) => isPublicAddress(a.address));
    if (!ok.length) return done(new Error("Not a public address"), "", 4);
    if (options.all) return done(null, ok);
    done(null, ok[0].address, ok[0].family);
  });
};

const TIMEOUT_MS = 4500;
const MAX_BYTES = 300_000;
const MAX_REDIRECTS = 3;

/** One request. Stops reading once there is enough of the page. */
function get(url: URL, signal: AbortSignal): Promise<{ status: number; location?: string; type: string; body: string }> {
  return new Promise((resolve, reject) => {
    const req = (url.protocol === "https:" ? https : http).get(
      url,
      {
        signal,
        lookup: publicLookup,
        agent: false,
        headers: { "User-Agent": "WorldWeCareBot/1.0 (+link-preview)", Accept: "text/html" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const type = res.headers["content-type"] ?? "";
        const chunks: Buffer[] = [];
        let size = 0;
        const finish = () => {
          resolve({ status, location: res.headers.location, type, body: Buffer.concat(chunks).toString("utf8") });
          res.destroy();
        };
        if ((status >= 300 && status < 400) || !type.includes("text/html")) return finish();
        res.on("data", (c: Buffer) => {
          chunks.push(c);
          size += c.length;
          if (size >= MAX_BYTES) finish();
        });
        res.on("end", finish);
        res.on("error", reject);
      },
    );
    req.on("error", reject);
  });
}

/** Follows redirects by hand, so each stop is checked like the first. */
async function fetchPage(start: URL) {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = start;
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    // Only the ports websites use.
    if (url.port || url.username) return null;
    // An address written out as numbers never reaches the lookup.
    const host = url.hostname.replace(/^\[|\]$/g, "");
    if (isIP(host) && !isPublicAddress(host)) return null;

    const res = await get(url, signal);
    if (res.status < 300 || res.status >= 400 || !res.location) return res;
    url = new URL(res.location, url);
  }
  return null;
}

function meta(html: string, key: string): string | undefined {
  const patterns = [
    new RegExp(`<meta[^>]+(?:property|name)=["']${key}["'][^>]+content=["']([^"']+)["']`, "i"),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${key}["']`, "i"),
  ];
  for (const p of patterns) {
    const m = html.match(p);
    if (m?.[1]) return decode(m[1].trim());
  }
  return undefined;
}

function decode(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

export async function fetchLinkPreview(rawUrl: string): Promise<LinkPreview | null> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }

  try {
    const page = await fetchPage(url);
    if (!page) return null;
    if (!page.type.includes("text/html")) return { url: url.toString() };
    const html = page.body.slice(0, MAX_BYTES);

    const title = meta(html, "og:title") ?? html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.trim();
    return {
      url: url.toString(),
      title: title ? decode(title) : undefined,
      description: meta(html, "og:description") ?? meta(html, "description"),
      image: meta(html, "og:image"),
      siteName: meta(html, "og:site_name") ?? url.hostname.replace(/^www\./, ""),
    };
  } catch {
    return null;
  }
}
