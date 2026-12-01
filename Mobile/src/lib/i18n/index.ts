/**
 * App UI translation. How to use it: Mobile/docs/i18n.md.
 *
 *   const t = useT();
 *   t("mobile.settings.title", "Settings")
 */
export {
  DEFAULT_LOCALE,
  errorKey,
  interpolate,
  makeT,
  msg,
  pickDefaultLocale,
  type Catalogue,
  type Direction,
  type Messages,
  type Msg,
  type PluralForms,
  type TFunction,
  type Vars,
} from "./core";
export { getT } from "./current";
export { useI18n, needsRestartForDirection } from "./store";
export { useT, useAppLocales, useTargetLocale, i18nKeys } from "./hooks";
export { I18nProvider } from "./I18nProvider";
