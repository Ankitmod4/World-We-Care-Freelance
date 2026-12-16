/**
 * Account settings. Contract: worldwecare.com/docs/features/account.md (Settings).
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, queryKeys, request } from "@/lib/api";
import { msg, type Msg } from "@/lib/i18n";
import { getJson, setJson } from "@/lib/utils/storage";
import { useSession } from "@/features/auth";
import { themeSwatches } from "@/theme";
import type { Account, ContentWarnings, NotificationSettings } from "@/types/api-types";

export const settingsApi = {
  get: () => api.get<Account.AccountSettingsResponse>("/api/user/settings"),
  /** Sends a 1-hour link to the NEW address; the old email works until it's confirmed. */
  changeEmail: (body: Account.AccountChangeEmailRequest) => api.post<Account.AccountEmailChangeResponse>("/api/user/settings/email", body),
  cancelEmailChange: () => api.delete<{ ok: true }>("/api/user/settings/email"),
  /** Re-issues the session cookie; other devices are signed out. */
  changePassword: (body: Account.AccountChangePasswordRequest) =>
    api.post<Account.AccountChangePasswordResponse>("/api/user/settings/password", body),
  preferences: (body: Account.AccountPreferencesRequest) => api.patch<{ ok: true }>("/api/user/settings/preferences", body),
  getAppearance: () => api.get<Account.AccountAppearanceResponse>("/api/user/settings/appearance"),
  appearance: (body: Account.AccountAppearanceRequest) => api.patch<{ ok: true }>("/api/user/settings/appearance", body),
  getDigest: () => api.get<Account.AccountDigestResponse>("/api/user/settings/digest"),
  digest: (body: Account.AccountDigestRequest) => api.patch<Account.AccountDigestResponse>("/api/user/settings/digest", body),
  deactivate: (body: Account.AccountDeactivateRequest) =>
    request<{ ok: true }>("/api/user/settings/deactivate", { method: "POST", body }),
  remove: (body: Account.AccountDeleteRequest) => api.post<Account.AccountDeleteResponse>("/api/user/settings/delete", body),
  /** A 10-minute link to "Download your data"; the phone's browser fetches the file. */
  dataExportLink: () => api.post<Account.AccountDataExportLinkResponse>("/api/user/settings/export", {}),
  /** Push / email switches per notification group. The in-app list always keeps everything. */
  getNotificationPrefs: () => api.get<NotificationSettings.PrefsResponse>("/api/user/settings/notifications"),
  /** Merged into the saved switches; answers with the whole set. */
  notificationPrefs: (body: NotificationSettings.PrefsUpdate) => api.put<NotificationSettings.PrefsResponse>("/api/user/settings/notifications", body),
  /** Sensitive content: warn first (default), show straight away, or leave it out of feeds and lists. */
  getSensitivePref: () => api.get<ContentWarnings.SettingResponse>("/api/user/settings/sensitive-content"),
  sensitivePref: (body: ContentWarnings.SettingResponse) => api.put<ContentWarnings.SettingResponse>("/api/user/settings/sensitive-content", body),
};

export function useSettings() {
  return useQuery({ queryKey: queryKeys.settings.all, queryFn: settingsApi.get });
}

/** The anonymous switch on a new post: starts at the member's saved default until they touch it. */
export function useAnonymousSwitch() {
  const settings = useSettings();
  const byDefault = settings.data?.settings.anonymousByDefault ?? false;
  const [chosen, setChosen] = useState<boolean | null>(null);
  return {
    anonymous: chosen ?? byDefault,
    setAnonymous: setChosen,
    changed: chosen !== null && chosen !== byDefault,
    /** Posting before the default is known could show the name of someone who wants it hidden. */
    isPending: chosen === null && settings.isPending,
  };
}

function useInvalidateSettings() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: queryKeys.settings.all });
}

export function useChangeEmail() {
  const invalidate = useInvalidateSettings();
  return useMutation({ mutationFn: settingsApi.changeEmail, onSuccess: invalidate });
}

export function useCancelEmailChange() {
  const invalidate = useInvalidateSettings();
  return useMutation({ mutationFn: settingsApi.cancelEmailChange, onSuccess: invalidate });
}

export function useChangePassword() {
  return useMutation({ mutationFn: settingsApi.changePassword });
}

export function useSavePreferences() {
  const invalidate = useInvalidateSettings();
  return useMutation({ mutationFn: settingsApi.preferences, onSuccess: invalidate });
}

const appearanceKey = [...queryKeys.settings.all, "appearance"] as const;
const digestKey = [...queryKeys.settings.all, "digest"] as const;
const notificationPrefsKey = [...queryKeys.settings.all, "notifications"] as const;
const sensitivePrefKey = [...queryKeys.settings.all, "sensitive-content"] as const;

/** Saved theme / tone / mode from the server (follows the member across devices). */
export function useAppearance() {
  return useQuery({ queryKey: appearanceKey, queryFn: settingsApi.getAppearance });
}

export function useSaveAppearance() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.appearance,
    onSuccess: (_r, body) => {
      qc.setQueryData<Account.AccountAppearanceResponse>(appearanceKey, (prev) =>
        prev
          ? {
              appearance: {
                colorThemeId: body.colorThemeId !== undefined ? body.colorThemeId : prev.appearance.colorThemeId,
                appearanceMode: body.appearanceMode ?? prev.appearance.appearanceMode,
                brandTone: body.brandTone ?? prev.appearance.brandTone,
                profileBackground: body.profileBackground !== undefined ? body.profileBackground : prev.appearance.profileBackground,
              },
            }
          : prev,
      );
      // The profile header shows the background: refresh any cached profile.
      if (body.profileBackground !== undefined) void qc.invalidateQueries({ queryKey: ["profile"] });
    },
  });
}

/** Saved daily-digest settings from the server. */
export function useDigest() {
  return useQuery({ queryKey: digestKey, queryFn: settingsApi.getDigest });
}

/** Deactivate or delete: on success the server clears the cookies, so sign out locally too. */
export function useDeactivate() {
  const clearLocal = useSession((s) => s.clearLocal);
  return useMutation({ mutationFn: settingsApi.deactivate, onSuccess: clearLocal });
}

export function useDeleteAccount() {
  const clearLocal = useSession((s) => s.clearLocal);
  return useMutation({ mutationFn: settingsApi.remove, onSuccess: clearLocal });
}

/* ── Device cache of the appearance / digest choices (shown until the server values load, and offline). ── */

/** The 12 website themes (worldwecare.com/src/lib/theming.ts: id, name, blurb, light-mode brand). Translate with `t.msg`. */
export const THEMES: readonly { id: Account.AccountThemeId; name: Msg; blurb: Msg; swatch: string }[] = [
  { id: "sky", name: msg("mobile.settings.themeSky", "Sky"), blurb: msg("mobile.settings.themeSkyBlurb", "The original blue, with a clay accent."), swatch: themeSwatches.sky },
  { id: "grounded", name: msg("mobile.settings.themeGrounded", "Grounded"), blurb: msg("mobile.settings.themeGroundedBlurb", "Teal and clay. Steady."), swatch: themeSwatches.grounded },
  { id: "dusk", name: msg("mobile.settings.themeDusk", "Dusk"), blurb: msg("mobile.settings.themeDuskBlurb", "Indigo and coral. The boldest of the set."), swatch: themeSwatches.dusk },
  { id: "meadow", name: msg("mobile.settings.themeMeadow", "Meadow"), blurb: msg("mobile.settings.themeMeadowBlurb", "Green and honey. Growing things."), swatch: themeSwatches.meadow },
  { id: "ember", name: msg("mobile.settings.themeEmber", "Ember"), blurb: msg("mobile.settings.themeEmberBlurb", "Amber and deep brown. Lamplight."), swatch: themeSwatches.ember },
  { id: "plum", name: msg("mobile.settings.themePlum", "Plum"), blurb: msg("mobile.settings.themePlumBlurb", "Violet and rose. Quiet but not grey."), swatch: themeSwatches.plum },
  { id: "rose", name: msg("mobile.settings.themeRose", "Rose"), blurb: msg("mobile.settings.themeRoseBlurb", "Soft pink and sand. Gentle throughout."), swatch: themeSwatches.rose },
  { id: "slate", name: msg("mobile.settings.themeSlate", "Slate"), blurb: msg("mobile.settings.themeSlateBlurb", "Nearly no colour, for when you want none."), swatch: themeSwatches.slate },
  { id: "apricot", name: msg("mobile.settings.themeApricot", "Apricot"), blurb: msg("mobile.settings.themeApricotBlurb", "Warm orange and turquoise. Soft, not loud."), swatch: themeSwatches.apricot },
  { id: "citron", name: msg("mobile.settings.themeCitron", "Citron"), blurb: msg("mobile.settings.themeCitronBlurb", "Olive and honey. Late summer."), swatch: themeSwatches.citron },
  { id: "lagoon", name: msg("mobile.settings.themeLagoon", "Lagoon"), blurb: msg("mobile.settings.themeLagoonBlurb", "Blue-green, with honey."), swatch: themeSwatches.lagoon },
  { id: "mulberry", name: msg("mobile.settings.themeMulberry", "Mulberry"), blurb: msg("mobile.settings.themeMulberryBlurb", "Muted berry and turquoise. Quiet, with colour."), swatch: themeSwatches.mulberry },
];

/** Translate the label with `t.msg`. */
export const TONES: readonly { value: Account.AccountBrandTone; label: Msg }[] = [
  { value: 0, label: msg("mobile.settings.toneLightest", "Lightest") },
  { value: 1, label: msg("mobile.settings.toneLight", "Light") },
  { value: 2, label: msg("mobile.settings.toneDefault", "Default") },
  { value: 3, label: msg("mobile.settings.toneDeep", "Deep") },
  { value: 4, label: msg("mobile.settings.toneDeepest", "Deepest") },
];

export interface LocalAccountPrefs {
  themeId: Account.AccountThemeId;
  tone: Account.AccountBrandTone;
  digestEnabled: boolean;
  digestHour: number;
}

const DEFAULT_PREFS: LocalAccountPrefs = { themeId: "sky", tone: 2, digestEnabled: false, digestHour: 8 };
const PREFS_KEY = "accountPrefs";

function isPrefs(v: unknown): v is LocalAccountPrefs {
  if (typeof v !== "object" || v === null) return false;
  const o = v as Record<string, unknown>;
  return (
    typeof o.themeId === "string" &&
    typeof o.tone === "number" &&
    typeof o.digestEnabled === "boolean" &&
    typeof o.digestHour === "number"
  );
}

/** Last-known appearance theme / tone / digest choices on this device. */
export function useLocalAccountPrefs() {
  const [prefs, setPrefs] = useState<LocalAccountPrefs>(DEFAULT_PREFS);
  useEffect(() => {
    void getJson(PREFS_KEY, isPrefs).then((p) => {
      if (p) setPrefs(p);
    });
  }, []);
  const update = (patch: Partial<LocalAccountPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      void setJson(PREFS_KEY, next);
      return next;
    });
  };
  return [prefs, update] as const;
}

export function useSaveDigest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.digest,
    onSuccess: (r) => qc.setQueryData<Account.AccountDigestResponse>(digestKey, r),
  });
}

/** Push / email switches per notification group (social, messages, events…). */
export function useNotificationPrefs() {
  return useQuery({ queryKey: notificationPrefsKey, queryFn: settingsApi.getNotificationPrefs });
}

/**
 * Saves one or more switches. The screen shows the change at once; a failed
 * save puts the old value back (the caller toasts the error).
 */
export function useSaveNotificationPrefs() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: notificationPrefsKey,
    mutationFn: settingsApi.notificationPrefs,
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: notificationPrefsKey });
      const prev = qc.getQueryData<NotificationSettings.PrefsResponse>(notificationPrefsKey);
      if (prev) {
        qc.setQueryData<NotificationSettings.PrefsResponse>(notificationPrefsKey, {
          ...prev,
          prefs: { push: { ...prev.prefs.push, ...body.push }, email: { ...prev.prefs.email, ...body.email } },
        });
      }
      return { prev };
    },
    onError: (_e, body, ctx) => {
      // Put back only the switches this save touched.
      const prev = ctx?.prev;
      if (!prev) return;
      qc.setQueryData<NotificationSettings.PrefsResponse>(notificationPrefsKey, (cur) => {
        if (!cur) return prev;
        const push = { ...cur.prefs.push };
        const email = { ...cur.prefs.email };
        for (const g of Object.keys(body.push ?? {}) as NotificationSettings.Group[]) push[g] = prev.prefs.push[g];
        for (const g of Object.keys(body.email ?? {}) as NotificationSettings.Group[]) email[g] = prev.prefs.email[g];
        return { ...cur, prefs: { push, email } };
      });
    },
    onSuccess: (r) => {
      // Quick taps overlap: an earlier answer would undo a later switch on screen.
      if (qc.isMutating({ mutationKey: notificationPrefsKey }) <= 1) qc.setQueryData<NotificationSettings.PrefsResponse>(notificationPrefsKey, r);
    },
  });
}

/** How sensitive posts, broadcasts and help requests are shown to this member. */
export function useSensitivePref() {
  return useQuery({ queryKey: sensitivePrefKey, queryFn: settingsApi.getSensitivePref });
}

/**
 * Saves the choice. The screen shows it at once; a failed save puts the old
 * one back (the caller toasts the error). Feeds and lists refetch, since what
 * they show (or leave out) follows the choice.
 */
export function useSaveSensitivePref() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: sensitivePrefKey,
    mutationFn: settingsApi.sensitivePref,
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: sensitivePrefKey });
      const prev = qc.getQueryData<ContentWarnings.SettingResponse>(sensitivePrefKey);
      qc.setQueryData<ContentWarnings.SettingResponse>(sensitivePrefKey, body);
      return { prev };
    },
    onError: (_e, _body, ctx) => {
      if (ctx?.prev) qc.setQueryData<ContentWarnings.SettingResponse>(sensitivePrefKey, ctx.prev);
    },
    onSuccess: (r) => {
      if (qc.isMutating({ mutationKey: sensitivePrefKey }) <= 1) qc.setQueryData<ContentWarnings.SettingResponse>(sensitivePrefKey, r);
      void qc.invalidateQueries({ queryKey: queryKeys.feed.all });
      void qc.invalidateQueries({ queryKey: ["live"] });
      void qc.invalidateQueries({ queryKey: ["cavalry"] });
      void qc.invalidateQueries({ queryKey: ["profile"] });
      void qc.invalidateQueries({ queryKey: ["saved"] });
    },
  });
}

/* Security (sign-in history) and privacy settings. */
export * from "./privacy";
