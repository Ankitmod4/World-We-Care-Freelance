import { AuthBanner } from "./AuthBanner";

/** Server error shown above a form's submit button. Announced to screen readers. */
export function FormError({ message }: { message: string }) {
  return <AuthBanner message={message} icon="error-outline" />;
}
