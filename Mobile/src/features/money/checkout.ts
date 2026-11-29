/**
 * Stripe Checkout hand-off.
 *
 * The checkout returns a hosted Stripe URL. Stripe sends the donor back to
 * fixed WEB pages on the API origin: `${apiUrl}/donate/thanks?session_id=…`
 * or `${apiUrl}/donate/cancelled?d=…`. `openAuthSessionAsync` closes the
 * in-app browser when it reaches that prefix and hands us the URL.
 *
 * When the browser is instead closed by hand (Android custom tabs, the web
 * popup, the user tapping Done) the result is "dismiss"/"cancel" with no URL.
 * The Checkout URL itself carries the session id (…/pay/cs_…), so we can still
 * ask the server what happened.
 *
 * Crediting only happens through the Stripe webhook, which may lag a few
 * seconds behind the redirect — so a PENDING row is polled briefly.
 */
import * as WebBrowser from "expo-web-browser";
import { env } from "@/config/env";
import { isApiError } from "@/lib/api";
import type { PlacesMoney as PM } from "@/types/api-types";
import { donationsApi } from "./api";

/** Prefix of both return pages (thanks + cancelled). */
export const DONATE_RETURN_PREFIX = `${env.apiUrl}/donate/`;

export type CheckoutOutcome =
  | { kind: "thanks"; donation: PM.DonationSessionResponse["donation"]; returnTo: PM.DonationSessionResponse["returnTo"] | null }
  | { kind: "processing"; donation: PM.DonationSessionResponse["donation"] | null }
  | { kind: "cancelled" }
  /** Browser closed by hand and nothing was paid (yet). */
  | { kind: "closed" }
  /** The browser couldn't open (web popup blocked): the screen offers a direct tap. */
  | { kind: "blocked"; url: string };

const SESSION_RE = /(cs_(?:test|live)_[A-Za-z0-9]+)/;

export function sessionIdFromCheckoutUrl(url: string): string | null {
  return url.match(SESSION_RE)?.[1] ?? null;
}

function param(url: string, name: string): string | null {
  const m = url.match(new RegExp(`[?&]${name}=([^&#]+)`));
  if (!m?.[1]) return null;
  try {
    return decodeURIComponent(m[1]);
  } catch {
    return m[1];
  }
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Reads the session, retrying while it is PENDING (the webhook may lag). */
export async function pollSession(sessionId: string, tries = 5, delayMs = 1500): Promise<PM.DonationSessionResponse | null> {
  let last: PM.DonationSessionResponse | null = null;
  for (let i = 0; i < tries; i++) {
    try {
      last = await donationsApi.session(sessionId);
      if (last.donation.status !== "PENDING") return last;
    } catch (err) {
      if (isApiError(err) && err.status === 404) return null;
      // network blip: keep trying
    }
    if (i < tries - 1) await wait(delayMs);
  }
  return last;
}

/** Opens Stripe and works out what happened. Never throws. */
export async function runCheckout(url: string): Promise<CheckoutOutcome> {
  const fallbackSession = sessionIdFromCheckoutUrl(url);
  let result: WebBrowser.WebBrowserAuthSessionResult;
  try {
    result = await WebBrowser.openAuthSessionAsync(url, DONATE_RETURN_PREFIX);
  } catch {
    return { kind: "blocked", url };
  }

  if (result.type === "success") {
    if (result.url.includes("/donate/cancelled")) return { kind: "cancelled" };
    const sessionId = param(result.url, "session_id") ?? fallbackSession;
    if (!sessionId) return { kind: "processing", donation: null };
    const s = await pollSession(sessionId);
    return toOutcome(s, false);
  }

  // dismiss / cancel / locked: the donor closed the browser. They may still
  // have paid (custom tabs and the web popup never "redirect back").
  if (!fallbackSession) return { kind: "closed" };
  const s = await pollSession(fallbackSession, 2, 1500);
  return toOutcome(s, true);
}

function toOutcome(s: PM.DonationSessionResponse | null, closedByHand: boolean): CheckoutOutcome {
  if (!s) return closedByHand ? { kind: "closed" } : { kind: "processing", donation: null };
  switch (s.donation.status) {
    case "SUCCEEDED":
    case "REFUNDED":
    case "DISPUTED":
      return { kind: "thanks", donation: s.donation, returnTo: s.returnTo };
    case "FAILED":
      return { kind: "cancelled" };
    case "PENDING":
      // Closed by hand + still pending usually means "didn't pay"; the row
      // expires to FAILED later. After a real redirect it means "confirming".
      return closedByHand ? { kind: "closed" } : { kind: "processing", donation: s.donation };
  }
}
