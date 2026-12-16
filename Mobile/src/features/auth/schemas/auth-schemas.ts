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

/** Whole years from a "YYYY-MM-DD" date to today; null if it isn't a real date. Same as signup-rules.ts ageFrom. */
export function ageFrom(value: string, today = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) return null;
  let age = today.getUTCFullYear() - y;
  if (today.getUTCMonth() + 1 < mo || (today.getUTCMonth() + 1 === mo && today.getUTCDate() < d)) age -= 1;
  return age;
}

/** Typing help: digits only, dashes added as they go (2001-05-09). */
export function typeDate(v: string): string {
  const d = v.replace(/\D/g, "").slice(0, 8);
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8)].filter(Boolean).join("-");
}

function dobField(t: TFunction) {
  return z
    .string()
    .trim()
    .min(1, t("mobile.auth.dobRequired", "Enter your date of birth."))
    .superRefine((v, ctx) => {
      const age = ageFrom(v);
      if (age === null || age > 120) ctx.addIssue({ code: "custom", message: t("mobile.auth.dobInvalid", "Use the form YYYY-MM-DD, e.g. 1990-04-23.") });
      else if (age < 0) ctx.addIssue({ code: "custom", message: t("mobile.auth.dobFuture", "That date is in the future.") });
      else if (age < 18)
        ctx.addIssue({
          code: "custom",
          message: t("mobile.auth.dobUnder18", "You need to be 18 or older to have your own account. A parent or guardian can sign up and add you from their Family page."),
        });
    });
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
      dateOfBirth: dobField(t),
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

const KEYBOARD_RUNS = ["01234567890", "9876543210", "abcdefghijklmnopqrstuvwxyz", "qwertyuiop", "asdfghjkl", "zxcvbnm"];
const COMMON_PASSWORDS = ["password", "passw0rd", "welcome", "letmein", "iloveyou", "admin", "qwerty", "monkey", "dragon", "football"];

/** Length-first estimate, same rules as the website meter. A hint only; nothing is rejected for scoring low. */
export function passwordStrength(password: string, t: TFunction): PasswordStrength {
  if (!password) return { score: 0, label: "", advice: null };
  const len = password.length;
  const variety = [/[a-z]/, /[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((re) => re.test(password)).length;
  // Only the WHOLE password counts: "Dragonfly!River9" is fine, "Password@2024" is not.
  const lowered = password.toLowerCase();
  const repeated = /^(.)\1+$/.test(password);
  const sequential = KEYBOARD_RUNS.some((run) => run.includes(lowered));
  const core = lowered.replace(/^[^a-z]+|[^a-z]+$/g, "");
  const common = COMMON_PASSWORDS.includes(core);
  if (repeated || sequential || common) {
    return {
      score: 0,
      label: t("mobile.auth.strengthGuessable", "Too easy to guess"),
      advice: t("mobile.auth.strengthGuessableAdvice", "That's one of the first things anyone would try."),
    };
  }

  let score = 0;
  if (len >= MIN_PASSWORD) score += 1;
  if (variety >= 3 && len >= MIN_PASSWORD) score += 1;
  if (len >= 12) score += 1;
  if (len >= 16 || (variety === 4 && len >= 10)) score += 1;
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
