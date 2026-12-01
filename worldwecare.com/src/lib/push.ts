/**
 * Mobile push notifications through Expo's push service.
 *
 * Device tokens live in `DevicePushToken` (one row per installed app,
 * keyed by the Expo token). `sendPushToUsers` is called by the
 * in-app notification helpers right after the row is written, so a
 * push is always a mirror of a `UserNotification` — never the only
 * record of something.
 *
 * Best-effort by design: a slow or failing Expo API must never hold up
 * or break the request that produced the notification. Nothing here
 * throws. Tickets that come back `DeviceNotRegistered` (app removed,
 * token rotated) delete the token so we stop sending to it.
 *
 * Kill switch: platform setting `push.enabled` (default true).
 */

import { prisma } from "./db";
import { getSetting } from "./settings";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const CHUNK_SIZE = 100;
const TIMEOUT_MS = 5000;

/** `ExponentPushToken[...]` or `ExpoPushToken[...]`. */
const EXPO_TOKEN_RE = /^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_\-:.]{10,200}\]$/;

export const PUSH_PLATFORMS = ["ios", "android", "web"] as const;
export type PushPlatform = (typeof PUSH_PLATFORMS)[number];

export function isExpoPushToken(token: unknown): token is string {
  return typeof token === "string" && token.length <= 255 && EXPO_TOKEN_RE.test(token);
}

export interface PushPayload {
  title: string;
  body?: string | null;
  data?: { url?: string | null };
}

interface ExpoMessage {
  to: string;
  title: string;
  body?: string;
  data: { url: string | null };
  sound: "default";
  channelId: string;
  priority: "high";
}

interface ExpoTicket {
  status: "ok" | "error";
  id?: string;
  message?: string;
  details?: { error?: string };
}

export interface PushSendResult {
  /** Why nothing was attempted, when nothing was. */
  skipped?: "disabled" | "no-tokens";
  /** Messages posted to Expo. */
  attempted: number;
  ok: number;
  failed: number;
  /** Tokens removed because Expo reported DeviceNotRegistered. */
  removed: string[];
}

/** The Android channel the app creates at startup (see Mobile push.ts). */
export const ANDROID_CHANNEL_ID = "default";

/* ── tokens ─────────────────────────────────────────────────────── */

/**
 * Register a device for a member. Upsert by token: a token that was
 * signed in as someone else on the same phone moves to this member —
 * the previous person no longer gets pushes on a device they left.
 */
export async function registerPushToken(
  userId: string,
  token: string,
  platform: PushPlatform,
): Promise<void> {
  const now = new Date();
  await prisma.devicePushToken.upsert({
    where: { token },
    create: { userId, token, platform, lastSeenAt: now },
    update: { userId, platform, lastSeenAt: now },
  });
}

/** Remove one device for this member. Returns whether a row went. */
export async function unregisterPushToken(userId: string, token: string): Promise<boolean> {
  const r = await prisma.devicePushToken.deleteMany({ where: { userId, token } });
  return r.count > 0;
}

/** Remove every device for a member (account deleted / deactivated / banned). */
export async function removeAllPushTokens(userId: string): Promise<void> {
  await prisma.devicePushToken.deleteMany({ where: { userId } }).catch((err: unknown) => {
    console.warn("[push] token cleanup failed:", err);
  });
}

/* ── sending ────────────────────────────────────────────────────── */

/** Exported for tests: apply DeviceNotRegistered tickets to the token table. */
export async function pruneDeadTokens(
  messages: Pick<ExpoMessage, "to">[],
  tickets: ExpoTicket[],
): Promise<string[]> {
  const dead: string[] = [];
  tickets.forEach((t, i) => {
    const to = messages[i]?.to;
    if (to && t.status === "error" && t.details?.error === "DeviceNotRegistered") dead.push(to);
  });
  if (dead.length) {
    await prisma.devicePushToken
      .deleteMany({ where: { token: { in: dead } } })
      .catch((err: unknown) => console.warn("[push] prune failed:", err));
  }
  return dead;
}

/** Optional override for tests; defaults to global fetch. */
type Fetcher = (url: string, init: RequestInit) => Promise<Response>;

async function postChunk(
  messages: ExpoMessage[],
  fetcher: Fetcher,
): Promise<ExpoTicket[] | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetcher(EXPO_PUSH_URL, {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(messages),
      signal: ctrl.signal,
    });
    const json = (await res.json().catch(() => null)) as { data?: unknown } | null;
    if (!res.ok || !json || !Array.isArray(json.data)) {
      console.warn("[push] Expo send failed:", res.status);
      return null;
    }
    return json.data as ExpoTicket[];
  } catch (err) {
    console.warn("[push] Expo send error:", err instanceof Error ? err.message : err);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Push one notification to every registered device of these members.
 * Never throws. Inactive and banned accounts are skipped.
 */
export async function sendPushToUsers(
  userIds: string[],
  payload: PushPayload,
  opts: { fetcher?: Fetcher } = {},
): Promise<PushSendResult> {
  const result: PushSendResult = { attempted: 0, ok: 0, failed: 0, removed: [] };
  try {
    const unique = [...new Set(userIds)].filter(Boolean);
    if (!unique.length) return { ...result, skipped: "no-tokens" };

    const enabled = await getSetting<boolean>("push.enabled", true);
    if (enabled === false) return { ...result, skipped: "disabled" };

    const rows = await prisma.devicePushToken.findMany({
      where: { userId: { in: unique } },
      select: { token: true, userId: true },
    });
    if (!rows.length) return { ...result, skipped: "no-tokens" };

    // No relation on the token table, so check the owners separately:
    // a deactivated or banned account gets nothing even if a token
    // slipped through cleanup.
    const active = new Set(
      (
        await prisma.user.findMany({
          where: { id: { in: [...new Set(rows.map((r) => r.userId))] }, isActive: true, bannedAt: null },
          select: { id: true },
        })
      ).map((u) => u.id),
    );

    const title = payload.title.slice(0, 180);
    const body = payload.body ? payload.body.slice(0, 400) : undefined;
    const url = payload.data?.url ?? null;
    const messages: ExpoMessage[] = rows
      .filter((r) => active.has(r.userId))
      .map((r) => ({
        to: r.token,
        title,
        ...(body ? { body } : {}),
        data: { url },
        sound: "default",
        channelId: ANDROID_CHANNEL_ID,
        priority: "high",
      }));
    if (!messages.length) return { ...result, skipped: "no-tokens" };

    const fetcher: Fetcher = opts.fetcher ?? ((u, init) => fetch(u, init));
    for (let i = 0; i < messages.length; i += CHUNK_SIZE) {
      const chunk = messages.slice(i, i + CHUNK_SIZE);
      result.attempted += chunk.length;
      const tickets = await postChunk(chunk, fetcher);
      if (!tickets) {
        result.failed += chunk.length;
        continue;
      }
      for (const t of tickets) {
        if (t.status === "ok") result.ok += 1;
        else result.failed += 1;
      }
      result.removed.push(...(await pruneDeadTokens(chunk, tickets)));
    }
    if (process.env.NODE_ENV !== "production") {
      console.info(
        `[push] sent "${title}" → attempted ${result.attempted}, ok ${result.ok}, failed ${result.failed}, removed ${result.removed.length}`,
      );
    }
  } catch (err) {
    console.warn("[push] sendPushToUsers failed:", err);
  }
  return result;
}
