/**
 * Who a donation is for. The server decides the actual recipient:
 *  - campaign → files the cause (must be PUBLISHED); credits WorldWeCare unless a member is also given
 *  - event    → credits the host (must be APPROVED; the charity if no host)
 *  - live     → credits the broadcaster (stream must be LIVE)
 *  - member   → credits that member (must be active, unbanned)
 *  - course   → credits the course's teacher (the course must accept donations)
 *  - rescue   → credits the verified organisation that posted an open Rescue request
 *  - charity  → WorldWeCare itself
 */
import type { Href } from "expo-router";
import { msg, type Msg } from "@/lib/i18n";
import type { PlacesMoney as PM } from "@/types/api-types";

export type RecipientKind = "charity" | "campaign" | "event" | "live" | "member" | "course" | "rescue";

export interface DonateTarget {
  kind: RecipientKind;
  /** campaign/event/live stream/member/course id. Not used for "charity". */
  id?: string;
  /** Display name: cause title or member name (for a course: its teacher). */
  name?: string;
  /** Campaign/event/stream/course slug, to go back to it after giving. */
  slug?: string;
}

const KINDS: readonly RecipientKind[] = ["charity", "campaign", "event", "live", "member", "course", "rescue"];

export function parseTarget(p: { kind?: string; id?: string; name?: string; slug?: string }): DonateTarget {
  const kind = KINDS.find((k) => k === p.kind) ?? "charity";
  if (kind !== "charity" && !p.id) return { kind: "charity" };
  return { kind, id: kind === "charity" ? undefined : p.id, name: p.name || undefined, slug: p.slug || undefined };
}

export function donateHref(t: DonateTarget): Href {
  const params: Record<string, string> = { kind: t.kind };
  if (t.id) params.id = t.id;
  if (t.name) params.name = t.name;
  if (t.slug) params.slug = t.slug;
  return { pathname: "/donate", params };
}

/** The recipient fields of the checkout body. */
export function checkoutTarget(t: DonateTarget): Pick<PM.DonationCheckoutRequest, "campaignId" | "eventId" | "liveStreamId" | "recipientUserId" | "courseId" | "aidRequestId"> {
  switch (t.kind) {
    case "campaign":
      return { campaignId: t.id };
    case "event":
      return { eventId: t.id };
    case "live":
      return { liveStreamId: t.id };
    case "member":
      return { recipientUserId: t.id };
    case "course":
      return { courseId: t.id };
    case "rescue":
      return { aidRequestId: t.id };
    case "charity":
      return {};
  }
}

/** `label` / `note` are `msg()`s: translate with `t.msg(...)`. The charity label is the brand name. */
export const KIND_META: Record<RecipientKind, { emoji: string; label: Msg; note: Msg }> = {
  charity: {
    emoji: "🌍",
    label: msg("mobile.money.kindCharity", "World We Care"),
    note: msg("mobile.money.kindCharityNote", "Supports the whole community — events, places and wellbeing programmes."),
  },
  campaign: { emoji: "📣", label: msg("mobile.money.kindCampaign", "Campaign"), note: msg("mobile.money.kindCampaignNote", "Your gift is earmarked for this campaign.") },
  event: { emoji: "📅", label: msg("mobile.money.kindEvent", "Event"), note: msg("mobile.money.kindEventNote", "Your gift goes to the event's host.") },
  live: { emoji: "🎥", label: msg("mobile.money.kindLive", "Live broadcast"), note: msg("mobile.money.kindLiveNote", "Your gift goes to the person on air right now.") },
  member: { emoji: "🙂", label: msg("mobile.money.kindMember", "Member"), note: msg("mobile.money.kindMemberNote", "Your gift goes straight to this member.") },
  course: { emoji: "🎓", label: msg("mobile.edu.pay.kindCourse", "Course teacher"), note: msg("mobile.edu.pay.kindCourseNote", "Your gift goes to the teacher of this course, as a thank-you.") },
  rescue: { emoji: "🛟", label: msg("mobile.money.kindRescue", "Rescue request"), note: msg("mobile.money.kindRescueNote", "Your gift goes to the verified rescue organisation that posted this request.") },
};

const BACK_CAMPAIGN = msg("mobile.money.backToCampaign", "Back to the campaign");
const BACK_EVENT = msg("mobile.money.backToEvent", "Back to the event");
const BACK_LIVE = msg("mobile.money.backToBroadcast", "Back to the broadcast");
const BACK_MEMBER = msg("mobile.money.backToProfile", "Back to their profile");
const BACK_COURSE = msg("mobile.edu.pay.backToCourse", "Back to the course");
const BACK_REQUEST = msg("mobile.money.backToRequest", "Back to the request");

/** "Back to …" after giving: the cause screen when we know it, else nothing. `label` is a `msg()`. */
export function backHref(t: DonateTarget, returnTo: PM.DonationSessionResponse["returnTo"] | null): { href: Href; label: Msg } | null {
  if (returnTo?.kind === "campaign") return { href: returnTo.href as Href, label: BACK_CAMPAIGN };
  if (returnTo?.kind === "event") return { href: returnTo.href as Href, label: BACK_EVENT };
  if (t.id && t.kind === "rescue") return { href: { pathname: "/cavalry/requests/[id]", params: { id: t.id } } as Href, label: BACK_REQUEST };
  if (t.slug && t.kind === "campaign") return { href: `/campaigns/${t.slug}`, label: BACK_CAMPAIGN };
  if (t.slug && t.kind === "event") return { href: `/events/${t.slug}`, label: BACK_EVENT };
  if (t.slug && t.kind === "live") return { href: `/live/${t.slug}`, label: BACK_LIVE };
  if (t.id && t.kind === "member") return { href: `/u/${t.id}`, label: BACK_MEMBER };
  if (t.slug && t.kind === "course") return { href: { pathname: "/education/courses/[slug]", params: { slug: t.slug } } as Href, label: BACK_COURSE };
  return null;
}
