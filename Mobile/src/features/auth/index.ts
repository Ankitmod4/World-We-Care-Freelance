/** Public surface of the auth feature. Screens import from here, not from deep paths. */
export { authApi, type Country } from "./api/auth-api";
export { useSession, type SessionStatus } from "./store/session-store";
export {
  useLogin,
  useSignup,
  useCaptcha,
  useCountries,
  useForgotPassword,
  useResendVerification,
  usePendingEmail,
  useResetPassword,
  useVerificationPolling,
  useVerifyEmailLink,
  useConfirmEmailChangeLink,
} from "./hooks/use-auth";
export * from "./schemas/auth-schemas";
export { CountryPicker } from "./components/CountryPicker";
export { AuthShell, AuthLinkLine, AUTH_MAX_WIDTH, useAuthGutter, type AuthShellProps } from "./components/AuthShell";
export { AuthField, type AuthFieldProps } from "./components/AuthField";
export { AuthBanner } from "./components/AuthBanner";
export { FormError } from "./components/FormError";
export { HumanCheck } from "./components/HumanCheck";
export { GuidelinesCheck } from "./components/GuidelinesCheck";
export { LanguagePill } from "./components/LanguagePill";
export { PasswordChecks } from "./components/PasswordChecks";
export { WelcomeOrbit } from "./components/WelcomeOrbit";
export { PasswordStrengthMeter } from "./components/PasswordStrengthMeter";
export { canOpenMail, openMail } from "./lib/open-mail";
