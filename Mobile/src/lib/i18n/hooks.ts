/** React side of the app's i18n: the catalogue query, `useT`, and the language list. */
import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import type { PlatformI18nCatalogue, PlatformLocale } from "@/types/api-types";
import { deviceLanguageTags, pickDefaultLocale, type TFunction } from "./core";
import { useI18n } from "./store";

const HOUR = 60 * 60_000;

export const i18nKeys = {
  locales: ["i18n", "locales"] as const,
  catalogue: (code: string) => ["i18n", "catalogue", code] as const,
};

/** The translator. Re-renders the component when the app language or its strings change. */
export function useT(): TFunction {
  return useI18n((s) => s.t);
}

/** Languages switched on by the team (English first). GET /api/public/locales. */
export function useAppLocales() {
  return useQuery({
    queryKey: i18nKeys.locales,
    queryFn: async () => (await api.get<{ locales: PlatformLocale[] }>("/api/public/locales")).locales,
    staleTime: HOUR,
  });
}

/**
 * The language the app should be in: the member's choice, else the
 * device language if enabled, else English. Before the locale list has
 * loaded (offline start) it keeps the language already in use.
 */
export function useTargetLocale(): string {
  const chosen = useI18n((s) => s.chosen);
  const current = useI18n((s) => s.locale);
  const hydrated = useI18n((s) => s.hydrated);
  const locales = useAppLocales();
  if (chosen) return chosen;
  if (locales.data) return pickDefaultLocale(locales.data);
  return hydrated && current ? current : (deviceLanguageTags()[0] ?? "en");
}

/**
 * Keeps the catalogue in the store in step with the target language.
 * Mounted once, by `I18nProvider`. English needs no request (it is the
 * source, at the call sites) but is still fetched so a disabled/unknown
 * choice resolves through the server exactly like a real one.
 */
export function useI18nSync() {
  const hydrated = useI18n((s) => s.hydrated);
  const applyCatalogue = useI18n((s) => s.applyCatalogue);
  const target = useTargetLocale();

  const q = useQuery({
    queryKey: i18nKeys.catalogue(target),
    queryFn: () => api.get<PlatformI18nCatalogue>(`/api/public/i18n/${encodeURIComponent(target)}`, { scope: "app" }),
    enabled: hydrated,
    staleTime: 10 * 60_000,
  });

  useEffect(() => {
    if (q.data) applyCatalogue({ locale: q.data.locale, direction: q.data.direction, messages: q.data.messages ?? {} });
  }, [q.data, applyCatalogue]);

  return q;
}
