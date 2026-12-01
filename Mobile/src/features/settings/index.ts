/**
 * Account settings. Contract: worldwecare.com/docs/features/account.md (Settings).
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, queryKeys, request } from "@/lib/api";
import { getJson, setJson } from "@/lib/utils/storage";
import { useSession } from "@/features/auth";
import type { Account } from "@/types/api-types";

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
};

export function useSettings() {
  return useQuery({ queryKey: queryKeys.settings.all, queryFn: settingsApi.get });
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
              },
            }
          : prev,
      );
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

/** The 12 website themes (worldwecare.com/src/lib/theming.ts: id, name, blurb, light-mode brand). */
export const THEMES: readonly { id: Account.AccountThemeId; name: string; blurb: string; swatch: string }[] = [
  { id: "sky", name: "Sky", blurb: "The original blue, with a clay accent.", swatch: "#1777b8" },
  { id: "grounded", name: "Grounded", blurb: "Teal and clay. Steady.", swatch: "#008974" },
  { id: "dusk", name: "Dusk", blurb: "Indigo and coral. The boldest of the set.", swatch: "#6b64ba" },
  { id: "meadow", name: "Meadow", blurb: "Green and honey. Growing things.", swatch: "#298646" },
  { id: "ember", name: "Ember", blurb: "Amber and deep brown. Lamplight.", swatch: "#a75c00" },
  { id: "plum", name: "Plum", blurb: "Violet and rose. Quiet but not grey.", swatch: "#8e57a5" },
  { id: "rose", name: "Rose", blurb: "Soft pink and sand. Gentle throughout.", swatch: "#af4c60" },
  { id: "slate", name: "Slate", blurb: "Nearly no colour, for when you want none.", swatch: "#5c7588" },
  { id: "apricot", name: "Apricot", blurb: "Warm orange and turquoise. Soft, not loud.", swatch: "#ba6f5c" },
  { id: "citron", name: "Citron", blurb: "Olive and honey. Late summer.", swatch: "#8e894a" },
  { id: "lagoon", name: "Lagoon", blurb: "Blue-green, with honey.", swatch: "#1d97a3" },
  { id: "mulberry", name: "Mulberry", blurb: "Muted berry and turquoise. Quiet, with colour.", swatch: "#af6d97" },
];

export const TONES: readonly { value: Account.AccountBrandTone; label: string }[] = [
  { value: 0, label: "Lightest" },
  { value: 1, label: "Light" },
  { value: 2, label: "Default" },
  { value: 3, label: "Deep" },
  { value: 4, label: "Deepest" },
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
