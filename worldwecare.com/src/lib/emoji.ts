/**
 * One emoji for a category, kept whole.
 *
 * Taking the first code point cut "🌪️", "🛡️" or "⚖️" in half (the
 * variation selector is a second code point), and flags, skin tones and
 * family emoji are several. The first grapheme is what a person sees as
 * one emoji. The column holds 8 characters; anything longer falls back
 * to its first code point.
 */
export function cleanEmoji(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v) return null;
  const first = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(v)[Symbol.iterator]().next().value;
  const g = first?.segment ?? null;
  return g && g.length <= 8 ? g : (Array.from(v)[0] ?? null);
}
