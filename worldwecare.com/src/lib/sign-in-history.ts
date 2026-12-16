/**
 * Settings → Security: the member's recent sign-ins and failed attempts,
 * read from UserActivity (SIGNED_IN / SIGN_IN_FAILED). The login route
 * stores the user agent and the address with each one (meta); older rows
 * have neither and show as "Unknown device".
 *
 * The address is shown partly masked: enough to tell "my home" from
 * "somewhere else", not a full address to copy.
 */
import type { NextRequest } from "next/server";
import { prisma } from "./db";
import { clientIp } from "./rate-limit";

const UA_MAX = 300;

/** What the login route stores with each attempt. */
export function signInMeta(request: NextRequest | Request): { userAgent: string | null; ip: string | null } {
  const ua = request.headers.get("user-agent")?.trim() || null;
  return { userAgent: ua ? ua.slice(0, UA_MAX) : null, ip: clientIp(request) };
}

export interface SignInEntry {
  id: string;
  /** ISO time. */
  at: string;
  /** false: a failed attempt (wrong password, or the account was blocked). */
  ok: boolean;
  /** The stored English line, e.g. "Wrong password." */
  detail: string;
  /** "Chrome on Windows", "iPhone app"… null when the attempt stored no user agent. */
  device: string | null;
  /** "203.0.113.•••" / "2001:db8:85a3:••••"; null when none was stored. */
  ip: string | null;
}

export async function listSignIns(userId: string, take = 20): Promise<SignInEntry[]> {
  const rows = await prisma.userActivity.findMany({
    where: { userId, type: { in: ["SIGNED_IN", "SIGN_IN_FAILED"] } },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(take, 1), 50),
    select: { id: true, type: true, message: true, meta: true, createdAt: true },
  });
  return rows.map((r) => {
    const meta = (r.meta && typeof r.meta === "object" && !Array.isArray(r.meta) ? r.meta : {}) as Record<string, unknown>;
    const ua = typeof meta.userAgent === "string" ? meta.userAgent : null;
    const ip = typeof meta.ip === "string" ? meta.ip : null;
    return {
      id: r.id,
      at: r.createdAt.toISOString(),
      ok: r.type === "SIGNED_IN",
      detail: r.message,
      device: ua ? describeUserAgent(ua) : null,
      ip: ip ? maskIp(ip) : null,
    };
  });
}

/** Keep the network part, hide the rest. */
export function maskIp(ip: string): string {
  const v4 = ip.replace(/^::ffff:/i, "");
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(v4)) {
    const parts = v4.split(".");
    return `${parts.slice(0, 3).join(".")}.•••`;
  }
  if (ip.includes(":")) {
    const groups = ip.split(":").filter(Boolean);
    return `${groups.slice(0, 3).join(":")}:••••`;
  }
  return "•••";
}

/** A short, human name for a user agent. Good enough to recognise a device, not a fingerprint. */
export function describeUserAgent(ua: string): string {
  const s = ua.toLowerCase();
  // The app: React Native's networking sends the platform's own client.
  if (s.startsWith("okhttp/")) return "Android app";
  if (s.includes("cfnetwork") && s.includes("darwin")) return "iPhone or iPad app";
  if (s.includes("expo") || s.includes("worldwecare")) return "World We Care app";

  const os = s.includes("iphone")
    ? "iPhone"
    : s.includes("ipad")
      ? "iPad"
      : s.includes("android")
        ? "Android"
        : s.includes("cros")
          ? "ChromeOS"
          : s.includes("windows")
            ? "Windows"
            : s.includes("mac os x") || s.includes("macintosh")
              ? "Mac"
              : s.includes("linux")
                ? "Linux"
                : null;
  const browser = s.includes("edg/") || s.includes("edga/") || s.includes("edgios/")
    ? "Edge"
    : s.includes("opr/") || s.includes("opera")
      ? "Opera"
      : s.includes("samsungbrowser/")
        ? "Samsung Internet"
        : s.includes("firefox/") || s.includes("fxios/")
          ? "Firefox"
          : s.includes("chrome/") || s.includes("crios/")
            ? "Chrome"
            : s.includes("safari/")
              ? "Safari"
              : s.startsWith("curl/") || s.startsWith("node") || s.includes("undici")
                ? "A script"
                : null;
  if (browser && os) return `${browser} on ${os}`;
  return browser ?? os ?? "Unknown device";
}
