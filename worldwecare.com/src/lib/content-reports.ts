/**
 * Reporting things that aren't comments: a member, a direct message, a
 * gratitude post, an event, a petition, a campaign, a town hero, a live
 * stream or a comment in a live stream's chat.
 *
 * Same table, same one-open-report rule and same admin queue as comment
 * reports (lib/comment-reports). The difference is that a COPY of what was
 * reported is stored with it: a message or a bio can be gone by the time a
 * moderator looks.
 */
import type { ContentCommentKind, ReportReason } from "@prisma/client";
import { prisma } from "./db";
import { CommentReportError, fileReport } from "./comment-reports";

export const REPORTABLE = [
  "MEMBER",
  "DIRECT_MESSAGE",
  "GRATITUDE_POST",
  "EVENT",
  "PETITION",
  "CAMPAIGN",
  "TOWN_HERO",
  "LIVE_STREAM",
  "LIVE_COMMENT",
] as const satisfies readonly ContentCommentKind[];
export type ReportableKind = (typeof REPORTABLE)[number];

export function isReportable(x: unknown): x is ReportableKind {
  return typeof x === "string" && (REPORTABLE as readonly string[]).includes(x);
}

/** How many earlier messages go along, so a moderator can follow it. */
const DM_CONTEXT = 4;

interface Found {
  /** Who is behind it. Null when nobody with an account is. */
  userId: string | null;
  name: string;
  text: string;
  url: string | null;
}

const text = (...parts: Array<string | null | undefined>) =>
  parts.map((p) => p?.trim()).filter(Boolean).join("\n\n").slice(0, 8000);

/** The thing itself, or null when the reporter can't see it. */
async function find(kind: ReportableKind, id: string, reporterId: string): Promise<Found | null> {
  switch (kind) {
    case "MEMBER": {
      const u = await prisma.user.findFirst({ where: { id, isActive: true, bannedAt: null } });
      if (!u) return null;
      return { userId: u.id, name: u.displayName, text: text(u.displayName, u.location, u.bio, u.avatarUrl, u.coverUrl), url: `/u/${u.id}` };
    }
    case "DIRECT_MESSAGE": {
      const m = await prisma.directMessage.findFirst({
        where: { id, deletedAt: null, conversation: { participants: { some: { userId: reporterId } } } },
      });
      if (!m) return null;
      const before = await prisma.directMessage.findMany({
        where: { conversationId: m.conversationId, deletedAt: null, createdAt: { lt: m.createdAt } },
        orderBy: { createdAt: "desc" },
        take: DM_CONTEXT,
      });
      const people = await prisma.user.findMany({
        where: { id: { in: [m.senderId, reporterId] } },
        select: { id: true, displayName: true },
      });
      const nameOf = (userId: string) => people.find((p) => p.id === userId)?.displayName ?? "Member";
      const line = (x: typeof m) => `${nameOf(x.senderId)}: ${[x.body, x.imageUrl].filter(Boolean).join(" ")}`;
      return {
        userId: m.senderId,
        name: nameOf(m.senderId),
        // The reported one last, marked, whatever length the others are.
        text: `${text(...before.reverse().map((x) => line(x).slice(0, 600)))}\n\n► ${line(m).slice(0, 6000)}`.trim(),
        url: null,
      };
    }
    case "GRATITUDE_POST": {
      const g = await prisma.gratitudeEntry.findFirst({ where: { id, status: "APPROVED" } });
      return g && { userId: g.authorId, name: g.authorNameSnapshot, text: text(g.body, g.imageUrl), url: `/gratitude/${g.id}` };
    }
    case "EVENT": {
      const e = await prisma.event.findFirst({ where: { id, status: { in: ["APPROVED", "CANCELLED"] } } });
      return e && { userId: e.hostUserId, name: e.hostNameSnapshot, text: text(e.title, e.summary, e.description), url: `/events/${e.slug}` };
    }
    case "PETITION": {
      const p = await prisma.petition.findFirst({ where: { id, status: { in: ["APPROVED", "CLOSED"] } } });
      return p && { userId: p.creatorUserId, name: p.creatorNameSnapshot, text: text(p.title, p.summary, p.body), url: `/petitions/${p.slug}` };
    }
    case "CAMPAIGN": {
      const c = await prisma.campaign.findFirst({ where: { id, status: "PUBLISHED" } });
      return c && { userId: c.submittedByUserId, name: c.submitterNameSnapshot ?? "World We Care", text: text(c.title, c.summary, c.body), url: `/campaigns/${c.slug}` };
    }
    case "TOWN_HERO": {
      const h = await prisma.townHero.findFirst({ where: { id, status: "APPROVED" } });
      return h && { userId: h.nominatedByUserId, name: h.nominatorSnapshot ?? "A member", text: text(h.heroName, h.summary, h.body), url: `/town-heroes/${h.slug}` };
    }
    case "LIVE_STREAM": {
      // Ended ones too: the chat and any recording are still there to see.
      const s = await prisma.liveStream.findUnique({ where: { id } });
      return s && { userId: s.ownerUserId, name: s.ownerNameSnapshot, text: text(s.title, s.summary), url: `/live/${s.slug}` };
    }
    case "LIVE_COMMENT": {
      const c = await prisma.liveComment.findFirst({
        where: { id, removedAt: null },
        include: { stream: { select: { slug: true, title: true } } },
      });
      return c && { userId: c.authorUserId, name: c.authorNameSnapshot, text: `${c.body}\n\n(In the chat of "${c.stream.title}")`, url: `/live/${c.stream.slug}` };
    }
  }
}

export async function reportContent(input: {
  kind: ReportableKind;
  id: string;
  reporterId: string;
  reason: ReportReason;
  notes?: string;
}): Promise<{ duplicate: boolean }> {
  const found = await find(input.kind, input.id, input.reporterId);
  if (!found) throw new CommentReportError("That's no longer there.", 404);
  // A hero may be reported by whoever nominated them: the person named
  // can ask them to take it down.
  if (found.userId === input.reporterId && input.kind !== "TOWN_HERO") {
    throw new CommentReportError("You can't report yourself.", 400);
  }
  return fileReport({
    kind: input.kind,
    commentId: input.id,
    reporterId: input.reporterId,
    reason: input.reason,
    notes: input.notes,
    snapshot: found.text,
    reportedUserId: found.userId,
    reportedName: found.name.slice(0, 200),
    url: found.url,
    // Private words stay out of the bell, which also goes to phones.
    message: input.kind === "DIRECT_MESSAGE" ? `${found.name} sent a message that was reported.` : `${found.name}: "${found.text.replace(/\s+/g, " ").slice(0, 80)}"`,
  });
}
