/**
 * App-language state: the member's choice and the catalogue in use.
 *
 * The last catalogue is persisted, so the app starts in the member's
 * language with no network. `I18nProvider` waits for `hydrated` before
 * rendering (the splash screen is still up), so the first frame is
 * already translated.
 *
 * STORAGE: `lib/utils/storage` is SecureStore on native, which is meant
 * for small values (keychain items). A catalogue is tens of KB, so it is
 * written in small chunks (`i18n.catalogue.0`, `.1`, … + a count).
 */
import { I18nManager, Platform } from "react-native";
import { create } from "zustand";
import { getItem, setItem } from "@/lib/utils/storage";
import { DEFAULT_LOCALE, ENGLISH, isCatalogue, type Catalogue, type Direction, type Messages, type TFunction } from "./core";
import { setCurrentCatalogue } from "./current";

const CHOICE_KEY = "appLocale";
const CATALOGUE_KEY = "i18n.catalogue";
/** Chars per chunk: ≤ ~1.8 KB even when every char is 3 UTF-8 bytes. */
const CHUNK = 600;

interface I18nState {
  /** True once the saved choice + catalogue have been read. */
  hydrated: boolean;
  /** What the member picked in Settings → Language. null = follow the device. */
  chosen: string | null;
  locale: string;
  direction: Direction;
  messages: Messages;
  /** Translator for the current catalogue; new identity when it changes. */
  t: TFunction;
  /** Choose the app language (null = device default). Persisted. */
  setChosen: (code: string | null) => void;
  /** Use a catalogue fetched from the server. Persisted. */
  applyCatalogue: (c: Catalogue) => void;
}

function stateFor(c: Catalogue) {
  return { locale: c.locale, direction: c.direction, messages: c.messages, t: setCurrentCatalogue(c) };
}

export const useI18n = create<I18nState>((set, get) => ({
  hydrated: false,
  chosen: null,
  ...stateFor(ENGLISH),
  setChosen: (code) => {
    set({ chosen: code });
    void setItem(CHOICE_KEY, code ?? "");
  },
  applyCatalogue: (c) => {
    const cur = get();
    if (cur.locale === c.locale && cur.direction === c.direction && sameMessages(cur.messages, c.messages)) return;
    set(stateFor(c));
    applyDirection(c);
    void saveCatalogue(c);
  },
}));

function sameMessages(a: Messages, b: Messages): boolean {
  const ka = Object.keys(a);
  if (ka.length !== Object.keys(b).length) return false;
  return ka.every((k) => a[k] === b[k]);
}

/* ── direction ─────────────────────────────────────────────── */

/**
 * Web: set `dir`/`lang` on <html> (takes effect immediately).
 * Native: `forceRTL` is stored by the OS and only applies after the app
 * restarts — see `needsRestartForDirection`.
 */
function applyDirection(c: Catalogue) {
  const rtl = c.direction === "RTL";
  if (Platform.OS === "web") {
    if (typeof document !== "undefined") {
      document.documentElement.dir = rtl ? "rtl" : "ltr";
      document.documentElement.lang = c.locale;
    }
    return;
  }
  if (I18nManager.isRTL !== rtl) {
    I18nManager.allowRTL(rtl);
    I18nManager.forceRTL(rtl);
  }
}

/** True on native when the layout direction will only flip after the app is restarted. */
export function needsRestartForDirection(direction: Direction): boolean {
  return Platform.OS !== "web" && I18nManager.isRTL !== (direction === "RTL");
}

/* ── persistence ───────────────────────────────────────────── */

async function saveCatalogue(c: Catalogue): Promise<void> {
  const raw = JSON.stringify(c);
  const parts: string[] = [];
  for (let i = 0; i < raw.length; i += CHUNK) parts.push(raw.slice(i, i + CHUNK));
  // Chunks first, count last: a crash halfway leaves the old count
  // pointing at a mix that fails to parse, which reads as "no cache".
  for (let i = 0; i < parts.length; i += 1) await setItem(`${CATALOGUE_KEY}.${i}`, parts[i] ?? "");
  await setItem(`${CATALOGUE_KEY}.n`, String(parts.length));
}

async function loadCatalogue(): Promise<Catalogue | null> {
  const n = Number(await getItem(`${CATALOGUE_KEY}.n`));
  if (!Number.isInteger(n) || n <= 0 || n > 2000) return null;
  const parts = await Promise.all(Array.from({ length: n }, (_, i) => getItem(`${CATALOGUE_KEY}.${i}`)));
  if (parts.some((p) => p === null)) return null;
  try {
    const parsed: unknown = JSON.parse(parts.join(""));
    return isCatalogue(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

async function hydrate() {
  const [choice, saved] = await Promise.all([getItem(CHOICE_KEY), loadCatalogue()]);
  const chosen = choice ? choice : null;
  // A saved catalogue for a language the member has since moved away
  // from is still better than English while the new one loads — but
  // not if they explicitly chose English.
  const use = saved && !(chosen === DEFAULT_LOCALE && saved.locale !== DEFAULT_LOCALE) ? saved : ENGLISH;
  useI18n.setState({ hydrated: true, chosen, ...stateFor(use) });
  applyDirection(use);
}

void hydrate().catch(() => useI18n.setState({ hydrated: true }));
