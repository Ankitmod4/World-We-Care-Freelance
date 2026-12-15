import { getT } from "@/lib/i18n/current";

/** Every failed API call is thrown as an ApiError, so screens handle one shape. */
export class ApiError extends Error {
  readonly status: number;
  /** True when the middleware blocked the call because the email is not confirmed. */
  readonly needsVerification: boolean;
  /** The parsed JSON error body, when the server sent one. */
  readonly body: Record<string, unknown> | null;

  constructor(status: number, message: string, body: Record<string, unknown> | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.body = body;
    this.needsVerification = body?.needsVerification === true;
  }

  /** A machine-readable reason some refusals carry (e.g. "RECORDING_CONSENT"), or null. */
  get code(): string | null {
    return typeof this.body?.code === "string" ? this.body.code : null;
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  get isNetworkError() {
    return this.status === 0;
  }
}

export function isApiError(e: unknown): e is ApiError {
  return e instanceof ApiError;
}

/**
 * A short, user-facing message for any thrown value, in the app language.
 * Server messages are looked up by their English (`t.server`, same keys
 * as the website), so a translated refusal shows translated.
 */
export function errorMessage(e: unknown, fallback?: string): string {
  const t = getT();
  const fb = fallback ?? t("mobile.common.errorGeneric", "Something went wrong. Please try again.");
  if (isApiError(e)) {
    if (e.isNetworkError) return t("mobile.common.errorOffline", "Can't reach World We Care. Check your connection.");
    return e.message ? t.server(e.message) : fb;
  }
  return fb;
}
