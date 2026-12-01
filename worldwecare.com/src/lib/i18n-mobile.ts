/**
 * The mobile app's UI strings, pushed into the same catalogue as the
 * website's.
 *
 * ── WHY A PUSH AND NOT A SCAN ──
 *
 * The web extractor reads `src/` on this server. The app's source is
 * not on this server (it is a separate project, built and shipped on
 * its own), so the app scans itself (`Mobile/scripts/extract-i18n.js`)
 * and posts the result here (`npm run i18n:push-mobile`). From then on
 * the strings are ordinary `TranslationString` rows: the admin
 * Translations page lists them, Google fills them, and
 * `GET /api/public/i18n/<code>` serves them next to the web's.
 *
 * ── THE `mobile.` NAMESPACE IS THE FENCE ──
 *
 * Every app key starts with `mobile.` and every app row's `context`
 * starts with `mobile:`. The web extractor's `--prune` skips `mobile.`
 * keys (it can't see the app's source and would otherwise delete every
 * app string), and this module only ever touches `mobile.` keys, so the
 * two sources can never delete each other's work.
 *
 * Staleness works exactly like the web: `upsertString` stores the new
 * English's `sourceHash`; a translation whose own `sourceHash` no
 * longer matches is "English changed" in the admin list and is
 * re-filled by "Translate missing" (unless a person wrote it).
 */
import { prisma } from "./db";
import { hashSource } from "./i18n-core";
import { upsertString } from "./translations-admin";

export const MOBILE_KEY_PREFIX = "mobile.";
export const MOBILE_CONTEXT_PREFIX = "mobile:";

const KEY_RE = /^mobile\.[A-Za-z0-9_-]+(\.[A-Za-z0-9_-]+)+$/;
const MAX_STRINGS = 5000;
const MAX_ENGLISH = 2000;

export interface MobileStringInput {
  key: string;
  english: string;
  context?: string | null;
}

export interface MobileSyncReport {
  received: number;
  added: string[];
  /** English moved: existing translations become stale. */
  changed: string[];
  unchanged: number;
  /** `mobile.` keys in the catalogue that the app no longer uses. */
  removed: string[];
  wrote: number;
  pruned: number;
  /** Validation problems; when non-empty nothing is written. */
  problems: string[];
}

/** Validate and normalise one posted entry, or explain why it can't be used. */
function normalise(raw: unknown, i: number): MobileStringInput | string {
  if (!raw || typeof raw !== "object") return `#${i}: not an object`;
  const r = raw as Record<string, unknown>;
  const key = typeof r.key === "string" ? r.key.trim() : "";
  const english = typeof r.english === "string" ? r.english : "";
  if (!KEY_RE.test(key)) return `#${i}: key "${key}" must look like mobile.<area>.<name>`;
  if (!english.trim()) return `${key}: English is empty`;
  if (english.length > MAX_ENGLISH) return `${key}: English is over ${MAX_ENGLISH} characters`;
  let context = typeof r.context === "string" && r.context.trim() ? r.context.trim().slice(0, 300) : "";
  if (!context.startsWith(MOBILE_CONTEXT_PREFIX)) context = `${MOBILE_CONTEXT_PREFIX}${context}`;
  return { key, english, context };
}

export async function syncMobileStrings(
  rawList: unknown,
  opts: { apply?: boolean; prune?: boolean } = {},
): Promise<MobileSyncReport> {
  const report: MobileSyncReport = {
    received: 0, added: [], changed: [], unchanged: 0, removed: [], wrote: 0, pruned: 0, problems: [],
  };
  if (!Array.isArray(rawList)) {
    report.problems.push("`strings` must be an array of { key, english, context }.");
    return report;
  }
  report.received = rawList.length;
  if (rawList.length > MAX_STRINGS) {
    report.problems.push(`At most ${MAX_STRINGS} strings per push.`);
    return report;
  }

  // Same key twice with different English is a bug in the app (one
  // screen would silently show the other's sentence) — refuse, like
  // the web extractor's collision check.
  const byKey = new Map<string, MobileStringInput>();
  rawList.forEach((raw, i) => {
    const n = normalise(raw, i);
    if (typeof n === "string") return void report.problems.push(n);
    const prev = byKey.get(n.key);
    if (prev && prev.english !== n.english) {
      report.problems.push(`${n.key}: two different English texts ("${prev.english}" / "${n.english}")`);
      return;
    }
    byKey.set(n.key, n);
  });
  if (report.problems.length) return report;

  const existing = await prisma.translationString.findMany({
    where: { key: { startsWith: MOBILE_KEY_PREFIX } },
    select: { key: true, sourceHash: true, context: true },
  });
  const prevByKey = new Map(existing.map((e) => [e.key, e]));

  const toWrite: MobileStringInput[] = [];
  for (const e of byKey.values()) {
    const prev = prevByKey.get(e.key);
    if (!prev) {
      report.added.push(e.key);
      toWrite.push(e);
    } else if ((await hashSource(e.english)) !== prev.sourceHash) {
      report.changed.push(e.key);
      toWrite.push(e);
    } else if ((prev.context ?? "") !== (e.context ?? "")) {
      toWrite.push(e); // context only: translations stay fresh
      report.unchanged += 1;
    } else {
      report.unchanged += 1;
    }
  }
  report.removed = existing.filter((e) => !byKey.has(e.key)).map((e) => e.key);

  if (!opts.apply) return report;

  for (const e of toWrite) await upsertString(e);
  report.wrote = toWrite.length;

  if (opts.prune && report.removed.length) {
    const res = await prisma.translationString.deleteMany({
      // The startsWith guard is belt and braces: `removed` only ever
      // holds mobile keys, but this is the line that deletes.
      where: { key: { in: report.removed, startsWith: MOBILE_KEY_PREFIX } },
    });
    report.pruned = res.count;
  }
  return report;
}
