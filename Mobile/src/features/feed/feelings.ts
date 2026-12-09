/**
 * "Feeling …" on a post. The API has no mood field, so the composer writes the
 * feeling as the post's first line ("Feeling proud"), which reads naturally on
 * the website too. Cards show it in the meta line ("2h · Kenya · feeling
 * proud") and leave it out of the body. Only a first line that is exactly
 * "Feeling <one of these>" counts, so ordinary sentences are never eaten.
 */
import { msg, type Msg } from "@/lib/i18n";

export const FEELINGS: readonly { key: string; label: Msg }[] = [
  { key: "proud", label: msg("mobile.feed.feelingProud", "proud") },
  { key: "tired", label: msg("mobile.feed.feelingTired", "tired") },
  { key: "hopeful", label: msg("mobile.feed.feelingHopeful", "hopeful") },
  { key: "grateful", label: msg("mobile.feed.feelingGrateful", "grateful") },
  { key: "calm", label: msg("mobile.feed.feelingCalm", "calm") },
  { key: "happy", label: msg("mobile.feed.feelingHappy", "happy") },
  { key: "anxious", label: msg("mobile.feed.feelingAnxious", "anxious") },
  { key: "low", label: msg("mobile.feed.feelingLow", "low") },
  { key: "lonely", label: msg("mobile.feed.feelingLonely", "lonely") },
  { key: "strong", label: msg("mobile.feed.feelingStrong", "strong") },
];

/** The four shown on the Home check-in card. */
export const CHECK_IN_FEELINGS = FEELINGS.slice(0, 4);

export const feelingOf = (key: string | null | undefined) => FEELINGS.find((f) => f.key === key) ?? null;

const LINE = /^feeling ([a-z]+)[.!]?[ \t]*(?:\r?\n|$)/i;

/** Splits a stored body into its feeling (if the first line is one) and the rest. */
export function splitFeeling(body: string): { feeling: string | null; text: string } {
  const m = body.match(LINE);
  const key = m?.[1]?.toLowerCase();
  if (!m || !key || !feelingOf(key)) return { feeling: null, text: body };
  return { feeling: key, text: body.slice(m[0].length).replace(/^\s*\n/, "") };
}

/** The body to send: the feeling line (stored in English, like the website shows it) + the text. */
export function joinFeeling(feeling: string | null, text: string): string {
  if (!feeling) return text;
  const line = `Feeling ${feeling}`;
  return text ? `${line}\n${text}` : line;
}
