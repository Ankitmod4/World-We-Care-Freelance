/**
 * Sends a file with XMLHttpRequest instead of fetch. Expo's fetch can't send
 * local files (`{ uri, name, type }`) on iOS and Android; React Native's XHR
 * streams them from disk, reports progress and can be cancelled.
 */
import { ApiError, buildUrl, reportApiError } from "@/lib/api";
import { getRequestLocale } from "@/lib/i18n/current";

export interface XhrUploadOptions {
  headers?: Record<string, string>;
  /** Upload progress, 0–1 (only when the platform reports it). */
  onProgress?: (fraction: number) => void;
  /** Aborts the upload (Cancel). The promise then rejects with an ApiError of status 0. */
  signal?: AbortSignal;
}

/** Thrown when the caller aborted the upload. */
export const isUploadAborted = (e: unknown) => e instanceof ApiError && e.body?.aborted === true;

function parseReply(text: string): Record<string, unknown> | null {
  if (!text) return null;
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/** POSTs `body` (a file, blob or form) and returns the JSON reply. Failures become ApiErrors, as in `request()`. */
export function xhrUpload<T>(path: string, body: XMLHttpRequestBodyInit | { uri: string }, opts: XhrUploadOptions = {}): Promise<T> {
  const { headers, onProgress, signal } = opts;
  const cancelled = () => new ApiError(0, "Cancelled", { aborted: true });
  if (signal?.aborted) return Promise.reject(cancelled());

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    const done = () => signal?.removeEventListener("abort", onAbort);
    signal?.addEventListener("abort", onAbort);

    xhr.open("POST", buildUrl(path));
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    const locale = getRequestLocale();
    if (locale && locale !== "en") xhr.setRequestHeader("x-wwc-locale", locale);
    for (const [k, v] of Object.entries(headers ?? {})) xhr.setRequestHeader(k, v);

    if (onProgress && xhr.upload) {
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) onProgress(Math.min(1, e.loaded / e.total));
      };
    }
    xhr.onload = () => {
      done();
      const data = parseReply(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300 && data) return resolve(data as T);
      const error = new ApiError(xhr.status, typeof data?.error === "string" ? data.error : `Upload failed (${xhr.status})`, data);
      // This bypasses request(): let 401 / needsVerification reach the session handlers too.
      reportApiError(path, error);
      reject(error);
    };
    xhr.onerror = () => {
      done();
      reject(new ApiError(0, "Network request failed"));
    };
    xhr.onabort = () => {
      done();
      reject(cancelled());
    };
    xhr.send(body as XMLHttpRequestBodyInit);
  });
}
