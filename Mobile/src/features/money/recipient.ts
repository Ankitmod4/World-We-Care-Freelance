/**
 * Who a donation is for. The server decides the actual recipient:
 *  - campaign → files the cause (must be PUBLISHED); credits WorldWeCare unless a member is also given
 *  - event    → credits the host (must be APPROVED; the charity if no host)
 *  - live     → credits the broadcaster (stream must be LIVE)
 *  - member   → credits that member (must be active, unbanned)
 *  - charity  → WorldWeCare itself
 */
import type { Href } from "expo-router";
import type { PlacesMoney as PM } from "@/types/api-types";

export type RecipientKind = "charity" | "campaign" | "event" | "live" | "member";

export interface DonateTarget {
  kind: RecipientKind;
  /** campaign/event/live stream/member id. Not used for "charity". */
  id?: string;
  /** Display name: cause title or member name. */
  name?: string;
  /** Campaign/event/stream slug, to go back to it after giving. */
  slug?: string;
}

const KINDS: readonly RecipientKind[] = ["charity", "campaign", "event", "live", "member"];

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
export function checkoutTarget(t: DonateTarget): Pick<PM.DonationCheckoutRequest, "campaignId" | "eventId" | "liveStreamId" | "recipientUserId"> {
  switch (t.kind) {
    case "campaign":
      return { campaignId: t.id };
    case "event":
      return { eventId: t.id };
    case "live":
      return { liveStreamId: t.id };
    case "member":
      return { recipientUserId: t.id };
    case "charity":
      return {};
  }
}

export const KIND_META: Record<RecipientKind, { emoji: string; label: string; note: string }> = {
  charity: { emoji: "🌍", label: "World We Care", note: "Supports the whole community — events, places and wellbeing programmes." },
  campaign: { emoji: "📣", label: "Campaign", note: "Your gift is earmarked for this campaign." },
  event: { emoji: "📅", label: "Event", note: "Your gift goes to the event's host." },
  live: { emoji: "🎥", label: "Live broadcast", note: "Your gift goes to the person on air right now." },
  member: { emoji: "🙂", label: "Member", note: "Your gift goes straight to this member." },
};

/** "Back to …" after giving: the cause screen when we know it, else nothing. */
export function backHref(t: DonateTarget, returnTo: PM.DonationSessionResponse["returnTo"] | null): { href: Href; label: string } | null {
  if (returnTo?.kind === "campaign") return { href: returnTo.href as Href, label: "Back to the campaign" };
  if (returnTo?.kind === "event") return { href: returnTo.href as Href, label: "Back to the event" };
  if (t.slug && t.kind === "campaign") return { href: `/campaigns/${t.slug}`, label: "Back to the campaign" };
  if (t.slug && t.kind === "event") return { href: `/events/${t.slug}`, label: "Back to the event" };
  if (t.slug && t.kind === "live") return { href: `/live/${t.slug}`, label: "Back to the broadcast" };
  if (t.id && t.kind === "member") return { href: `/u/${t.id}`, label: "Back to their profile" };
  return null;
}
