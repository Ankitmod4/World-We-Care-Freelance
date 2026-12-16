import { useEffect } from "react";
import { AppState } from "react-native";
import { useMutation, useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { queryKeys } from "@/lib/api";
import { authApi } from "../api/auth-api";
import type { LoginForm, SignupForm } from "../schemas/auth-schemas";
import { useSession } from "../store/session-store";

/**
 * Signed in but the email isn't confirmed yet: open "Check your email". The
 * auth gate hides the sign-in pages on its own, but doesn't pick this page.
 */
function toVerifyIfNeeded<S extends string>(status: S): S {
  if (status === "unverified") setTimeout(() => router.replace("/verify-email"), 0);
  return status;
}

export function useLogin() {
  const afterSignIn = useSession((s) => s.afterSignIn);
  return useMutation({
    mutationFn: async (form: LoginForm) => {
      await authApi.login({ email: form.email.trim().toLowerCase(), password: form.password });
      return toVerifyIfNeeded(await afterSignIn());
    },
  });
}

export function useCaptcha() {
  // Never swap the question under the user's fingers: no refetch on focus/reconnect.
  // A stale token is fine — signup answers newChallenge and the screen reloads it.
  return useQuery({
    queryKey: queryKeys.auth.captcha,
    queryFn: authApi.captcha,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useCountries() {
  return useQuery({
    queryKey: ["geo", "countries"],
    queryFn: async () => (await authApi.countries()).items,
    staleTime: 60 * 60_000,
  });
}

export function useSignup() {
  const afterSignIn = useSession((s) => s.afterSignIn);
  return useMutation({
    mutationFn: async ({ form, captchaToken }: { form: SignupForm; captchaToken: string }) => {
      const res = await authApi.signup({
        displayName: form.displayName.trim(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        countryId: form.countryId,
        dateOfBirth: form.dateOfBirth.trim(),
        acceptedTerms: true,
        captchaToken,
        captchaAnswer: form.captchaAnswer.trim(),
      });
      toVerifyIfNeeded(await afterSignIn());
      return res;
    },
  });
}

export function useForgotPassword() {
  return useMutation({ mutationFn: (email: string) => authApi.forgotPassword({ email: email.trim().toLowerCase() }) });
}

export function usePendingEmail() {
  return useMutation({
    mutationFn: (body: { email: string; currentPassword: string }) =>
      authApi.pendingEmail({ email: body.email.trim().toLowerCase(), currentPassword: body.currentPassword }),
  });
}

export function useResetPassword() {
  return useMutation({ mutationFn: authApi.resetPassword });
}

/** Emailed /verify link opened in the app. */
export function useVerifyEmailLink() {
  return useMutation({ mutationFn: authApi.verifyEmail });
}

/** Emailed /verify-email-change link opened in the app. */
export function useConfirmEmailChangeLink() {
  return useMutation({ mutationFn: authApi.confirmEmailChange });
}

export function useResendVerification() {
  return useMutation({ mutationFn: authApi.resendVerification });
}

/**
 * While the verify-email gate is open, check every 15 s and whenever the app
 * returns to the foreground (the user confirms in their mail app, then comes back).
 */
export function useVerificationPolling(enabled: boolean) {
  const afterSignIn = useSession((s) => s.afterSignIn);

  useEffect(() => {
    if (!enabled) return;
    const check = () => void afterSignIn();
    const timer = setInterval(check, 15_000);
    const sub = AppState.addEventListener("change", (s) => s === "active" && check());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [enabled, afterSignIn]);
}
