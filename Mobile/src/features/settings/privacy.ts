/**
 * Settings → Security (sign-in history, sign out of other devices) and
 * Settings → Privacy (private profile, who can message me).
 * Contract: worldwecare.com/src/app/api/user/settings/{security,privacy}.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, queryKeys } from "@/lib/api";
import type { Account } from "@/types/api-types";

export const privacyApi = {
  /** Recent sign-ins and failed attempts, newest first (up to 20). */
  signIns: () => api.get<Account.AccountSecurityResponse>("/api/user/settings/security"),
  /** Revokes every other session; the server re-issues this device's cookie. */
  signOutOthers: () => api.post<Account.AccountSignOutOthersResponse>("/api/user/settings/security/sign-out-others", {}),
  get: () => api.get<Account.AccountPrivacyResponse>("/api/user/settings/privacy"),
  save: (body: Account.AccountPrivacyRequest) => api.patch<Account.AccountPrivacyResponse>("/api/user/settings/privacy", body),
};

const signInsKey = [...queryKeys.settings.all, "sign-ins"] as const;
const privacyKey = [...queryKeys.settings.all, "privacy"] as const;

export function useSignIns() {
  return useQuery({ queryKey: signInsKey, queryFn: privacyApi.signIns });
}

export function useSignOutOthers() {
  return useMutation({ mutationFn: privacyApi.signOutOthers });
}

export function usePrivacy() {
  return useQuery({ queryKey: privacyKey, queryFn: privacyApi.get });
}

/** Shows the change at once; a failed save puts the old values back (the caller toasts the error). */
export function useSavePrivacy() {
  const qc = useQueryClient();
  return useMutation({
    mutationKey: privacyKey,
    mutationFn: privacyApi.save,
    onMutate: async (body) => {
      await qc.cancelQueries({ queryKey: privacyKey });
      const prev = qc.getQueryData<Account.AccountPrivacyResponse>(privacyKey);
      if (prev) qc.setQueryData<Account.AccountPrivacyResponse>(privacyKey, { privacy: { ...prev.privacy, ...body } });
      return { prev };
    },
    onError: (_e, _body, ctx) => {
      if (ctx?.prev) qc.setQueryData<Account.AccountPrivacyResponse>(privacyKey, ctx.prev);
    },
    onSuccess: (r) => {
      if (qc.isMutating({ mutationKey: privacyKey }) <= 1) qc.setQueryData<Account.AccountPrivacyResponse>(privacyKey, r);
    },
  });
}
