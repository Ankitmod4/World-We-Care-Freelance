/**
 * Banned-word masking. Admin curates a word list.
 *
 *  • Posts, comments and messages are masked with asterisks at READ time
 *    (never stored masked), so editing the list updates them instantly.
 *  • Names, bios, notifications, and anything a moderator reviews first
 *    (events, petitions, campaigns, places, heroes) are masked when they
 *    are SAVED, so what is approved is what everyone sees.
 *
 * The compiled regex is cached in-process with a short TTL (same
 * pattern as settings). Admin mutations clear the cache locally;
 * other instances pick up changes within the TTL.
 */

import { prisma } from "./db";

function escapeRegex(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Written without spaces, so there is no word edge to look for. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const LETTER = "[\\p{L}\\p{M}\\p{N}_]";

/**
 * Case-insensitive, whole words only: "Scunthorpe" is a place. `\b` knows
 * English letters and nothing else, so the edges are spelled out.
 */
export function bannedWordsRegex(words: string[]): RegExp | null {
  const parts = words
    .map((w) => w.normalize("NFC").trim())
    .filter(Boolean)
    .map((w) => (NO_SPACES.test(w) ? escapeRegex(w) : `(?<!${LETTER})${escapeRegex(w)}(?!${LETTER})`));
  return parts.length ? new RegExp(parts.join("|"), "giu") : null;
}

const TTL_MS = 60_000;
let cache: { regex: RegExp | null; at: number } | null = null;

async function getRegex(): Promise<RegExp | null> {
  if (cache && Date.now() - cache.at < TTL_MS) return cache.regex;
  let regex: RegExp | null = null;
  try {
    const rows = await prisma.bannedWord.findMany({ select: { word: true } });
    regex = bannedWordsRegex(rows.map((r) => r.word));
  } catch {
    regex = cache?.regex ?? null;
  }
  cache = { regex, at: Date.now() };
  return regex;
}

export function clearBannedWordsCache(): void {
  cache = null;
}

export type Masker = (text: string) => string;

/** Returns a fast synchronous masker for the current word list. */
export async function getMasker(): Promise<Masker> {
  const regex = await getRegex();
  if (!regex) return (t) => t;
  return (t) => (t ? t.normalize("NFC").replace(regex, (m) => "*".repeat(m.length)) : t);
}

/**
 * Does the text contain a banned word? For places that HOLD a post for
 * a moderator rather than only masking it (the Confession Wall).
 * `search` ignores the regex's global lastIndex, so repeated calls are
 * safe.
 */
export async function containsBannedWord(text: string): Promise<boolean> {
  const regex = await getRegex();
  if (!regex || !text) return false;
  return text.normalize("NFC").search(regex) >= 0;
}

/** A copy with these text fields masked, for things masked when saved. */
export async function maskFields<T extends object>(input: T, fields: ReadonlyArray<keyof T>): Promise<T> {
  const mask = await getMasker();
  const out = { ...input };
  for (const f of fields) {
    const v = out[f];
    if (typeof v === "string") out[f] = mask(v) as T[keyof T];
  }
  return out;
}

/* ── admin ops ───────────────────────────────────────────────── */

export async function listBannedWords() {
  const rows = await prisma.bannedWord.findMany({ orderBy: { word: "asc" } });
  return rows.map((r) => ({ id: r.id, word: r.word, createdAt: r.createdAt.toISOString() }));
}

/** Accepts a comma / newline separated string; returns how many new
 *  words were added (duplicates are silently ignored). */
export async function addBannedWords(input: string): Promise<number> {
  const words = [
    ...new Set(
      input
        .split(/[\n,]/)
        .map((w) => w.trim().toLowerCase())
        .filter(Boolean)
        .filter((w) => w.length <= 60),
    ),
  ];
  let added = 0;
  for (const word of words) {
    try {
      await prisma.bannedWord.create({ data: { word } });
      added += 1;
    } catch {
      /* unique conflict — already banned */
    }
  }
  if (added) clearBannedWordsCache();
  return added;
}

export async function removeBannedWord(id: string): Promise<void> {
  await prisma.bannedWord.delete({ where: { id } });
  clearBannedWordsCache();
}
