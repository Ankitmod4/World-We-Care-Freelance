/**
 * The current app language, for code outside React (API client,
 * errorMessage, confirm dialogs, stores).
 *
 * Dependency-free on purpose (only ./core): the API client imports it,
 * so it must not import the client, the store or anything that does.
 * The store (./store.ts) keeps it up to date.
 */
import { ENGLISH, makeT, type Catalogue, type TFunction } from "./core";

let currentT: TFunction = makeT(ENGLISH);

export function setCurrentCatalogue(c: Catalogue): TFunction {
  currentT = makeT(c);
  return currentT;
}

/**
 * The translator for right now. In components prefer `useT()` (it
 * re-renders when the language changes); use this in callbacks, utils
 * and stores. Call it at use time — don't cache the result at module load.
 */
export function getT(): TFunction {
  return currentT;
}

/** The app language code, sent to the API as `x-wwc-locale`. */
export function getRequestLocale(): string {
  return currentT.locale;
}
