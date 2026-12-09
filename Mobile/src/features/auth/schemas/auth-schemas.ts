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
    .min(1, t("mobile.auth.emailAddPlease", "Please add your email so we can confirm it's you."))
    .max(200, t("mobile.auth.emailTooLong", "That email is too long."))
    .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, t("mobile.auth.emailInvalid", "That doesn't look like an email address."));
}

function passwordField(t: TFunction) {
  return z
    .string()
    .min(1, t("mobile.auth.passwordChoose", "Choose a password."))
    .min(MIN_PASSWORD, t("mobile.auth.passwordUseAtLeast", "Use at least {min} characters.", { min: MIN_PASSWORD }))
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
      captchaAnswer: z
        .string()
        .trim()
        .min(1, t("mobile.auth.captchaRequired", "Answer the question."))
        .regex(/^-?\d{1,4}$/, t("mobile.auth.captchaNumber", "Type the answer as a number.")),
      acceptedTerms: z.boolean().refine((v) => v, t("mobile.auth.termsAgeRequired", "Please confirm you're 18 or older and accept the terms.")),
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

/* ── password strength (port of worldwecare.com/src/lib/signup-rules.ts → passwordStrength) ── */

export type StrengthLevel = 0 | 1 | 2 | 3 | 4;
export interface PasswordStrength {
  score: StrengthLevel;
  /** "" for an empty password. */
  label: string;
  /** What would most improve it, or null once it's strong. */
  advice: string | null;
}

/** Length-first estimate, same rules as the website meter. A hint only; nothing is rejected for scoring low. */
export function passwordStrength(password: string, t: TFunction): PasswordStrength {
  if (!password) return { score: 0, label: "", advice: null };
  const len = password.length;
  const variety = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  const repeated = /^(.)\1+$/.test(password);
  const sequential = /^(?:0123|1234|2345|abcd|qwer|asdf)/i.test(password);
  const common = /^(?:password|passw0rd|welcome|letmein|iloveyou|admin|qwerty|monkey|dragon|football|123456)/i.test(password);
  if (repeated || sequential || common) {
    return {
      score: 0,
      label: t("mobile.auth.strengthGuessable", "Too easy to guess"),
      advice: t("mobile.auth.strengthGuessableAdvice", "That's one of the first things anyone would try."),
    };
  }

  let score = 0;
  if (len >= MIN_PASSWORD) score += 1;
  if (len >= 12) score += 1;
  if (len >= 16) score += 1;
  if (variety >= 3 && len >= MIN_PASSWORD) score += 1;
  if (len < MIN_PASSWORD) score = 0;
  const clamped = Math.min(4, score) as StrengthLevel;

  const labels = [
    t("mobile.auth.strengthTooShort", "Too short"),
    t("mobile.auth.strengthWeak", "Weak"),
    t("mobile.auth.strengthFair", "Fair"),
    t("mobile.auth.strengthGood", "Good"),
    t("mobile.auth.strengthStrong", "Strong"),
  ];
  let advice: string | null = null;
  if (len < MIN_PASSWORD) {
    advice = t.plural("mobile.auth.strengthMoreChars", MIN_PASSWORD - len, {
      one: "{count} more character to go.",
      other: "{count} more characters to go.",
    });
  } else if (len < 12) advice = t("mobile.auth.strengthLonger", "Longer is the easiest way to make it stronger.");
  else if (variety < 3) advice = t("mobile.auth.strengthVariety", "A capital, a number or a symbol would help.");
  else if (clamped < 4) advice = t("mobile.auth.strengthNearly", "Nearly there — a few more characters.");

  return { score: clamped, label: labels[clamped] ?? "", advice };
}
