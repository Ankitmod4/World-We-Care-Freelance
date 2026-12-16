/**
 * Live broadcasts. Anyone can go live.
 *
 * One person publishes from their browser over WHIP; everyone else
 * watches the same stream over HLS. That asymmetry is the whole
 * design: a publisher is one identified account holding a revocable
 * grant, and a viewer is an anonymous request for a file.
 *
 * FOUR RULES THAT ARE NOT OBVIOUS FROM THE TYPES:
 *
 *  1. THE SLUG IS AN ADDRESS, NOT A PASSWORD. It is in the URL bar,
 *     in browser history, and in every link anyone pastes. Publishing
 *     is authorised by a grant the app issues to the owner; the slug
 *     only says which stream you mean.
 *
 *  2. VIEWERS OF A PUBLIC STREAM CARRY NOTHING. There is no way to
 *     mint a token per anonymous viewer, so reading is authorised by
 *     the stream's own visibility and status. This is the one place
 *     the auth hook says yes without a token, and it is why
 *     UNLISTED still has to be unguessable.
 *
 *  3. LIMITS ARE COPIED AT CREATE TIME. `maxDurationMin` is snapshotted
 *     onto the row, so an admin tightening the cap never cuts off a
 *     broadcast already in progress.
 *
 *  4. ENDING ALWAYS FINISHES. Same as sessions: every remote call is
 *     best-effort and the database write is not. A stream the app
 *     believes is live is one whose grant still works.
 */

import type { CavalrySection, VerificationKind } from "@prisma/client";
import { ruleAllows, whyRuleBlocks } from "./broadcast-rules";
import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { prisma } from "./db";
import { gateFor, hidesSensitive, viewerPref, type ContentGate, type ViewerPref } from "./sensitive";
import type { Prisma } from "@prisma/client";
import {
  disableRecording,
  enableRecording,
  getMediamtxConfig,
  hlsUrl,
  isConfigured,
  kickPath,
  listRecordingSegments,
  playbackUrl,
  recordingDeleteAfter,
  syncDefaultRecordingRetention,
  whipUrl,
  type MediamtxConfig,
} from "./mediamtx";

/** A grant outlives the cap by this much, so an auto-end is ours to make. */
const GRANT_GRACE_MIN = 10;

/* ── addressing ──────────────────────────────────────────────── */

/**
 * The MediaMTX path for a broadcast.
 *
 * `live-` in the name, not just the prefix, so the auth hook can tell
 * a broadcast from a session path by shape alone before it touches
 * the database.
 */
export function pathForStream(c: MediamtxConfig, slug: string): string {
  return `${c.pathPrefix}live-${slug}`;
}

const SLUG_RE = /^[a-f0-9]{32}$/;

/** Pull the slug back out of a path, or null if it isn't a broadcast. */
export function parseStreamPath(c: MediamtxConfig, path: string): string | null {
  const prefix = `${c.pathPrefix}live-`;
  if (!path.startsWith(prefix)) return null;
  const slug = path.slice(prefix.length);
  return SLUG_RE.test(slug) ? slug : null;
}

function newSlug(): string {
  // 128 bits. Not a credential (rule 1), but an UNLISTED stream is
  // only as private as its address is hard to guess.
  return randomBytes(16).toString("hex");
}

/* ── shapes ──────────────────────────────────────────────────── */

export interface StreamCard {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  status: "IDLE" | "LIVE" | "ENDED";
  visibility: "PUBLIC" | "UNLISTED";
  ownerUserId: string | null;
  ownerName: string;
  ownerAvatar: string | null;
  startedAt: string | null;
  endedAt: string | null;
  viewerCount: number;
  viewerPeak: number;
  isMine: boolean;
  recording: boolean;
  /** The owner asked for a recording (or the site records everything). `recording` is whether one is running. */
  recordingEnabled: boolean;
  /// Null only for broadcasts created before categories existed —
  /// createStream() has required one ever since.
  category: StreamCategory | null;
  /**
   * The owner's approved verifications, for the "Verified responder" /
   * "Verified organisation" badge. Empty when there are none.
   */
  ownerVerified: VerificationKind[];
  /** Content warning (lib/sensitive): may show injury, violence or death. */
  sensitive: boolean;
  /** A moderator set the warning; the owner can't remove it. */
  sensitiveLocked: boolean;
  /** NONE as normal; WARN behind "Sensitive content: tap to view"; SIGN_IN signed out (members are 18+): don't play it. */
  contentGate: ContentGate;
}

export interface StreamCategory {
  id: string;
  name: string;
  slug: string;
  emoji: string | null;
  color: string | null;
  /** Set for the Cavalry categories (Rescue, First Responders). */
  section: CavalrySection | null;
  /** Shown above the player. */
  safetyNotice: string | null;
  /** Donations go only to verified responders or organisations. */
  donationsVerifiedOnly: boolean;
}

export interface BroadcastTicket {
  streamId: string;
  slug: string;
  token: string;
  expiresAt: string;
  publishUrl: string;
  /** So the owner can see what viewers see. */
  watchUrl: string;
  maxHeight: number;
  maxDurationMin: number;
  recording: boolean;
}

const CARD_SELECT = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  status: true,
  visibility: true,
  ownerUserId: true,
  ownerNameSnapshot: true,
  ownerAvatarSnapshot: true,
  startedAt: true,
  endedAt: true,
  viewerCount: true,
  viewerPeak: true,
  recordingStartedAt: true,
  recordingEnabled: true,
  sensitive: true,
  sensitiveLocked: true,
  category: {
    select: {
      id: true,
      name: true,
      slug: true,
      emoji: true,
      color: true,
      section: true,
      safetyNotice: true,
      donationsVerifiedOnly: true,
    },
  },
} as const;

type CardRow = {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  status: "IDLE" | "LIVE" | "ENDED";
  visibility: "PUBLIC" | "UNLISTED";
  ownerUserId: string | null;
  ownerNameSnapshot: string;
  ownerAvatarSnapshot: string | null;
  startedAt: Date | null;
  endedAt: Date | null;
  viewerCount: number;
  viewerPeak: number;
  recordingStartedAt: Date | null;
  recordingEnabled: boolean;
  sensitive: boolean;
  sensitiveLocked: boolean;
  category: StreamCategory | null;
};

type Badges = Map<string, VerificationKind[]>;

/** One query for every owner's approved verifications. */
async function ownerBadges(rows: { ownerUserId: string | null }[]): Promise<Badges> {
  const ids = [...new Set(rows.map((r) => r.ownerUserId).filter((v): v is string => !!v))];
  const out: Badges = new Map();
  if (!ids.length) return out;
  const found = await prisma.verificationApplication.findMany({
    where: { userId: { in: ids }, status: "APPROVED" },
    select: { userId: true, kind: true },
  });
  for (const f of found) {
    const list = out.get(f.userId) ?? [];
    list.push(f.kind);
    out.set(f.userId, list);
  }
  return out;
}

function toCard(r: CardRow, viewerId?: string | null, badges?: Badges, pref?: ViewerPref): StreamCard {
  const isMine = !!viewerId && r.ownerUserId === viewerId;
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    summary: r.summary,
    status: r.status,
    visibility: r.visibility,
    ownerUserId: r.ownerUserId,
    ownerName: r.ownerNameSnapshot,
    ownerAvatar: r.ownerAvatarSnapshot,
    startedAt: r.startedAt?.toISOString() ?? null,
    endedAt: r.endedAt?.toISOString() ?? null,
    viewerCount: r.viewerCount,
    viewerPeak: r.viewerPeak,
    isMine,
    recording: !!r.recordingStartedAt,
    recordingEnabled: r.recordingEnabled,
    category: r.category,
    ownerVerified: (r.ownerUserId && badges?.get(r.ownerUserId)) || [],
    sensitive: r.sensitive,
    sensitiveLocked: r.sensitiveLocked,
    // No viewer passed (owner-only paths) → treat as a member with the default.
    contentGate: gateFor(r.sensitive, pref === undefined && !viewerId ? "WARN" : pref, isMine),
  };
}

/* ── reading ─────────────────────────────────────────────────── */

/** What's on right now. Public only — unlisted needs the link. */
export async function listLive(opts: {
  viewerId?: string | null;
  countryId?: string | null;
  categoryId?: string | null;
  take?: number;
} = {}): Promise<StreamCard[]> {
  const pref = await viewerPref(opts.viewerId);
  const rows = await prisma.liveStream.findMany({
    where: {
      visibility: "PUBLIC",
      status: "LIVE",
      ...(opts.countryId ? { countryId: opts.countryId } : {}),
      ...(opts.categoryId ? { categoryId: opts.categoryId } : {}),
      // "Don't show sensitive content": left out, except their own.
      ...(hidesSensitive(pref) ? { OR: [{ sensitive: false }, { ownerUserId: opts.viewerId ?? "" }] } : {}),
    },
    orderBy: [{ viewerCount: "desc" }, { startedAt: "desc" }],
    take: Math.min(60, Math.max(1, opts.take ?? 30)),
    select: CARD_SELECT,
  });
  const badges = await ownerBadges(rows);
  return rows.map((r) => toCard(r, opts.viewerId, badges, pref));
}

/** One category's row on the "Everything" view of the live page. */
export interface LiveSection {
  /** null: streams with no category, or one that is switched off. */
  categoryId: string | null;
  /** How many are live in it for this viewer — can be more than `streams`. */
  total: number;
  /** The busiest few, busiest first. */
  streams: StreamCard[];
}

/**
 * What's on, a row per category — the "Everything" view.
 *
 * One flat list of the busiest 30 hid every small category the moment
 * a big one got busy. Here each category with someone live gets its
 * own busiest `per`, so a single stream in a quiet category still
 * shows. `categoryIds` is the order to show them in (the admin's);
 * anything live outside those goes in one last row.
 */
export async function listLiveSections(opts: {
  viewerId?: string | null;
  countryId?: string | null;
  categoryIds: string[];
  per?: number;
}): Promise<LiveSection[]> {
  const pref = await viewerPref(opts.viewerId);
  const per = Math.min(12, Math.max(1, opts.per ?? 8));
  // The same predicate as listLive(), so a row never shows something
  // the category's own list would hide.
  const base = {
    visibility: "PUBLIC" as const,
    status: "LIVE" as const,
    ...(opts.countryId ? { countryId: opts.countryId } : {}),
    ...(hidesSensitive(pref) ? { OR: [{ sensitive: false }, { ownerUserId: opts.viewerId ?? "" }] } : {}),
  };
  const counts = await prisma.liveStream.groupBy({ by: ["categoryId"], where: base, _count: { _all: true } });
  const known = new Set(opts.categoryIds);
  const totalBy = new Map<string, number>();
  let otherTotal = 0;
  for (const row of counts) {
    if (row.categoryId && known.has(row.categoryId)) totalBy.set(row.categoryId, row._count._all);
    else otherTotal += row._count._all;
  }

  const order = [{ viewerCount: "desc" as const }, { startedAt: "desc" as const }];
  const wanted = opts.categoryIds.filter((id) => (totalBy.get(id) ?? 0) > 0);
  // One small query per busy category, in parallel: a category list is
  // a dozen at most, and "the top N of each" is not something one
  // findMany can say.
  const [rowsBy, otherRows] = await Promise.all([
    Promise.all(
      wanted.map((categoryId) =>
        prisma.liveStream.findMany({ where: { ...base, categoryId }, orderBy: order, take: per, select: CARD_SELECT }),
      ),
    ),
    otherTotal > 0
      ? prisma.liveStream.findMany({
          where: { AND: [base, { OR: [{ categoryId: null }, { categoryId: { notIn: opts.categoryIds } }] }] },
          orderBy: order,
          take: per,
          select: CARD_SELECT,
        })
      : Promise.resolve([]),
  ]);

  const badges = await ownerBadges([...rowsBy.flat(), ...otherRows]);
  const card = (r: (typeof otherRows)[number]) => toCard(r, opts.viewerId, badges, pref);
  const sections: LiveSection[] = wanted.map((categoryId, i) => ({
    categoryId,
    total: totalBy.get(categoryId) ?? 0,
    streams: rowsBy[i].map(card),
  }));
  if (otherRows.length) sections.push({ categoryId: null, total: otherTotal, streams: otherRows.map(card) });
  return sections;
}

/** Everything one member owns, live or not. */
export async function listMine(userId: string): Promise<StreamCard[]> {
  const rows = await prisma.liveStream.findMany({
    where: { ownerUserId: userId },
    orderBy: { createdAt: "desc" },
    take: 50,
    select: CARD_SELECT,
  });
  const badges = await ownerBadges(rows);
  return rows.map((r) => toCard(r, userId, badges));
}

/**
 * One stream by slug.
 *
 * Visibility is NOT checked here — an unlisted stream is meant to be
 * reachable by anyone holding the link, which is the whole point of
 * unlisted. What it does refuse is a stream nobody should see at all.
 */
export async function getBySlug(
  slug: string,
  viewerId?: string | null,
): Promise<StreamCard | null> {
  const r = await prisma.liveStream.findUnique({ where: { slug }, select: CARD_SELECT });
  return r ? toCard(r, viewerId, await ownerBadges([r]), await viewerPref(viewerId)) : null;
}

/* ── creating ────────────────────────────────────────────────── */

export interface CreateInput {
  userId: string;
  title: string;
  /// Required. Typed non-optional so a caller that forgets it fails to
  /// compile rather than silently creating an uncategorised stream.
  categoryId: string;
  summary?: string | null;
  visibility?: "PUBLIC" | "UNLISTED";
  countryId?: string | null;
  /** Content warning. Omitted → the category's default (First Responders starts ticked). */
  sensitive?: boolean;
}

/**
 * Why a member can't go live, in words they can act on — or null.
 *
 * Returned rather than thrown so the create page can grey the button
 * out and say why, instead of letting someone fill in a form and then
 * be told no.
 */
export async function whyNotAllowed(userId: string): Promise<string | null> {
  const c = await getMediamtxConfig();
  if (!isConfigured(c)) return "Live streaming isn't switched on yet.";

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { canStream: true, isActive: true, bannedAt: true, emailVerifiedAt: true },
  });
  if (!user) return "We couldn't find your account.";
  if (!user.isActive || user.bannedAt) return "Your account can't go live.";
  if (!user.canStream) return "Going live has been turned off for your account.";
  if (c.requireEmailVerified && !user.emailVerifiedAt) {
    return "Verify your email address first — check your inbox for the link.";
  }

  // Only LIVE counts. A stream that was created and never started is
  // an abandoned setup, not a broadcast, and blocking someone because
  // of one is how a failed first attempt locks them out for six hours.
  let live = await prisma.liveStream.count({
    where: { ownerUserId: userId, status: "LIVE" },
  });

  if (live >= c.maxConcurrentPerUser) {
    // Before telling someone no, make sure the thing blocking them is
    // real. A broadcast whose publisher vanished still says LIVE here.
    await reconcileStuck(userId).catch(() => undefined);
    live = await prisma.liveStream.count({
      where: { ownerUserId: userId, status: "LIVE" },
    });
  }

  if (live >= c.maxConcurrentPerUser) {
    return c.maxConcurrentPerUser === 1
      ? "You're already broadcasting. End that stream first — you can do it from its card below."
      : `You can broadcast ${c.maxConcurrentPerUser} streams at once, and you're at the limit.`;
  }
  return null;
}

export async function createStream(input: CreateInput): Promise<StreamCard> {
  const blocked = await whyNotAllowed(input.userId);
  if (blocked) throw new Error(blocked);

  const title = input.title.trim();
  if (!title) throw new Error("Give your stream a title.");
  if (title.length > 200) throw new Error("Keep the title under 200 characters.");

  // Category is required, and checked against the table rather than
  // trusted from the client — a stale or retired id from a cached
  // picker would otherwise become a broadcast nobody can find by
  // browsing, or a foreign-key error the streamer can't act on.
  const categoryId = String(input.categoryId ?? "").trim();
  if (!categoryId) throw new Error("Choose a category so people can find your stream.");
  const category = await prisma.liveCategory.findFirst({
    where: { id: categoryId, isActive: true },
    select: { id: true, broadcastRule: true, sensitiveDefault: true, section: true },
  });
  if (!category) throw new Error("That category isn't available any more — pick another.");
  // Some categories (First Responders) are for verified members only.
  const ruleBlock = await whyRuleBlocks(input.userId, category.broadcastRule);
  if (ruleBlock) throw new Error(ruleBlock);
  // Going live in Cavalry needs the participation policy, once.
  if (category.section) {
    const { requireCavalryPolicy } = await import("./cavalry-policy");
    await requireCavalryPolicy(input.userId);
  }

  const c = await getMediamtxConfig();
  const owner = await prisma.user.findUnique({
    where: { id: input.userId },
    select: { id: true, displayName: true, avatarUrl: true, countryId: true },
  });
  if (!owner) throw new Error("We couldn't find your account.");

  // Setting up a new stream abandons any previous setup that never
  // started. Otherwise every failed attempt leaves a ghost on the
  // member's list that they have no reason to understand.
  const idle = await prisma.liveStream.findMany({
    where: { ownerUserId: owner.id, status: "IDLE" },
    select: { id: true },
    take: 20,
  });
  // A teacher prepares class broadcasts ahead: those are kept.
  const keep = await classStreamIdsStillNeeded(idle.map((a) => a.id));
  const abandoned = idle.filter((a) => !keep.has(a.id));
  for (const a of abandoned) {
    await endStream(a.id, "STALE", "Replaced by a newer stream.").catch(() => undefined);
  }

  const row = await prisma.liveStream.create({
    data: {
      slug: newSlug(),
      title,
      summary: input.summary?.trim()?.slice(0, 400) || null,
      visibility: input.visibility ?? c.defaultVisibility,
      ownerUserId: owner.id,
      ownerNameSnapshot: owner.displayName,
      ownerAvatarSnapshot: owner.avatarUrl,
      countryId: input.countryId ?? owner.countryId ?? null,
      categoryId: category.id,
      // Rule 3: the cap this stream lives under is decided now.
      maxDurationMin: c.maxDurationMin,
      recordingEnabled: c.autoRecord,
      sensitive: input.sensitive ?? category.sensitiveDefault,
    },
    select: CARD_SELECT,
  });
  return toCard(row, input.userId, await ownerBadges([row]));
}

/* ── going live ──────────────────────────────────────────────── */

/**
 * Mint the owner's publish ticket and mark the stream live.
 *
 * One grant per stream, replaced on every call rather than added to —
 * a refresh must not leave a working token behind.
 */
export async function startBroadcast(
  slug: string,
  userId: string,
): Promise<BroadcastTicket> {
  const c = await getMediamtxConfig();
  if (!isConfigured(c)) throw new Error("Live streaming isn't switched on yet.");

  const s = await prisma.liveStream.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      status: true,
      ownerUserId: true,
      maxDurationMin: true,
      recordingEnabled: true,
      recordingStartedAt: true,
    },
  });
  if (!s) throw new Error("That stream doesn't exist.");
  if (s.ownerUserId !== userId) throw new Error("This isn't your stream.");
  if (s.status === "ENDED") throw new Error("That stream has already ended.");

  const blocked = await whyNotAllowedToResume(userId, s.id);
  if (blocked) throw new Error(blocked);

  const expiresAt = new Date(Date.now() + (s.maxDurationMin + GRANT_GRACE_MIN) * 60_000);
  const token = randomBytes(32).toString("hex");

  await prisma.liveStreamGrant.upsert({
    where: { streamId_userId: { streamId: s.id, userId } },
    create: { token, streamId: s.id, userId, expiresAt },
    update: { token, expiresAt, revokedAt: null, useCount: 0, lastUsedAt: null },
  });

  // NOT set to LIVE here. Handing out a ticket is an intention to
  // broadcast, not a broadcast — and the browser's WHIP handshake can
  // still fail on CORS, a firewall, a codec or a withdrawn camera
  // permission. A stream marked LIVE on intent and then abandoned
  // sits on the Live page with a LIVE badge and a black player,
  // holding its owner's only slot. `confirmLive` below is what
  // actually flips it, and only after MediaMTX says a publisher
  // arrived.

  const path = pathForStream(c, s.slug);
  let recording = !!s.recordingStartedAt;
  // A class records only when the class was marked recorded, which is what
  // asks its learners (or their parents) to agree (PDF 4.4).
  if (s.recordingEnabled && !recording && !(await classRecordingRefused(s.id))) {
    recording = await startRecording(s.id, path);
  }

  return {
    streamId: s.id,
    slug: s.slug,
    token,
    expiresAt: expiresAt.toISOString(),
    publishUrl: whipUrl(c, path),
    watchUrl: await watchUrlFor(c, { id: s.id, slug: s.slug, maxDurationMin: s.maxDurationMin }),
    maxHeight: c.maxHeight,
    maxDurationMin: s.maxDurationMin,
    recording,
  };
}

/**
 * The publisher says it connected. Check, then mark the stream live.
 *
 * Deliberately not "the browser told us so": the browser is the one
 * component that cannot be trusted about this, and it is also the one
 * most likely to be wrong — a WHIP POST can return 201 and then carry
 * no media. MediaMTX knows whether a path has a publisher, so that is
 * who is asked.
 *
 * Returns false rather than throwing when the publisher isn't there
 * yet; the caller retries for a few seconds, because MediaMTX takes a
 * moment to register a new source.
 */
export async function confirmLive(slug: string, userId: string): Promise<PublisherCheck> {
  const c = await getMediamtxConfig();
  const s = await prisma.liveStream.findUnique({
    where: { slug },
    select: { id: true, slug: true, status: true, ownerUserId: true, startedAt: true },
  });
  if (!s) throw new Error("That stream doesn't exist.");
  if (s.ownerUserId !== userId) throw new Error("This isn't your stream.");
  if (s.status === "ENDED") throw new Error("That stream has already ended.");
  if (!isConfigured(c)) return { live: false };

  const check = await inspectPublisher(c, s.slug);
  if (!check.live) return check;

  if (s.status !== "LIVE") {
    await prisma.liveStream.update({
      where: { id: s.id },
      data: { status: "LIVE", startedAt: s.startedAt ?? new Date() },
    });
  }
  return check;
}

/* ── what actually arrived ────────────────────────────────────────
 *
 * MediaMTX returns the codecs of every track on a path, and this used
 * to ignore them: it checked `ready` and `source` and marked the
 * stream LIVE. That is how a browser publishing VP8 — which MediaMTX
 * accepts and then cannot put into HLS — produced a LIVE badge over a
 * black player with working sound, for every viewer, with nothing
 * anywhere reporting a problem.
 *
 * A broadcast nobody can watch is not live.
 */

/** Video codecs MediaMTX can actually package into HLS. */
const HLS_VIDEO = /^(h264|h265|avc|hevc)$/;

const normalise = (track: string) => track.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Is this track a video track at all? */
const isVideo = (track: string) =>
  /^(h264|h265|avc|hevc|vp8|vp9|av1|mjpeg|m1v|m2v|mpeg[124]video)$/.test(normalise(track));

export interface PublisherCheck {
  live: boolean;
  /** Shown to the broadcaster when `live` is false. */
  problem?: string;
  tracks?: string[];
}

async function inspectPublisher(c: MediamtxConfig, slug: string): Promise<PublisherCheck> {
  const { getPath } = await import("./mediamtx");
  let p;
  try {
    p = await getPath(c, pathForStream(c, slug));
  } catch {
    // Unreachable is NOT "no publisher" — see reconcileStuck.
    throw new Error("unreachable");
  }

  if (!p?.ready || !p.source) return { live: false };

  const tracks = p.tracks ?? [];
  const video = tracks.filter(isVideo);

  if (video.length === 0) {
    return {
      live: false,
      tracks,
      problem:
        "The streaming server is receiving your audio but no video. " +
        "Check that the right camera is selected and that it isn't blocked or in use by another app.",
    };
  }

  const playable = video.some((t) => HLS_VIDEO.test(normalise(t)));
  if (!playable) {
    return {
      live: false,
      tracks,
      problem:
        `Your browser is sending ${video.join(", ")} video, which viewers can't play. ` +
        "Broadcasts have to be H.264. Chrome, Edge and Safari support it — if you're on Firefox " +
        "or a Linux build of Chromium, try one of those instead.",
    };
  }

  return { live: true, tracks };
}

/**
 * Does MediaMTX currently have a publisher on this stream's path?
 *
 * Deliberately does NOT look at codecs — `inspectPublisher` does that.
 * This one answers "is anyone still connected", which is what
 * `reconcileStuck` needs: a broadcast sending an unplayable codec is
 * broken, not abandoned, and ending it out from under its owner while
 * they are still talking would be the wrong repair.
 */
async function hasPublisher(c: MediamtxConfig, slug: string): Promise<boolean> {
  try {
    const { getPath } = await import("./mediamtx");
    const p = await getPath(c, pathForStream(c, slug));
    // `ready` means the path has a source and tracks. A path that
    // exists because a reader asked for it is not a broadcast.
    return !!p?.ready && !!p.source;
  } catch {
    // Unreachable is NOT "no publisher" — see reconcileStuck.
    throw new Error("unreachable");
  }
}

/**
 * End streams that say LIVE but have no publisher.
 *
 * The one rule that matters here: an unreachable MediaMTX must never
 * end anybody's broadcast. "I can't tell" and "nobody is streaming"
 * look identical from here, and acting on the first as if it were the
 * second would cut off a live broadcast every time the media server
 * hiccups.
 */
export async function reconcileStuck(userId?: string): Promise<number> {
  const c = await getMediamtxConfig();
  if (!isConfigured(c)) return 0;

  const open = await prisma.liveStream.findMany({
    where: { status: "LIVE", ...(userId ? { ownerUserId: userId } : {}) },
    select: { id: true, slug: true, startedAt: true },
    take: 100,
  });

  let ended = 0;
  for (const s of open) {
    // Give a just-started broadcast a moment to register before
    // deciding it isn't there.
    const age = Date.now() - (s.startedAt?.getTime() ?? 0);
    if (s.startedAt && age < 60_000) continue;

    let publishing: boolean;
    try {
      publishing = await hasPublisher(c, s.slug);
    } catch {
      continue; // can't tell — leave it alone
    }
    if (publishing) continue;

    await endStream(s.id, "STALE", "The broadcast stopped without being ended.")
      .then(() => { ended += 1; })
      .catch(() => undefined);
  }
  return ended;
}

/** The subset of the checks that still apply to a stream already created. */
async function whyNotAllowedToResume(userId: string, streamId: string): Promise<string | null> {
  const c = await getMediamtxConfig();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { canStream: true, isActive: true, bannedAt: true, emailVerifiedAt: true },
  });
  if (!user) return "We couldn't find your account.";
  if (!user.isActive || user.bannedAt) return "Your account can't go live.";
  if (!user.canStream) return "Going live has been turned off for your account.";
  if (c.requireEmailVerified && !user.emailVerifiedAt) {
    return "Verify your email address first — check your inbox for the link.";
  }
  // Concurrency is about NEW streams, not resuming this one. The
  // category rule still applies: a verification suspended since the
  // stream was set up must stop the next go-live.
  const stream = await prisma.liveStream.findUnique({
    where: { id: streamId },
    select: { category: { select: { broadcastRule: true } } },
  });
  if (stream?.category) return whyRuleBlocks(userId, stream.category.broadcastRule);
  return null;
}

/* ── recording ───────────────────────────────────────────────── */

/** All-or-nothing, same rule as sessions: never half-record. */
async function startRecording(streamId: string, path: string): Promise<boolean> {
  const c = await getMediamtxConfig();
  if (!isConfigured(c)) return false;
  try {
    await enableRecording(c, path, {
      deleteAfter: recordingDeleteAfter(c.recordingRetentionDays),
    });
  } catch {
    await disableRecording(c, path).catch(() => undefined);
    return false;
  }
  await prisma.liveStream.update({
    where: { id: streamId },
    data: { recordingStartedAt: new Date(), recordingStoppedAt: null },
  });
  return true;
}

async function stopRecording(streamId: string, path: string): Promise<void> {
  const c = await getMediamtxConfig();
  if (isConfigured(c)) await disableRecording(c, path).catch(() => undefined);
  // recordingStoppedAt only moves when a recording was running (see endStream).
  await prisma.liveStream
    .updateMany({
      where: { id: streamId, recordingStartedAt: { not: null } },
      data: { recordingStartedAt: null, recordingStoppedAt: new Date() },
    })
    .catch(() => undefined);
}

/** The owner turns recording on or off mid-broadcast. */
export async function setRecording(
  slug: string,
  userId: string,
  wanted: boolean,
): Promise<{ recording: boolean }> {
  const c = await getMediamtxConfig();
  const s = await prisma.liveStream.findUnique({
    where: { slug },
    select: { id: true, slug: true, ownerUserId: true, status: true },
  });
  if (!s) throw new Error("That stream doesn't exist.");
  if (s.ownerUserId !== userId) throw new Error("This isn't your stream.");
  if (s.status === "ENDED") throw new Error("That stream has already ended.");

  const path = pathForStream(c, s.slug);
  if (!wanted) {
    await stopRecording(s.id, path);
    await prisma.liveStream.update({ where: { id: s.id }, data: { recordingEnabled: false } });
    return { recording: false };
  }
  const refused = await classRecordingRefused(s.id);
  if (refused) throw new Error(refused);
  await prisma.liveStream.update({ where: { id: s.id }, data: { recordingEnabled: true } });
  return { recording: await startRecording(s.id, path) };
}

/* ── viewers ─────────────────────────────────────────────────── */

/*
 * Process memory for the three things below that must not need a
 * schema change or a cron: view de-duplication, "who is watching now"
 * presence, and the sweep throttle. Kept on globalThis so Next's dev
 * reloads and per-route module copies share one instance. It is
 * per-process: behind several Node instances each keeps its own (a
 * view may then be counted once per instance, presence is split).
 */
interface LiveMemory {
  /** "<slug>:<userId>" → last counted view (ms). */
  views: Map<string, number>;
  /** slug → (userId → last /viewers poll, ms). */
  presence: Map<string, Map<string, number>>;
  lastSweep: number;
}
const g = globalThis as typeof globalThis & { __wwcLiveMemory?: LiveMemory };
const memory: LiveMemory = (g.__wwcLiveMemory ??= { views: new Map(), presence: new Map(), lastSweep: 0 });

/** A member counts as watching while they've polled /viewers this recently (web polls every 10 s, the app every 15 s). */
const PRESENCE_MS = 35_000;
/** One counted view per member per stream per window. */
const VIEW_DEDUPE_MS = 30 * 60_000;

function notePresence(slug: string, userId: string): void {
  let m = memory.presence.get(slug);
  if (!m) {
    m = new Map();
    memory.presence.set(slug, m);
  }
  m.set(userId, Date.now());
}

function presenceCount(slug: string): number {
  const m = memory.presence.get(slug);
  if (!m) return 0;
  const cutoff = Date.now() - PRESENCE_MS;
  for (const [id, at] of m) if (at < cutoff) m.delete(id);
  if (m.size === 0) memory.presence.delete(slug);
  return m.size;
}

/**
 * How many people are watching.
 *
 * Viewers watch over HLS, and MediaMTX cannot count HLS viewers: with
 * `hlsAlwaysRemux: yes` a path has exactly one HLS reader — the muxer
 * itself (`type: "hlsMuxer"`) — from the moment the publisher connects,
 * whether nobody or a thousand people are watching. HLS is plain HTTP
 * with no per-viewer session. So `path.readers.length`, which this used
 * to return, read 1 for every live stream.
 *
 * The count is now: signed-in members who polled /viewers in the last
 * 35 s (the watch page polls every 10 s, the app every 15 s; the owner is not
 * counted), plus any non-HLS readers MediaMTX reports (WebRTC/WHEP
 * sessions, which are real). Each member adds at most one, so it is
 * still not a number a viewer can invent; watching needs an account,
 * so nobody is missed for being signed out. Failing to reach MediaMTX
 * only drops the non-HLS part.
 */
export async function refreshViewerCount(slug: string, viewerId?: string | null): Promise<number | null> {
  const s = await prisma.liveStream.findUnique({
    where: { slug },
    select: { id: true, slug: true, status: true, viewerPeak: true, ownerUserId: true },
  });
  if (!s || s.status !== "LIVE") return null;
  if (viewerId && viewerId !== s.ownerUserId) notePresence(s.slug, viewerId);

  let direct = 0;
  const c = await getMediamtxConfig();
  if (isConfigured(c)) {
    try {
      const { getPath } = await import("./mediamtx");
      const p = await getPath(c, pathForStream(c, s.slug));
      direct = (p?.readers ?? []).filter((r) => r.type !== "hlsMuxer").length;
    } catch {
      /* unreachable — presence still counts */
    }
  }
  const count = presenceCount(s.slug) + direct;
  await prisma.liveStream
    .update({
      where: { id: s.id },
      data: { viewerCount: count, viewerPeak: Math.max(s.viewerPeak, count) },
    })
    .catch(() => undefined);
  return count;
}

/**
 * One more member opened the stream — the web watch page, or the app
 * fetching GET /api/user/live/[slug]. Counted once per member per
 * stream per 30 minutes, so reloads and refetches don't inflate it.
 * Fire and forget.
 */
export async function noteView(slug: string, viewerId: string): Promise<void> {
  const key = `${slug}:${viewerId}`;
  const now = Date.now();
  const last = memory.views.get(key);
  if (last !== undefined && now - last < VIEW_DEDUPE_MS) return;
  memory.views.set(key, now);
  if (memory.views.size > 20_000) {
    for (const [k, at] of memory.views) if (now - at >= VIEW_DEDUPE_MS) memory.views.delete(k);
  }
  await prisma.liveStream
    .update({ where: { slug }, data: { viewCount: { increment: 1 } } })
    .catch(() => undefined);
}

/* ── ending ──────────────────────────────────────────────────── */

/**
 * Why this broadcast may not be recorded, or null. A broadcast linked to a
 * class that wasn't marked "recorded" may not: its learners were never
 * asked to agree. (Marking it is only possible before the class starts.)
 */
async function classRecordingRefused(streamId: string): Promise<string | null> {
  const cls = await prisma.courseSession.findFirst({
    where: { liveStreamId: streamId, status: { not: "CANCELLED" } },
    orderBy: { startsAt: "desc" },
    select: { recorded: true },
  });
  if (!cls || cls.recorded) return null;
  return "This broadcast is a class that wasn't marked as recorded, so its learners haven't agreed to a recording. Mark the class as recorded before it starts.";
}

/**
 * Broadcasts linked to a class that hasn't finished yet (scheduled, and
 * not more than six hours past its end). The clean-ups that end
 * unstarted broadcasts must leave these alone: a teacher sets up the
 * day before, and the class's Start button and students' link need it.
 */
async function classStreamIdsStillNeeded(ids: string[]): Promise<Set<string>> {
  if (!ids.length) return new Set();
  const sessions = await prisma.courseSession.findMany({
    where: { liveStreamId: { in: ids }, status: "SCHEDULED" },
    select: { liveStreamId: true, startsAt: true, durationMin: true },
  });
  const now = Date.now();
  return new Set(
    sessions
      .filter((s) => s.startsAt.getTime() + s.durationMin * 60_000 + 6 * 3600_000 > now)
      .map((s) => s.liveStreamId as string),
  );
}

/**
 * Rule 4: always finishes. Resolves to whether the media server confirmed
 * the broadcaster was cut off (null when there was nothing to ask), so an
 * admin who pulls a broadcast is told when it may still be reaching viewers.
 */
export async function endStream(
  streamId: string,
  endedBy: "OWNER" | "ADMIN" | "LIMIT" | "STALE",
  reason?: string,
): Promise<{ kicked: boolean | null }> {
  const s = await prisma.liveStream.findUnique({
    where: { id: streamId },
    select: { id: true, slug: true, status: true, recordingStartedAt: true, ownerUserId: true, title: true },
  });
  if (!s) throw new Error("That stream doesn't exist.");
  if (s.status === "ENDED") return { kicked: null }; // idempotent

  let kicked: boolean | null = null;
  const c = await getMediamtxConfig();
  if (isConfigured(c)) {
    const path = pathForStream(c, s.slug);
    const [, k] = await Promise.all([
      disableRecording(c, path).catch(() => undefined),
      kickPath(c, path).then(() => true).catch(() => false),
    ]);
    kicked = k;
  }

  // Revoke before marking: if the process dies between the two, the
  // key is already dead.
  await prisma.liveStreamGrant.updateMany({
    where: { streamId: s.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  await prisma.liveStream.update({
    where: { id: s.id },
    data: {
      status: "ENDED",
      endedAt: new Date(),
      endedBy,
      endReason: reason?.slice(0, 2000) ?? null,
      viewerCount: 0,
      recordingStartedAt: null,
      // Only stamped when a recording was actually running, so
      // recordingStoppedAt means "a recording exists up to here".
      ...(s.recordingStartedAt ? { recordingStoppedAt: new Date() } : {}),
    },
  });
  // The team took it off air: the broadcaster hears why (PDF 7.8).
  if (endedBy === "ADMIN" && s.ownerUserId) {
    const { createUserNotification } = await import("./notifications");
    await createUserNotification({
      userId: s.ownerUserId,
      type: "SYSTEM",
      title: `Your broadcast "${s.title.slice(0, 60)}" was taken off air`,
      body: reason ? `Reason: ${reason.slice(0, 300)}` : "Our team ended it.",
      actionUrl: "/live/mine",
    }).catch(() => undefined);
  }
  return { kicked };
}

/**
 * Take a broadcast's recording away from everyone (PDF 7.8, "remove
 * prohibited broadcasts"). The playback hook refuses it from then on; the
 * files go with the media server's own retention.
 */
export async function withdrawRecording(streamId: string): Promise<boolean> {
  const n = await prisma.liveStream.updateMany({
    where: { id: streamId, recordingDeletedAt: null },
    data: { recordingDeletedAt: new Date() },
  });
  return n.count > 0;
}

export async function endBySlug(
  slug: string,
  userId: string,
): Promise<void> {
  const s = await prisma.liveStream.findUnique({
    where: { slug },
    select: { id: true, ownerUserId: true },
  });
  if (!s) throw new Error("That stream doesn't exist.");
  if (s.ownerUserId !== userId) throw new Error("This isn't your stream.");
  await endStream(s.id, "OWNER");
}

/**
 * End broadcasts that have run past their own cap, and idle ones
 * nobody ever started.
 *
 * The cap comes from the row, not from settings, so a stream ends at
 * the limit it was created under.
 */
export async function sweepStreams(): Promise<{ ended: number }> {
  const live = await prisma.liveStream.findMany({
    where: { status: "LIVE" },
    select: { id: true, startedAt: true, maxDurationMin: true },
    take: 200,
  });
  let ended = 0;
  for (const s of live) {
    if (!s.startedAt) continue;
    const over = Date.now() - s.startedAt.getTime() > s.maxDurationMin * 60_000;
    if (!over) continue;
    await endStream(s.id, "LIMIT", `Reached the ${s.maxDurationMin} minute limit.`)
      .then(() => { ended += 1; })
      .catch(() => undefined);
  }

  // Broadcasts whose publisher went away without ending the stream.
  ended += await reconcileStuck().catch(() => 0);

  // Created, never started, and long abandoned. Not a class broadcast
  // set up ahead of its class: that one waits for the class.
  const idleOld = await prisma.liveStream.findMany({
    where: { status: "IDLE", createdAt: { lt: new Date(Date.now() - 6 * 3600_000) } },
    select: { id: true },
    take: 200,
  });
  const keep = await classStreamIdsStillNeeded(idleOld.map((s) => s.id));
  const stale = idleOld.filter((s) => !keep.has(s.id));
  for (const s of stale) {
    await endStream(s.id, "STALE").then(() => { ended += 1; }).catch(() => undefined);
  }

  // Retention. MediaMTX deletes recorded segments by itself
  // (`recordDeleteAfter` = retention days, set when recording starts).
  // Mirror that on the row — "set by the retention sweep so the row
  // survives the media" — so the app stops offering a recording that
  // is gone. Uses the current retention setting; 0 = forever.
  const c = await getMediamtxConfig();
  if (c.recordingRetentionDays > 0) {
    await prisma.liveStream
      .updateMany({
        where: {
          status: "ENDED",
          recordingDeletedAt: null,
          recordingStoppedAt: { not: null, lt: new Date(Date.now() - c.recordingRetentionDays * 86_400_000) },
        },
        data: { recordingDeletedAt: new Date() },
      })
      .catch(() => undefined);
  }
  // Ended streams' files are deleted by the server-wide default, so
  // keep it equal to the setting (and restore it after a MediaMTX restart).
  if (isConfigured(c)) {
    await syncDefaultRecordingRetention(c, recordingDeleteAfter(c.recordingRetentionDays)).catch(() => undefined);
  }
  return { ended };
}

const SWEEP_EVERY_MS = 60_000;

/**
 * Run sweepStreams() at most once a minute without a cron: called
 * fire-and-forget from the busiest live reads (the browse list and the
 * watch API). Never throws and never delays the caller. With no
 * traffic nothing runs — but then nobody is watching either, and the
 * next request catches up.
 */
export function maybeSweepStreams(): void {
  const now = Date.now();
  if (now - memory.lastSweep < SWEEP_EVERY_MS) return;
  memory.lastSweep = now;
  void sweepStreams().catch((err: unknown) => console.warn("[live] sweep failed", err));
}

/**
 * The sweep on a timer, started with the server (instrumentation-node.ts).
 * Page visits alone aren't enough: a broadcaster talking to an audience that
 * only polls /viewers never triggers maybeSweepStreams, so the time limit
 * and the stale-stream clean-up would wait for someone to open Live.
 */
export function startLiveSweeper(): void {
  const gl = globalThis as unknown as { __wwcLiveSweeper?: ReturnType<typeof setInterval> };
  if (gl.__wwcLiveSweeper) return;
  gl.__wwcLiveSweeper = setInterval(maybeSweepStreams, SWEEP_EVERY_MS);
  gl.__wwcLiveSweeper.unref();
}

/* ── recordings (member playback) ────────────────────────────── */

/** How long a signed playback link works. */
const PLAYBACK_TTL_MS = 6 * 3600_000;

function playbackKey(): string {
  // Derived, never the session secret itself (same rule as session.ts).
  return `${process.env.USER_SESSION_SECRET ?? "dev-user-fallback-do-not-use-in-production"}:live-playback-v1`;
}

function signPlayback(slug: string, exp: number): string {
  return createHmac("sha256", playbackKey()).update(`${slug}.${exp}`).digest("base64url");
}

/** Checks the `wwc=<exp>.<sig>` parameter of a playback request's query string. */
export function verifyPlaybackToken(slug: string, query: string): boolean {
  const raw = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query).get("wwc") ?? "";
  const dot = raw.indexOf(".");
  if (dot <= 0) return false;
  const exp = Number(raw.slice(0, dot));
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const given = Buffer.from(raw.slice(dot + 1));
  const want = Buffer.from(signPlayback(slug, exp));
  return given.length === want.length && timingSafeEqual(given, want);
}

/* ── class broadcasts: a signed live address ─────────────────────
 *
 * A broadcast linked to a course session is for the course's teacher
 * and enrolled students (course-access.ts, classStreamRefusal). The app
 * only hands its HLS address to them, and the address itself carries
 * `wwc=<exp>.<sig>`: the auth hook refuses a `read` of a class broadcast
 * without it, so a copied link stops working when it expires. MediaMTX
 * copies the query onto the sub-playlists it lists, so the player
 * needs nothing else. Signed separately from playback links ("watch"),
 * so one can't stand in for the other.
 */

function signWatch(slug: string, exp: number): string {
  return createHmac("sha256", playbackKey()).update(`watch.${slug}.${exp}`).digest("base64url");
}

function verifyWatchToken(slug: string, query: string): boolean {
  const raw = new URLSearchParams(query.startsWith("?") ? query.slice(1) : query).get("wwc") ?? "";
  const dot = raw.indexOf(".");
  if (dot <= 0) return false;
  const exp = Number(raw.slice(0, dot));
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const given = Buffer.from(raw.slice(dot + 1));
  const want = Buffer.from(signWatch(slug, exp));
  return given.length === want.length && timingSafeEqual(given, want);
}

async function isClassStream(streamId: string): Promise<boolean> {
  return (await prisma.courseSession.count({ where: { liveStreamId: streamId } })) > 0;
}

/**
 * The HLS address to give a viewer the app has already let in: signed
 * for a class broadcast (valid for the broadcast's time limit plus an
 * hour, so it outlasts the lesson), plain for everything else.
 */
export async function watchUrlFor(
  c: MediamtxConfig,
  stream: { id: string; slug: string; maxDurationMin?: number },
): Promise<string> {
  const url = hlsUrl(c, pathForStream(c, stream.slug));
  if (!(await isClassStream(stream.id))) return url;
  const limit = stream.maxDurationMin ?? (await prisma.liveStream.findUnique({ where: { id: stream.id }, select: { maxDurationMin: true } }))?.maxDurationMin ?? 240;
  const exp = Date.now() + (limit + 60) * 60_000;
  return `${url}?wwc=${encodeURIComponent(`${exp}.${signWatch(stream.slug, exp)}`)}`;
}

export interface StreamRecording {
  /** RFC 3339 start of this segment. */
  start: string;
  durationSec: number;
  /** MP4 from the MediaMTX playback server, signed for this stream; expires. */
  url: string;
  expiresAt: string;
}

export interface StreamRecordings {
  available: boolean;
  /** Why there is nothing to play, when `available` is false. */
  reason: string | null;
  recordings: StreamRecording[];
}

/**
 * The recorded segments of one broadcast, as signed playback links.
 *
 * Members get them once the stream has ENDED (the owner also while it
 * runs). A recording is as reachable as the broadcast was: any signed-in
 * member holding the slug, UNLISTED included. The link is signed (HMAC,
 * 6 h) and the MediaMTX auth hook checks it on `playback`, so the media
 * server never serves a recording to someone this app didn't send.
 */
export async function listStreamRecordings(slug: string, viewerId: string): Promise<StreamRecordings | null> {
  const s = await prisma.liveStream.findUnique({
    where: { slug },
    select: { slug: true, status: true, ownerUserId: true, endedAt: true, recordingDeletedAt: true },
  });
  if (!s) return null;
  const none = (reason: string): StreamRecordings => ({ available: false, reason, recordings: [] });
  if (s.status !== "ENDED" && s.ownerUserId !== viewerId) return none("The recording is available once the broadcast ends.");
  if (s.recordingDeletedAt) return none("This recording has been deleted.");

  const c = await getMediamtxConfig();
  if (!isConfigured(c) || !c.playbackUrl) return none("Recording playback isn't set up on this site.");

  const path = pathForStream(c, s.slug);
  let segments: { start: string }[];
  try {
    segments = await listRecordingSegments(c, path);
  } catch {
    return none("The streaming server couldn't be reached. Try again in a moment.");
  }
  if (!segments.length) return none("No recording was saved for this broadcast.");

  const sorted = [...segments].sort((x, y) => (x.start < y.start ? -1 : x.start > y.start ? 1 : 0));
  const endBound = (s.endedAt ?? new Date()).getTime();
  const exp = Date.now() + PLAYBACK_TTL_MS;
  const token = `${exp}.${signPlayback(s.slug, exp)}`;
  return {
    available: true,
    reason: null,
    recordings: sorted.map((seg, i) => {
      const start = new Date(seg.start).getTime();
      const nextSeg = sorted[i + 1];
      const next = nextSeg ? new Date(nextSeg.start).getTime() : endBound;
      // Segments are at most 1 h (recordSegmentDuration); asking a bit
      // past the end is harmless — the playback server stops at the data.
      const durationSec = Math.max(1, Math.min(3600, Math.round((next - start) / 1000)));
      return {
        start: seg.start,
        durationSec,
        url: `${playbackUrl(c, path, seg.start, durationSec)}&wwc=${encodeURIComponent(token)}`,
        expiresAt: new Date(exp).toISOString(),
      };
    }),
  };
}

/* ── the auth hook's question, for broadcasts ────────────────── */

export interface StreamAuthResult {
  allow: boolean;
  reason: string;
  streamId?: string;
}

/**
 * May this request publish or read this broadcast path?
 *
 * The asymmetry in rule 2 lives here, and it is the one place in the
 * app that says yes without a token:
 *
 *   publish — owner only, with a live grant. Same rules as everything
 *             else.
 *   read    — a PUBLIC or UNLISTED stream that is LIVE is readable by
 *             anyone. There is no token to check because there is no
 *             way to issue one to an anonymous viewer.
 *
 * An ENDED stream is readable by nobody, which is what stops a
 * recording being served to the world through the live path.
 */
export async function authoriseStream(ask: {
  slug: string;
  action: string;
  token: string;
  /** Raw query string of the media request (MediaMTX sends it as `query`). */
  query?: string;
}): Promise<StreamAuthResult> {
  const s = await prisma.liveStream.findUnique({
    where: { slug: ask.slug },
    select: { id: true, status: true, visibility: true, ownerUserId: true, recordingDeletedAt: true },
  });
  if (!s) return { allow: false, reason: "stream:unknown" };

  // Recording playback: only through a link this app signed for this
  // stream (handed to signed-in members by GET …/recordings).
  if (ask.action === "playback") {
    if (s.recordingDeletedAt) return { allow: false, reason: "playback:deleted" };
    if (!verifyPlaybackToken(ask.slug, ask.query ?? "")) return { allow: false, reason: "playback:token" };
    return { allow: true, reason: "playback:signed", streamId: s.id };
  }

  if (s.status === "ENDED") return { allow: false, reason: "stream:ended" };

  if (ask.action === "read") {
    // Rule 2. Unlisted is included on purpose: its privacy comes from
    // an unguessable address, not from a check here, and a viewer who
    // was given the link has nothing to present.
    if (s.status !== "LIVE") return { allow: false, reason: "stream:notLive" };
    // …except a class, which is for its enrolled students: only through
    // the signed address the app gave them (watchUrlFor).
    if (await isClassStream(s.id)) {
      if (!verifyWatchToken(ask.slug, ask.query ?? "")) return { allow: false, reason: "read:classToken" };
      return { allow: true, reason: "read:class", streamId: s.id };
    }
    return { allow: true, reason: "read:public", streamId: s.id };
  }

  if (ask.action !== "publish") return { allow: false, reason: `action:${ask.action}` };

  if (!ask.token || ask.token.length !== 64) return { allow: false, reason: "token:shape" };
  const grant = await prisma.liveStreamGrant.findUnique({
    where: { token: ask.token },
    select: { streamId: true, userId: true, expiresAt: true, revokedAt: true },
  });
  if (!grant) return { allow: false, reason: "token:unknown" };
  if (grant.revokedAt) return { allow: false, reason: "token:revoked" };
  if (grant.expiresAt.getTime() <= Date.now()) return { allow: false, reason: "token:expired" };
  // A grant for one stream must not publish to another.
  if (grant.streamId !== s.id) return { allow: false, reason: "token:otherStream" };
  if (grant.userId !== s.ownerUserId) return { allow: false, reason: "token:notOwner" };

  return { allow: true, reason: "ok", streamId: s.id };
}

export async function noteStreamGrantUse(token: string, ip: string | null): Promise<void> {
  await prisma.liveStreamGrant
    .update({
      where: { token },
      data: { lastUsedAt: new Date(), useCount: { increment: 1 }, lastIp: ip ?? undefined },
    })
    .catch(() => undefined);
}

/* ── admin ───────────────────────────────────────────────────── */

export interface AdminStreamRow extends StreamCard {
  countryId: string | null;
  createdAt: string;
  endedBy: string | null;
  endReason: string | null;
  viewCount: number;
  path: string;
  ownerCanStream: boolean;
  /** An ended broadcast whose recording can still be watched (and removed). */
  hasRecording: boolean;
}

export async function listAdminStreams(opts: {
  status?: "IDLE" | "LIVE" | "ENDED";
  q?: string;
  take?: number;
  /** With a status: which page of the history (1+). */
  page?: number;
} = {}): Promise<AdminStreamRow[]> {
  const c = await getMediamtxConfig();
  const q = opts.q?.trim();
  const take = Math.min(200, Math.max(1, opts.take ?? 50));
  const skip = opts.status && opts.page && opts.page > 1 ? (opts.page - 1) * take : 0;
  const find = (status: Prisma.LiveStreamWhereInput["status"], n: number) =>
    prisma.liveStream.findMany({
      where: {
        ...(status ? { status } : {}),
        ...(q ? { OR: [{ title: { contains: q } }, { ownerNameSnapshot: { contains: q } }] } : {}),
      },
      orderBy: [{ startedAt: "desc" }, { createdAt: "desc" }],
      take: n,
      skip: typeof status === "string" ? skip : 0,
      select: {
        ...CARD_SELECT,
        countryId: true,
        createdAt: true,
        endedBy: true,
        endReason: true,
        viewCount: true,
        recordingStoppedAt: true,
        recordingDeletedAt: true,
      },
    });
  // Live first, then most recent: a moderator opens this page to see what
  // is on air, not what happened last week. (Not `orderBy status`: the
  // enum sorts IDLE before LIVE.)
  let rows;
  if (opts.status) rows = await find(opts.status, take);
  else {
    const live = await find("LIVE", take);
    rows = live.length < take ? [...live, ...(await find({ not: "LIVE" }, take - live.length))] : live;
  }

  // One query for the owners' streaming flag rather than one per row.
  const ownerIds = [...new Set(rows.map((r) => r.ownerUserId).filter((v): v is string => !!v))];
  const owners = ownerIds.length
    ? await prisma.user.findMany({
        where: { id: { in: ownerIds } },
        select: { id: true, canStream: true },
      })
    : [];
  const canStreamById = new Map<string, boolean>();
  for (const o of owners) canStreamById.set(o.id, o.canStream);
  const badges = await ownerBadges(rows);

  return rows.map((r) => ({
    ...toCard(r, null, badges),
    countryId: r.countryId,
    createdAt: r.createdAt.toISOString(),
    endedBy: r.endedBy,
    endReason: r.endReason,
    viewCount: r.viewCount,
    path: pathForStream(c, r.slug),
    ownerCanStream: r.ownerUserId ? (canStreamById.get(r.ownerUserId) ?? true) : true,
    hasRecording: r.status === "ENDED" && !!r.recordingStoppedAt && !r.recordingDeletedAt,
  }));
}

/**
 * End a member's broadcasts after an admin takes their access away: all
 * of them on a ban or suspension, or (`kinds` given) only those in a
 * category whose rule their remaining verifications no longer meet, after
 * a verification is suspended or sent back for more information. A ban
 * that leaves the broadcast on air is not a ban.
 */
export async function endStreamsAfterAccessLost(
  userId: string,
  reason: string,
  kinds?: readonly VerificationKind[],
): Promise<number> {
  const running = await prisma.liveStream.findMany({
    where: { ownerUserId: userId, status: { in: ["IDLE", "LIVE"] } },
    select: { id: true, category: { select: { broadcastRule: true } } },
  });
  let ended = 0;
  for (const s of running) {
    if (kinds && (!s.category || ruleAllows(s.category.broadcastRule, kinds))) continue;
    await endStream(s.id, "ADMIN", reason)
      .then(() => { ended += 1; })
      .catch(() => undefined);
  }
  return ended;
}

/**
 * Stop one member going live, or let them again.
 *
 * Turning it off ends whatever they have running: a block that leaves
 * the current broadcast on air is not a block.
 */
export async function setCanStream(
  userId: string,
  allowed: boolean,
): Promise<{ ended: number }> {
  await prisma.user.update({ where: { id: userId }, data: { canStream: allowed } });
  if (allowed) return { ended: 0 };

  const running = await prisma.liveStream.findMany({
    where: { ownerUserId: userId, status: { in: ["IDLE", "LIVE"] } },
    select: { id: true },
  });
  let ended = 0;
  for (const s of running) {
    await endStream(s.id, "ADMIN", "The owner's streaming access was withdrawn.")
      .then(() => { ended += 1; })
      .catch(() => undefined);
  }
  return { ended };
}
