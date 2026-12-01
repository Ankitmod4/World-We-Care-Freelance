import type { Feed } from "@/types/api-types";

/**
 * The six reactions, in picker order, with the web's emoji and labels
 * (worldwecare.com/src/lib/reactions.ts + reaction-text.ts). Deliberately
 * no angry or sad reaction: this is a support community.
 */
export const REACTIONS: { type: Feed.FeedReactionType; emoji: string; label: string }[] = [
  { type: "LIKE", emoji: "👍", label: "Like" },
  { type: "HEART", emoji: "❤️", label: "Love" },
  { type: "CARE", emoji: "🤗", label: "Sending love" },
  { type: "STRENGTH", emoji: "💪", label: "You've got this" },
  { type: "PROUD", emoji: "🌟", label: "Proud of you" },
  { type: "SAME", emoji: "🙋", label: "Same here" },
];

export function reactionMeta(type: Feed.FeedReactionType | null) {
  return REACTIONS.find((r) => r.type === type) ?? null;
}

/** The 8 report reasons with the web's labels and hints (src/lib/report-reasons.ts). */
export const REPORT_REASONS: { value: Feed.FeedReportReason; label: string; hint: string }[] = [
  { value: "SPAM", label: "Spam", hint: "Ads, scams, off-topic promotion." },
  { value: "HARASSMENT", label: "Harassment", hint: "Targeting someone with hostility." },
  { value: "HATE_SPEECH", label: "Hate speech", hint: "Attacking people for who they are." },
  { value: "SELF_HARM", label: "Self-harm", hint: "Encourages or celebrates hurting oneself." },
  { value: "ADULT_CONTENT", label: "Adult content", hint: "Explicit material." },
  { value: "MISINFORMATION", label: "Misinformation", hint: "False or misleading claim." },
  { value: "OFF_TOPIC", label: "Off-topic", hint: "Doesn't belong on this wall." },
  { value: "OTHER", label: "Other", hint: "Something else." },
];
