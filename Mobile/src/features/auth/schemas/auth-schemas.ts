/**
 * Form validation. Limits copied from worldwecare.com/src/lib/signup-rules.ts
 * so the app shows the same messages the server would return.
 *
 * Translated: messages come from `t`, so build each schema in the component
 * with `useMemo(() => makeXSchema(t), [t])` (docs/i18n.md → zod).
 */
import { z } from "zod";
import { msg, type TFunction } from "@/lib/i18n";

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 200;
export const MIN_NAME = 2;
export const MAX_NAME = 40;

function emailField(t: TFunction) {
  return z
    .string()
    .trim()
    .min(1, t("mobile.auth.emailRequired", "We need an email to reach you."))
    .max(200, t("mobile.auth.emailTooLong", "That email is too long."))
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, t("mobile.auth.emailInvalid", "That doesn't look like an email address."));
}

function passwordField(t: TFunction) {
  return z
    .string()
    .min(1, t("mobile.auth.passwordChoose", "Choose a password."))
    .min(MIN_PASSWORD, t("mobile.auth.minChars", "At least {min} characters.", { min: MIN_PASSWORD }))
    .max(MAX_PASSWORD, t("mobile.auth.maxChars", "{max} characters at most.", { max: MAX_PASSWORD }));
}

function displayNameField(t: TFunction) {
  return z
    .string()
    .trim()
    .min(MIN_NAME, t("mobile.auth.minChars", "At least {min} characters.", { min: MIN_NAME }))
    .max(MAX_NAME, t("mobile.auth.maxChars", "{max} characters at most.", { max: MAX_NAME }));
}

export function makeLoginSchema(t: TFunction) {
  return z.object({
    email: emailField(t),
    password: z.string().min(1, t("mobile.auth.passwordRequired", "Enter your password.")),
  });
}

/** English-only version, kept for the `LoginForm` type. */
export const loginSchema = z.object({
  email: z.string().trim().min(1).max(200),
  password: z.string().min(1, "Enter your password."),
});
export type LoginForm = z.infer<typeof loginSchema>;

export function makeSignupSchema(t: TFunction) {
  return z
    .object({
      displayName: z
        .string()
        .trim()
        .min(1, t("mobile.auth.nameRequired", "Pick a name people will see."))
        .min(MIN_NAME, t("mobile.auth.minChars", "At least {min} characters.", { min: MIN_NAME }))
        .max(MAX_NAME, t("mobile.auth.maxChars", "{max} characters at most.", { max: MAX_NAME })),
      email: emailField(t),
      password: passwordField(t),
      confirmPassword: z.string().min(1, t("mobile.auth.confirmRequired", "Type it once more.")),
      countryId: z.string().min(1, t("mobile.auth.countryRequired", "Choose your country.")),
      captchaAnswer: z.string().trim().min(1, t("mobile.auth.captchaRequired", "Answer the question.")),
      acceptedTerms: z.boolean().refine((v) => v, t("mobile.auth.termsRequired", "Please accept the terms to continue.")),
    })
    .refine((f) => f.password === f.confirmPassword, {
      path: ["confirmPassword"],
      message: t("mobile.auth.passwordsDontMatch", "These don't match."),
    });
}
export type SignupForm = z.infer<ReturnType<typeof makeSignupSchema>>;

/** Fields on each sign-up step, validated before moving on. Labels: `t.msg(step.label)`. */
export const SIGNUP_STEPS = [
  { label: msg("mobile.auth.stepAccount", "Account"), fields: ["email", "password", "confirmPassword"] },
  { label: msg("mobile.auth.stepProfile", "Profile"), fields: ["displayName", "countryId", "captchaAnswer", "acceptedTerms"] },
] as const satisfies readonly { label: { key: string; english: string }; fields: readonly (keyof SignupForm)[] }[];

export function makeForgotPasswordSchema(t: TFunction) {
  return z.object({ email: emailField(t) });
}
export type ForgotPasswordForm = z.infer<ReturnType<typeof makeForgotPasswordSchema>>;

/** New password + confirmation (reset password, change password). */
function newPasswordPair(t: TFunction) {
  return {
    password: passwordField(t),
    confirm: z.string().min(1, t("mobile.auth.confirmRequired", "Type it once more.")),
  };
}

export function makeResetPasswordSchema(t: TFunction) {
  return z
    .object(newPasswordPair(t))
    .refine((f) => f.password === f.confirm, { path: ["confirm"], message: t("mobile.auth.passwordsDontMatch", "These don't match.") });
}
export type ResetPasswordForm = z.infer<ReturnType<typeof makeResetPasswordSchema>>;

export function makeChangePasswordSchema(t: TFunction) {
  return z
    .object({
      currentPassword: z.string().min(1, t("mobile.auth.currentPasswordRequired", "Enter your current password.")),
      ...newPasswordPair(t),
    })
    .refine((f) => f.password === f.confirm, { path: ["confirm"], message: t("mobile.auth.passwordsDontMatch", "These don't match.") })
    .refine((f) => f.password !== f.currentPassword, {
      path: ["password"],
      message: t("mobile.auth.passwordSameAsCurrent", "That's the password you already have."),
    });
}
export type ChangePasswordForm = z.infer<ReturnType<typeof makeChangePasswordSchema>>;

export function makeEmailChangeSchema(t: TFunction) {
  return z.object({
    email: emailField(t),
    currentPassword: z.string().min(1, t("mobile.auth.currentPasswordRequired", "Enter your current password.")),
  });
}
export type EmailChangeForm = z.infer<ReturnType<typeof makeEmailChangeSchema>>;

/** Profile edit uses the signup name rule (2–40) everywhere in the app. */
export function makeProfileSchema(t: TFunction) {
  return z.object({
    displayName: displayNameField(t),
    bio: z.string().max(600, t("mobile.auth.bioTooLong", "Bio is too long (max {max}).", { max: 600 })),
    location: z.string().max(100, t("mobile.auth.locationTooLong", "Location is too long.")),
  });
}
export type ProfileForm = z.infer<ReturnType<typeof makeProfileSchema>>;
