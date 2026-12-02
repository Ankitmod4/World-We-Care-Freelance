/**
 * The one HTTP client for the backend.
 *
 * Auth: the backend uses HttpOnly cookies (wwc-user-session, wwc-user-verified).
 * React Native's native networking stores and resends cookies per host
 * automatically, so every request uses `credentials: "include"` and the app never
 * touches the token itself. If the backend later adds bearer tokens, only this
 * file changes (see README → Auth).
 */
import { env } from "@/config/env";
import { getRequestLocale } from "@/lib/i18n/current";
import { ApiError } from "./errors";

export type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  query?: Query;
  /** Plain object → JSON. FormData → multipart (uploads). */
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** "json" (default) parses the body; "none" ignores it (e.g. logout's 303 redirect). */
  parse?: "json" | "none";
  /** Override the default timeout (long admin jobs: ffmpeg install, translate). */
  timeoutMs?: number;
}

type UnauthorizedListener = () => void;
let onUnauthorized: UnauthorizedListener | null = null;
let onNeedsVerification: UnauthorizedListener | null = null;

/** Registered once by the session store, so any 401 signs the user out everywhere. */
export function setUnauthorizedHandler(fn: UnauthorizedListener | null) {
  onUnauthorized = fn;
}

/**
 * Registered once by the root layout. Called for ANY 403 carrying
 * `needsVerification: true` (the middleware's unconfirmed-email gate,
 * platform.md § D), not only the profile load — so a session whose
 * verified claim went missing lands on the verify-email screen from
 * wherever the member was.
 */
export function setNeedsVerificationHandler(fn: UnauthorizedListener | null) {
  onNeedsVerification = fn;
}

/**
 * Session side effects for a failed member call. `request()` runs this for
 * every error; callers that talk to the API without it (raw XHR/fetch
 * uploads) should call it too.
 */
export function reportApiError(path: string, error: ApiError) {
  // The admin API runs on its own session (see admin-content.md): a 401 or
  // 403 there says nothing about the member session.
  if (path.startsWith("/api/admin")) return;
  if (error.isUnauthorized) onUnauthorized?.();
  else if (error.status === 403 && error.needsVerification) onNeedsVerification?.();
}

export function buildUrl(path: string, query?: Query): string {
  const url = `${env.apiUrl}${path.startsWith("/") ? path : `/${path}`}`;
  if (!query) return url;
  const qs = Object.entries(query)
    .filter(([, v]) => v !== undefined && v !== null && v !== "")
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
  return qs ? `${url}?${qs}` : url;
}

function localeHeader(): Record<string, string> {
  const locale = getRequestLocale();
  return locale && locale !== "en" ? { "x-wwc-locale": locale } : {};
}

export async function request<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { method = "GET", query, body, headers, signal, parse = "json", timeoutMs } = opts;

  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs ?? env.requestTimeoutMs);
  signal?.addEventListener("abort", () => controller.abort());

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      credentials: "include",
      headers: {
        Accept: "application/json",
        ...(body !== undefined && !isForm ? { "Content-Type": "application/json" } : {}),
        // The app language, for routes that localise (today: translate-content's
        // default target). Omitted for English — the server's default — so
        // English web dev requests stay simple (no CORS preflight).
        ...localeHeader(),
        ...headers,
      },
      body: body === undefined ? undefined : isForm ? (body as FormData) : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(0, "Network request failed");
  } finally {
    clearTimeout(timer);
  }

  if (parse === "none" && res.status < 400) return undefined as T;

  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null; // HTML error page or empty body
    }
  }

  if (!res.ok) {
    const errBody = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    const message = typeof errBody?.error === "string" ? errBody.error : `Request failed (${res.status})`;
    const error = new ApiError(res.status, message, errBody);
    // A 401 from the admin API means the *admin* cookie is missing or expired;
    // it must not sign the member out (separate sessions, see admin-content.md).
    reportApiError(path, error);
    throw error;
  }

  return data as T;
}

/** Shorthand helpers used by the feature `api/` files. */
export const api = {
  get: <T>(path: string, query?: Query, signal?: AbortSignal) => request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: "POST", body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: "PATCH", body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: "PUT", body }),
  delete: <T>(path: string, body?: unknown) => request<T>(path, { method: "DELETE", body }),
};
