/**
 * The pure part of the app's i18n: lookup, interpolation, plurals,
 * dates/numbers. No React, no storage, no network — so it can be used
 * anywhere (stores, utils, toasts) and tested in isolation.
 *
 * Mirrors the website (`worldwecare.com/src/lib/i18n-core.ts`):
 * English is the source and is written AT THE CALL SITE, so a missing
 * translation (or no catalogue at all) shows exactly the English that
 * was there before. Catalogue: GET /api/public/i18n/<code>?scope=app.
 *
 *   t("mobile.settings.title", "Settings")
 *   t("mobile.settings.memberSince", "Member since {date}", { date })
 *   t.plural("mobile.settings.blocked", n, { one: "{count} blocked", other: "{count} blocked" })
 *
 * Keys are literal strings so `scripts/extract-i18n.js` can find them.
 * See docs/i18n.md.
 */

export type Direction = "LTR" | "RTL";
export type Messages = Record<string, string>;
export type Vars = Record<string, string | number>;

export interface Catalogue {
  locale: string;
  direction: Direction;
  messages: Messages;
}

/**
 * A translatable string declared OUTSIDE a component (constants, option
 * lists, tab configs). `msg()` only marks it for the extractor; translate
 * it at render time with `t.msg(m)`.
 */
export interface Msg {
  key: string;
  english: string;
}

export function msg(key: string, english: string): Msg {
  return { key, english };
}

export interface PluralForms {
  /** Exactly one (in English). `{count}` is filled in. */
  one: string;
  /** Everything else. `{count}` is filled in. */
  other: string;
}

export interface TFunction {
  /** The string for `key` in the app language, else `english`. `{name}` placeholders are filled from `vars`. */
  (key: string, english: string, vars?: Vars): string;
  /** Picks the plural form for `count` (stored as `<key>.one` / `<key>.other`). `{count}` is the formatted number. */
  plural: (key: string, count: number, forms: PluralForms, vars?: Vars) => string;
  /** A `msg()` declared outside the component. */
  msg: (m: Msg, vars?: Vars) => string;
  /** A message the server wrote (API errors): looked up by its English, like the website's `serverText`. */
  server: (english: string | null | undefined) => string;
  /** Intl date in the app language. */
  date: (value: Date | string | number, opts?: Intl.DateTimeFormatOptions) => string;
  /** Intl number in the app language. */
  number: (value: number, opts?: Intl.NumberFormatOptions) => string;
  /** The app language (BCP-47 code) and its direction. */
  locale: string;
  direction: Direction;
}

export const DEFAULT_LOCALE = "en";
export const ENGLISH: Catalogue = { locale: DEFAULT_LOCALE, direction: "LTR", messages: {} };

export function interpolate(text: string, vars?: Vars): string {
  if (!vars) return text;
  // {count} rather than positional %s: a translator reordering a
  // sentence moves the placeholder with it.
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}

/**
 * Same hash as the website's `errorKey` (FNV-1a over the trimmed
 * English), so a server refusal's translation is found by its text.
 */
export function errorKey(english: string): string {
  const s = english.trim();
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return "error." + h.toString(16).padStart(8, "0");
}

/** Intl.PluralRules where the JS engine has it (Hermes may not); else the English rule. */
function pluralCategory(locale: string, count: number): string {
  try {
    if (typeof Intl !== "undefined" && typeof Intl.PluralRules === "function") {
      return new Intl.PluralRules(locale).select(count);
    }
  } catch {
    // unknown locale tag: fall through
  }
  return count === 1 ? "one" : "other";
}

function safeNumber(locale: string, value: number, opts?: Intl.NumberFormatOptions): string {
  try {
    return new Intl.NumberFormat(locale, opts).format(value);
  } catch {
    return String(value);
  }
}

function safeDate(locale: string, value: Date | string | number, opts?: Intl.DateTimeFormatOptions): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  try {
    return d.toLocaleDateString(locale, opts);
  } catch {
    return d.toLocaleDateString(undefined, opts);
  }
}

export function makeT(catalogue: Catalogue): TFunction {
  const { locale, direction, messages } = catalogue;

  const t = ((key: string, english: string, vars?: Vars) => interpolate(messages[key] ?? english, vars)) as TFunction;

  t.plural = (key, count, forms, vars) => {
    const all: Vars = { count: safeNumber(locale, count), ...vars };
    const cat = pluralCategory(locale, count);
    const translated = messages[`${key}.${cat}`] ?? messages[`${key}.other`];
    if (translated) return interpolate(translated, all);
    return interpolate(count === 1 ? forms.one : forms.other, all);
  };

  t.msg = (m, vars) => t(m.key, m.english, vars);

  t.server = (english) => {
    const s = (english ?? "").trim();
    if (!s) return "";
    return messages[errorKey(s)] ?? s;
  };

  t.date = (value, opts) => safeDate(locale, value, opts);
  t.number = (value, opts) => safeNumber(locale, value, opts);
  t.locale = locale;
  t.direction = direction;
  return t;
}

export function isCatalogue(v: unknown): v is Catalogue {
  if (!v || typeof v !== "object") return false;
  const c = v as Record<string, unknown>;
  return (
    typeof c.locale === "string" &&
    (c.direction === "LTR" || c.direction === "RTL") &&
    !!c.messages &&
    typeof c.messages === "object"
  );
}

/** The device's preferred language tags, most specific first: ["pt-BR", "pt"]. */
export function deviceLanguageTags(): string[] {
  let tag = "en";
  try {
    tag = Intl.DateTimeFormat().resolvedOptions().locale || "en";
  } catch {
    // keep English
  }
  const primary = tag.split("-")[0] ?? "en";
  return tag === primary ? [tag] : [tag, primary];
}

/** Device language if the server has it switched on, else English. */
export function pickDefaultLocale(enabled: ReadonlyArray<{ code: string }>): string {
  const codes = new Set(enabled.map((l) => l.code));
  return deviceLanguageTags().find((c) => codes.has(c)) ?? DEFAULT_LOCALE;
}
