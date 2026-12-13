/**
 * How fast one member may do each thing.
 *
 * Set well above what a person does by hand: these stop a script, not
 * somebody having a busy conversation. Counted per member rather than
 * per address, so a shared connection (a shelter, a library, a whole
 * household) never locks anybody out because of somebody else.
 *
 * The chatroom panic button has no limit, on purpose.
 */
import { NextResponse } from "next/server";
import { rateLimit } from "./rate-limit";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const LIMITS = {
  /** Feed posts, gratitude notes, shared journal entries. */
  post: [15, 10 * MINUTE],
  comment: [30, 5 * MINUTE],
  /** Chatroom and direct messages. */
  message: [40, MINUTE],
  /** First message to somebody new: the shape bulk spam takes. */
  newConversation: [20, HOUR],
  /** Likes, hearts, reactions, follows. Each can ping another person. */
  react: [120, MINUTE],
  report: [30, HOUR],
  /** Events, petitions, campaigns, places, heroes: a moderator reads each one. */
  submission: [15, HOUR],
  image: [120, 10 * MINUTE],
  video: [15, HOUR],
  linkPreview: [60, MINUTE],
  /** Sends an email to an address the member typed. */
  emailChange: [5, HOUR],
  /** Private documents for a verification application. */
  document: [30, HOUR],
  /** Course learning material (files and links). */
  material: [60, HOUR],
} as const;

/** Null when it's fine to go on; otherwise the 429 to return. */
export function tooFast(userId: string, what: keyof typeof LIMITS): NextResponse | null {
  const [limit, windowMs] = LIMITS[what];
  const gate = rateLimit(`member:${what}:${userId}`, limit, windowMs);
  if (gate.ok) return null;
  return NextResponse.json(
    // retryAfter (seconds) is in the body too, for apps that can't read headers.
    { error: "You're going a bit fast. Wait a moment and try again.", retryAfter: gate.retryAfter },
    { status: 429, headers: { "Retry-After": String(gate.retryAfter) } },
  );
}
