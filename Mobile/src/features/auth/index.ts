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
export { AuthShell, type AuthShellProps } from "./components/AuthShell";
export { AuthHero } from "./components/AuthHero";
export { FormError } from "./components/FormError";
export { PasswordStrengthMeter } from "./components/PasswordStrengthMeter";
