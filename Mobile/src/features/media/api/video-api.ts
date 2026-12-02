/**
 * Member video upload (feed.md → Uploads → Video upload / status / discard).
 * POST /api/user/upload/video with the RAW file body + `x-filename` (not
 * multipart) → { ok, id }. Poll GET /api/user/upload/video/[id] until READY or
 * FAILED (each poll also drives the server's queue). DELETE discards it.
 * Email verification is required (403 otherwise).
 */
import * as ImagePicker from "expo-image-picker";
import { ApiError, api, buildUrl, reportApiError, request } from "@/lib/api";
import { getT } from "@/lib/i18n";
import type { Feed } from "@/types/api-types";

export interface PickedVideo {
  uri: string;
  name: string;
  mimeType: string;
  /** Seconds, when the picker knows it. */
  durationSec: number | null;
  sizeBytes: number | null;
}

export async function pickMemberVideo(): Promise<PickedVideo | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], quality: 1 });
  if (res.canceled) return null;
  const a = res.assets[0];
  if (!a) return null;
  return {
    uri: a.uri,
    name: a.fileName ?? "video.mp4",
    mimeType: a.mimeType ?? "video/mp4",
    durationSec: typeof a.duration === "number" ? Math.round(a.duration / 1000) : null,
    sizeBytes: typeof a.fileSize === "number" ? a.fileSize : null,
  };
}

export const videoApi = {
  limits: () => api.get<Feed.FeedVideoLimitsResponse>("/api/user/upload/video"),
  status: (id: string) => api.get<Feed.FeedVideoStatusResponse>(`/api/user/upload/video/${encodeURIComponent(id)}`),
  discard: (id: string) => request<Feed.FeedVideoDiscardResponse>(`/api/user/upload/video/${encodeURIComponent(id)}`, { method: "DELETE" }),
};

/** Checks the picked file against the server limits; returns an error message or null. */
export function checkVideoLimits(v: PickedVideo, limits: Feed.FeedVideoLimitsResponse): string | null {
  const t = getT();
  // Server allow-list (src/lib/video-upload.ts): video/*, application/octet-stream, application/mp4.
  const mime = (v.mimeType || "application/octet-stream").toLowerCase();
  if (!mime.startsWith("video/") && mime !== "application/octet-stream" && mime !== "application/mp4") {
    return t("mobile.media.videoTypeUnsupported", "That file isn't a video we can use. Choose an MP4, MOV or other video file.");
  }
  if (v.sizeBytes && v.sizeBytes > limits.maxMB * 1024 * 1024) return t("mobile.media.videoTooBig", "That video is over {mb} MB.", { mb: t.number(limits.maxMB) });
  if (v.durationSec && limits.maxSeconds && v.durationSec > limits.maxSeconds) {
    const m = Math.floor(limits.maxSeconds / 60);
    const s = limits.maxSeconds % 60;
    const length = m && s ? t("mobile.media.minSec", "{min} min {sec} s", { min: m, sec: s }) : m ? t("mobile.media.min", "{min} min", { min: m }) : t("mobile.media.sec", "{sec} s", { sec: s });
    return t("mobile.media.videoTooLong", "Videos can be up to {length} long.", { length });
  }
  return null;
}

export interface VideoUploadOptions {
  /** Upload progress, 0–1 (only when the platform reports it). */
  onProgress?: (fraction: number) => void;
  /** Aborts the upload (Cancel). The promise then rejects with an ApiError of status 0. */
  signal?: AbortSignal;
}

interface UploadReply {
  ok?: boolean;
  id?: string;
  error?: string;
}

function parseUploadReply(text: string): UploadReply | null {
  if (!text) return null;
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === "object" ? (v as UploadReply) : null;
  } catch {
    return null;
  }
}

/** Thrown when the caller aborted the upload. */
export const isUploadAborted = (e: unknown) => e instanceof ApiError && e.body?.aborted === true;

/**
 * Sends the file as the raw request body and returns the video asset id.
 * Uses XMLHttpRequest (not fetch) so the bytes going up report progress and
 * the upload can be cancelled — on native and on the web.
 */
export async function uploadMemberVideo(v: PickedVideo, opts: VideoUploadOptions = {}): Promise<string> {
  const blob = await (await fetch(v.uri)).blob();
  if (opts.signal?.aborted) throw new ApiError(0, "Cancelled", { aborted: true });
  return new Promise<string>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    opts.signal?.addEventListener("abort", onAbort);
    xhr.open("POST", buildUrl("/api/user/upload/video"));
    xhr.withCredentials = true;
    xhr.setRequestHeader("Accept", "application/json");
    xhr.setRequestHeader("Content-Type", v.mimeType || "application/octet-stream");
    // Cut the plain name before encoding so a %XX escape is never split.
    xhr.setRequestHeader("x-filename", encodeURIComponent(v.name.slice(0, 200)));
    if (opts.onProgress && xhr.upload) {
      const report = opts.onProgress;
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable && e.total > 0) report(Math.min(1, e.loaded / e.total));
      };
    }
    const done = () => opts.signal?.removeEventListener("abort", onAbort);
    xhr.onload = () => {
      done();
      const data = parseUploadReply(xhr.responseText);
      if (xhr.status >= 200 && xhr.status < 300 && data?.id) resolve(data.id);
      else {
        const error = new ApiError(xhr.status, data?.error ?? `Upload failed (${xhr.status})`, data ? { ...data } : null);
        // Raw XHR bypasses request(): let 401/needsVerification reach the session handlers too.
        reportApiError("/api/user/upload/video", error);
        reject(error);
      }
    };
    xhr.onerror = () => {
      done();
      reject(new ApiError(0, "Network request failed"));
    };
    xhr.onabort = () => {
      done();
      reject(new ApiError(0, "Cancelled", { aborted: true }));
    };
    xhr.send(blob);
  });
}

/**
 * Polls every 1.5 s (4 s after a network error) until READY or FAILED,
 * reporting progress. Set `signal.cancelled` to stop. A 404 (the asset was
 * discarded, or isn't yours) or 401 stops polling and rejects.
 */
export async function waitForMemberVideo(id: string, onProgress: (s: Feed.FeedVideoStatusResponse) => void, signal?: { cancelled: boolean }): Promise<Feed.FeedVideoStatusResponse> {
  for (;;) {
    if (signal?.cancelled) throw new Error("Cancelled");
    let s: Feed.FeedVideoStatusResponse;
    try {
      s = await videoApi.status(id);
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 401)) {
        const t = getT();
        throw new ApiError(e.status, e.status === 404 ? t("mobile.media.videoGone", "That video upload is gone. Please upload it again.") : e.message);
      }
      await new Promise((r) => setTimeout(r, 4000));
      continue;
    }
    onProgress(s);
    if (s.status === "READY" || s.status === "FAILED") return s;
    await new Promise((r) => setTimeout(r, 1500));
  }
}
