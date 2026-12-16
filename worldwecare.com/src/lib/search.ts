/**
 * Site-wide search.
 *
 * One query, nine tables, run in parallel and capped hard. This is a
 * `LIKE '%term%'` search, not a full-text index, and it is honest about
 * that: a leading wildcard cannot use an index, so every one of these
 * is a scan. The defences are the ones that matter at this size —
 *
 *   • a minimum term length, so `?q=a` can't scan five tables
 *   • a per-table cap of 6 rows, so a common word can't return 4,000
 *   • the term is passed as a Prisma value, never interpolated, so the
 *     `%` and `_` a member types are matched literally rather than
 *     becoming wildcards of their own
 *
 * When this stops being fast enough the fix is a MySQL FULLTEXT index
 * on the title columns and a MATCH…AGAINST query behind the same
 * function signature. Nothing above this line would have to change.
 *
 * WHAT IS SEARCHABLE IS WHAT IS PUBLIC. Each query repeats the status
 * filter its own reader uses — a draft article, a pending event or an
 * unapproved place must not surface here just because someone guessed
 * a word in its title. If you add a surface, add its status filter with
 * it.
 *
 * MEMBERS ARE MATCHED ON THEIR DISPLAY NAME AND NOTHING ELSE.
 *
 * Not the email, obviously — a search box that confirms whether an
 * address has an account here is a disclosure, and on a site about
 * addiction and mental health it is a serious one.
 *
 * And not the bio either, though it is public on the profile page.
 * People write things there they are willing to have read BY SOMEONE
 * WHO CAME TO THEIR PROFILE. Making it a search index is a different
 * thing: type "relapse" and you get a list of people, which is not a
 * feature anyone here asked for. A name is what you search a person
 * by; that is all this does.
 */

import { prisma } from "./db";
import { getHiddenIds } from "./blocks";
import { getMasker } from "./banned-words";
import { canSeeProfile } from "./privacy";
import { hidesSensitive, viewerPref } from "./sensitive";

// Types and labels live in search-kinds.ts, which a client component can
// import without pulling this file's database code into the browser bundle.
export { SEARCH_MIN, SEARCH_KIND_LABELS, type SearchKind, type SearchHit, type SearchResults } from "./search-kinds";
import { SEARCH_MIN, type SearchHit, type SearchKind, type SearchResults } from "./search-kinds";

const PER_TYPE = 6;

const EMPTY: Record<SearchKind, number> = {
  member: 0,
  article: 0,
  place: 0,
  event: 0,
  campaign: 0,
  room: 0,
  petition: 0,
  hero: 0,
  live: 0,
  post: 0,
};

export async function searchEverything(
  rawQuery: string,
  opts: { countryId?: string | null; viewerId?: string | null } = {},
): Promise<SearchResults> {
  const q = rawQuery.trim().slice(0, 120);
  if (q.length < SEARCH_MIN) {
    return { q, hits: [], counts: { ...EMPTY }, truncated: false };
  }

  const like = { contains: q };
  // Country narrows the three things that have a country. Articles and
  // rooms are deliberately global: an article is worth reading wherever
  // it was written.
  const country = opts.countryId ? { countryId: opts.countryId } : {};

  // Someone the viewer has blocked should not come back as a result —
  // the block is meant to make that person go away, and a search box
  // that still finds them is a hole in it.
  const blockedIds = opts.viewerId ? await getHiddenIds(opts.viewerId) : [];

  const [members, articles, places, events, campaigns, rooms, petitions, heroes, streams, posts] = await Promise.all([
    prisma.user.findMany({
      where: {
        // The same gate the profile page uses (src/lib/profile.ts): a
        // banned or deactivated account is not findable.
        isActive: true,
        bannedAt: null,
        displayName: like,
        // Both conditions land on `id`, so they go in one object rather
        // than two spreads — the second spread would silently replace
        // the first and quietly un-block everybody.
        ...(opts.viewerId || blockedIds.length
          ? {
              id: {
                ...(opts.viewerId ? { not: opts.viewerId } : {}),
                ...(blockedIds.length ? { notIn: blockedIds } : {}),
              },
            }
          : {}),
      },
      orderBy: { displayName: "asc" },
      take: PER_TYPE,
      select: { id: true, displayName: true, location: true, avatarUrl: true },
    }),
    prisma.article.findMany({
      where: {
        status: "PUBLISHED",
        OR: [{ title: like }, { excerpt: like }],
      },
      orderBy: { publishedAt: "desc" },
      take: PER_TYPE,
      select: { id: true, slug: true, title: true, excerpt: true },
    }),
    prisma.place.findMany({
      where: {
        status: "APPROVED",
        ...country,
        OR: [{ name: like }, { city: like }, { summary: like }, { needs: like }],
      },
      orderBy: [{ isDonor: "desc" }, { name: "asc" }],
      take: PER_TYPE,
      select: { id: true, slug: true, name: true, city: true, type: true },
    }),
    prisma.event.findMany({
      where: {
        status: "APPROVED",
        ...country,
        OR: [{ title: like }, { summary: like }, { city: like }, { venueName: like }],
      },
      orderBy: { startsAt: "asc" },
      take: PER_TYPE,
      select: { id: true, slug: true, title: true, city: true, isOnline: true },
    }),
    prisma.campaign.findMany({
      where: {
        status: "PUBLISHED",
        ...country,
        OR: [{ title: like }, { summary: like }],
      },
      orderBy: { publishedAt: "desc" },
      take: PER_TYPE,
      select: { id: true, slug: true, title: true, summary: true, emoji: true },
    }),
    prisma.chatRoom.findMany({
      where: {
        status: "ACTIVE",
        // Crisis and Cavalry rooms are reached through their own flows,
        // not stumbled into from a search box.
        tier: { in: ["PUBLIC", "SUPPORT"] },
        OR: [{ name: like }, { description: like }],
      },
      orderBy: { memberCount: "desc" },
      take: PER_TYPE,
      select: { id: true, slug: true, name: true, description: true, emoji: true },
    }),
    prisma.petition.findMany({
      where: {
        // Closed ones are still public, and still worth finding.
        status: { in: ["APPROVED", "CLOSED"] },
        ...country,
        OR: [{ title: like }, { summary: like }, { target: like }],
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: PER_TYPE,
      select: { id: true, slug: true, title: true, target: true },
    }),
    prisma.townHero.findMany({
      where: {
        status: "APPROVED",
        ...country,
        OR: [{ heroName: like }, { town: like }, { summary: like }],
      },
      orderBy: { createdAt: "desc" },
      take: PER_TYPE,
      select: { id: true, slug: true, heroName: true, town: true },
    }),
    prisma.liveStream.findMany({
      where: {
        // Only what the public live list shows: on air now, not unlisted.
        status: "LIVE",
        visibility: "PUBLIC",
        ...country,
        ...(blockedIds.length ? { ownerUserId: { notIn: blockedIds } } : {}),
        OR: [{ title: like }, { summary: like }, { ownerNameSnapshot: like }],
      },
      orderBy: { viewerCount: "desc" },
      take: PER_TYPE,
      select: { id: true, slug: true, title: true, ownerNameSnapshot: true },
    }),
    searchPosts(q, opts.viewerId ?? null, blockedIds, country),
  ]);

  const hits: SearchHit[] = [
    ...members.map((m) => ({
      kind: "member" as const,
      id: m.id,
      href: `/u/${m.id}`,
      title: m.displayName,
      subtitle: m.location,
      emoji: "🙂",
      avatarUrl: m.avatarUrl,
    })),
    ...articles.map((a) => ({
      kind: "article" as const,
      id: a.id,
      href: `/articles/${a.slug}`,
      title: a.title,
      subtitle: a.excerpt,
      emoji: "📄",
    })),
    ...places.map((p) => ({
      kind: "place" as const,
      id: p.id,
      href: `/places/${p.slug}`,
      title: p.name,
      subtitle: p.city,
      emoji: "📍",
    })),
    ...events.map((e) => ({
      kind: "event" as const,
      id: e.id,
      href: `/events/${e.slug}`,
      title: e.title,
      subtitle: e.isOnline ? null : e.city,
      onlineLabel: e.isOnline,
      emoji: "📅",
    })),
    ...campaigns.map((c) => ({
      kind: "campaign" as const,
      id: c.id,
      href: `/campaigns/${c.slug}`,
      title: c.title,
      subtitle: c.summary,
      emoji: c.emoji || "📣",
    })),
    ...rooms.map((r) => ({
      kind: "room" as const,
      id: r.id,
      href: `/chatrooms/${r.slug}`,
      title: r.name,
      subtitle: r.description,
      emoji: r.emoji || "💬",
    })),
    ...petitions.map((p) => ({
      kind: "petition" as const,
      id: p.id,
      href: `/petitions/${p.slug}`,
      title: p.title,
      subtitle: p.target,
      emoji: "✍️",
    })),
    ...heroes.map((h) => ({
      kind: "hero" as const,
      id: h.id,
      href: `/town-heroes/${h.slug}`,
      title: h.heroName,
      subtitle: h.town,
      emoji: "🏅",
    })),
    ...streams.map((l) => ({
      kind: "live" as const,
      id: l.id,
      href: `/live/${l.slug}`,
      title: l.title,
      subtitle: l.ownerNameSnapshot,
      emoji: "📡",
    })),
    ...posts,
  ];

  const counts: Record<SearchKind, number> = {
    member: members.length,
    article: articles.length,
    place: places.length,
    event: events.length,
    campaign: campaigns.length,
    room: rooms.length,
    petition: petitions.length,
    hero: heroes.length,
    live: streams.length,
    post: posts.length,
  };

  return {
    q,
    hits,
    counts,
    // Any table that came back full probably had more to give. Say so,
    // rather than implying these are all the matches there are.
    truncated: Object.values(counts).some((n) => n === PER_TYPE),
  };
}



/**
 * Community posts whose words match — only what the viewer's feed would
 * show them:
 *
 *   • published, by an account that isn't banned or deactivated;
 *   • not by someone either side blocked — except anonymous posts, which
 *     stay (hiding them would tell the blocker who wrote them), exactly
 *     as in the feed;
 *   • not sensitive when the viewer chose to hide sensitive content;
 *   • a post by name from a private profile only for someone who may see
 *     that profile (lib/privacy), so search can't be used to list a
 *     private member's posts.
 *
 * Matched on the TEXT only. An anonymous post is never matched by its
 * author's name — that would be a way to unmask it — and a named post
 * is matched by its author's name only through the member results.
 * The result never names the author of an anonymous post.
 */
async function searchPosts(
  q: string,
  viewerId: string | null,
  blockedIds: string[],
  country: { countryId?: string },
): Promise<SearchHit[]> {
  const pref = await viewerPref(viewerId);
  const rows = await prisma.post.findMany({
    where: {
      status: "PUBLISHED",
      ...country,
      body: { contains: q },
      AND: [
        { OR: [{ author: { is: null } }, { author: { is: { isActive: true, bannedAt: null } } }] },
        ...(blockedIds.length
          ? [{ OR: [{ authorId: null }, { authorId: { notIn: blockedIds } }, { isAnonymous: true }] }]
          : []),
        ...(hidesSensitive(pref) ? [{ OR: [{ sensitive: false }, ...(viewerId ? [{ authorId: viewerId }] : [])] }] : []),
      ],
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    // Extra rows, because private-profile posts may drop out below.
    take: PER_TYPE * 3,
    select: {
      id: true,
      body: true,
      isAnonymous: true,
      authorId: true,
      authorNameSnapshot: true,
      author: { select: { displayName: true, privateProfile: true } },
    },
  });

  const privateAuthors = [
    ...new Set(rows.filter((r) => !r.isAnonymous && r.authorId && r.author?.privateProfile).map((r) => r.authorId!)),
  ];
  const allowed = new Set<string>();
  for (const id of privateAuthors) if (await canSeeProfile(viewerId, id)) allowed.add(id);

  const mask = await getMasker();
  return rows
    .filter((r) => r.isAnonymous || !r.authorId || !r.author?.privateProfile || allowed.has(r.authorId))
    .slice(0, PER_TYPE)
    .map((r) => ({
      kind: "post" as const,
      id: r.id,
      href: `/post/${r.id}`,
      title: snippet(mask(r.body), q),
      // Anonymous: no name at all (the client prints "Anonymous member").
      subtitle: r.isAnonymous ? null : (r.author?.displayName ?? r.authorNameSnapshot),
      anonymous: r.isAnonymous || undefined,
      emoji: "📝",
    }));
}

/** One line of the post around the first match, HTML stripped (posts can hold rich text). */
function snippet(body: string, q: string): string {
  const text = body.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
  const at = text.toLowerCase().indexOf(q.toLowerCase());
  if (at < 0 || text.length <= 140) return text.slice(0, 140);
  const start = Math.max(0, at - 50);
  const cut = text.slice(start, start + 140);
  return (start > 0 ? "…" : "") + cut + (start + 140 < text.length ? "…" : "");
}
