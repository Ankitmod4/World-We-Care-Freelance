/**
 * What a member sent in, and changing their mind about it: events,
 * petitions, campaigns, places and town hero nominations.
 *
 * Waiting for review, or turned down → they can edit it (which sends it
 * back for review) or delete it. Once it's public a moderator has approved
 * those exact words, so they can only take it down: cancel, close or
 * withdraw. The one exception is an event's time and place, because plans
 * change; everyone going is told, and so are the moderators.
 *
 * There is no separate edit endpoint. The create routes take an `editId`
 * beside the usual fields, so one set of rules covers both.
 */
import { redirect } from "next/navigation";
import { prisma } from "./db";
import { attachedAssetId } from "./attached-media";
import { cancelEvent, deleteEvent } from "./events";
import { closePetition } from "./petitions";
import { deleteCampaign } from "./campaigns-admin";
import { deleteMediaByUrls } from "./media";
import { deletePetition } from "./petitions-admin";
import { deletePlace } from "./places-admin";

export const SUBMISSION_KINDS = ["event", "petition", "campaign", "place", "hero"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

export function isSubmissionKind(x: unknown): x is SubmissionKind {
  return (SUBMISSION_KINDS as readonly unknown[]).includes(x);
}

export class SubmissionRefused extends Error {}

/** Passed on to the create functions. `status` is the one it had when read. */
export interface Edit {
  id: string;
  status: string;
}

type State = "review" | "rejected" | "live" | "ended";

const STATE: Record<string, State> = {
  PENDING: "review", REJECTED: "rejected", APPROVED: "live", PUBLISHED: "live",
  CANCELLED: "ended", CLOSED: "ended", ARCHIVED: "ended", DRAFT: "review",
};

/** Delete it, or the gentler ending once it's public. Null: nothing to do. */
export type EndAction = "delete" | "cancel" | "close" | "withdraw";

const LIVE_END: Record<SubmissionKind, EndAction | null> = {
  event: "cancel",
  petition: "close",
  campaign: "withdraw",
  // People rely on the listing. A wrong one can be reported.
  place: null,
  hero: "withdraw",
};

export interface Submission {
  kind: SubmissionKind;
  id: string;
  title: string;
  state: State;
  /** Why it was turned down. */
  note: string | null;
  createdAt: string;
  /** Its page, when the member can open it. */
  url: string | null;
  canEdit: boolean;
  endAction: EndAction | null;
}

const past = (d: Date | null | undefined) => !!d && d < new Date();

export async function listMySubmissions(userId: string): Promise<Submission[]> {
  const list = { orderBy: { createdAt: "desc" as const }, take: 100 };
  const [events, petitions, campaigns, places, heroes] = await Promise.all([
    prisma.event.findMany({ where: { hostUserId: userId }, ...list }),
    prisma.petition.findMany({ where: { creatorUserId: userId }, ...list }),
    prisma.campaign.findMany({ where: { submittedByUserId: userId }, ...list }),
    prisma.place.findMany({ where: { submittedByUserId: userId }, ...list }),
    prisma.townHero.findMany({ where: { nominatedByUserId: userId }, ...list }),
  ]);

  const row = (
    kind: SubmissionKind,
    r: { id: string; slug: string; status: string; createdAt: Date },
    title: string,
    note: string | null,
    base: string,
    opts: { over?: boolean; ownPending?: boolean } = {},
  ): Submission => {
    const state = opts.over ? "ended" : STATE[r.status] ?? "ended";
    const open = state === "review" || state === "rejected";
    return {
      kind, id: r.id, title, state,
      note: state === "rejected" ? note : null,
      createdAt: r.createdAt.toISOString(),
      url: open && !opts.ownPending ? null : r.status === "ARCHIVED" ? null : `${base}/${r.slug}`,
      canEdit: open || (kind === "event" && state === "live"),
      endAction: open ? "delete" : state === "live" ? LIVE_END[kind] : null,
    };
  };

  return [
    ...events.map((e) => row("event", e, e.title, e.rejectionReason, "/events", { over: e.status === "APPROVED" && past(e.endsAt ?? e.startsAt) })),
    ...petitions.map((p) => row("petition", p, p.title, p.rejectionReason, "/petitions", { ownPending: true })),
    ...campaigns.map((c) => row("campaign", c, c.title, c.reviewNote, "/campaigns", { ownPending: true })),
    ...places.map((p) => row("place", p, p.name, p.reviewNote, "/places")),
    ...heroes.map((h) => row("hero", h, h.heroName, h.rejectionReason, "/town-heroes", { ownPending: true })),
  ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** The row, only if it's theirs. */
async function own(kind: SubmissionKind, id: string, userId: string) {
  switch (kind) {
    case "event": return prisma.event.findFirst({ where: { id, hostUserId: userId } });
    case "petition": return prisma.petition.findFirst({ where: { id, creatorUserId: userId } });
    case "campaign": return prisma.campaign.findFirst({ where: { id, submittedByUserId: userId } });
    case "place": return prisma.place.findFirst({ where: { id, submittedByUserId: userId } });
    case "hero": return prisma.townHero.findFirst({ where: { id, nominatedByUserId: userId } });
  }
}

/** The columns each form fills in. */
const FIELDS: Record<SubmissionKind, readonly string[]> = {
  event: ["title", "summary", "description", "categoryId", "startsAt", "endsAt", "timezone", "isOnline", "joinUrl", "venueName", "addressLine", "city", "countryId", "capacity", "coverUrl", "photos"],
  petition: ["title", "summary", "body", "target", "goal", "categoryId", "countryId", "closesAt", "coverUrl", "photos"],
  // groupId is read back so the form knows it's a mission; the API never takes it from the body.
  campaign: ["title", "summary", "body", "categoryId", "countryId", "coverUrl", "photos", "groupId", "startsAt", "endsAt", "meetingPlace", "respondersNeeded"],
  place: ["name", "type", "summary", "about", "addressLine", "city", "postcode", "countryId", "stateId", "phone", "email", "website", "hours", "needs", "coverUrl", "photos"],
  hero: ["heroName", "categoryId", "town", "countryId", "photoUrl", "photoAlt", "summary", "body", "isAnonymous"],
};

const LIVE_EVENT_FIELDS = ["startsAt", "endsAt", "timezone", "isOnline", "joinUrl", "venueName", "addressLine", "city"];

type Values = Record<string, unknown>;

async function loadForEdit(kind: SubmissionKind, id: string, userId: string): Promise<{ edit: Edit; values: Values; allowed: readonly string[] }> {
  const found = (await own(kind, id, userId)) as (Values & { id: string; status: string }) | null;
  if (!found) throw new SubmissionRefused("That's no longer there.");
  const state = STATE[found.status];
  const liveEvent = kind === "event" && state === "live" && !past((found.endsAt ?? found.startsAt) as Date);
  if (state !== "review" && state !== "rejected" && !liveEvent) {
    throw new SubmissionRefused("This is already public, so it can't be edited. Ask a moderator if something is wrong.");
  }
  const values: Values = Object.fromEntries(FIELDS[kind].map((f) => [f, found[f] ?? null]));
  if (kind === "petition") values.videoAssetId = attachedAssetId(found.video);
  return { edit: { id, status: found.status }, values, allowed: liveEvent ? LIVE_EVENT_FIELDS : [...FIELDS[kind], "videoAssetId"] };
}

/** To fill the form in. `onlyTimeAndPlace` for an event that's already public. */
export async function getMySubmission(kind: SubmissionKind, id: string, userId: string) {
  const { values, allowed } = await loadForEdit(kind, id, userId);
  return { id, values, onlyTimeAndPlace: allowed === LIVE_EVENT_FIELDS };
}

/** What the website's forms are given. JSON: dates are strings. */
export interface SubmissionEdit {
  id: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  values: Record<string, any>;
  onlyTimeAndPlace: boolean;
}

/** For a form's page: `?edit=<id>`, or null for a new one. */
export async function editFromUrl(
  kind: SubmissionKind,
  searchParams: Promise<{ edit?: string | string[] }>,
  userId: string,
): Promise<SubmissionEdit | null> {
  const { edit } = await searchParams;
  if (typeof edit !== "string" || !edit) return null;
  const found = await getMySubmission(kind, edit, userId).catch((err) => {
    if (err instanceof SubmissionRefused) return null;
    throw err;
  });
  if (!found) redirect("/submissions");
  return JSON.parse(JSON.stringify(found)) as SubmissionEdit;
}

/**
 * For the create routes. With an `editId`, whatever the form didn't send
 * keeps its value: the website's forms are shorter than the app's.
 */
export async function withEdit<T extends object>(kind: SubmissionKind, body: T, userId: string): Promise<{ body: T; edit?: Edit }> {
  const { editId, ...sent } = body as Values;
  if (typeof editId !== "string" || !editId) return { body };
  const { edit, values, allowed } = await loadForEdit(kind, editId, userId);
  const changed = Object.fromEntries(Object.entries(sent).filter(([k]) => allowed.includes(k)));
  return { body: { ...values, ...changed } as T, edit };
}

export async function endSubmission(kind: SubmissionKind, id: string, userId: string): Promise<{ action: EndAction }> {
  const found = (await own(kind, id, userId)) as { slug: string; status: string } | null;
  if (!found) throw new SubmissionRefused("That's no longer there.");
  const state = STATE[found.status];
  const action = state === "review" || state === "rejected" ? "delete" : state === "live" ? LIVE_END[kind] : null;
  if (!action) throw new SubmissionRefused("This can't be withdrawn. Ask a moderator if something is wrong.");

  if (action === "cancel") await cancelEvent(id, { hostId: userId });
  else if (action === "close") await closePetition(found.slug, userId);
  // Donations and supporters hang off it, so it's hidden rather than deleted.
  else if (kind === "campaign" && action === "withdraw") await prisma.campaign.update({ where: { id }, data: { status: "ARCHIVED" } });
  else if (kind === "event") await deleteEvent(id, userId);
  else if (kind === "petition") await deletePetition(id, userId);
  else if (kind === "campaign") await deleteCampaign(id, userId);
  else if (kind === "place") await deletePlace(id, userId);
  else {
    const hero = await prisma.townHero.delete({ where: { id } });
    await deleteMediaByUrls([hero.photoUrl], { ownerId: userId });
  }
  return { action };
}
