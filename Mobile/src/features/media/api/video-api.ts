/**
 * Member video upload (feed.md → Uploads → Video upload / status / discard).
 * POST /api/user/upload/video with the RAW file body + `x-filename` (not
 * multipart) → { ok, id }. Poll GET /api/user/upload/video/[id] until READY or
 * FAILED (each poll also drives the server's queue). DELETE discards it.
 * Email verification is required (403 otherwise).
 */
import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ApiError, api, request } from "@/lib/api";
import { getT } from "@/lib/i18n";
import type { Feed } from "@/types/api-types";
import { xhrUpload, type XhrUploadOptions } from "./xhr-upload";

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

export type VideoUploadOptions = Pick<XhrUploadOptions, "onProgress" | "signal">;

/** Sends the file as the raw request body and returns the video asset id. */
export async function uploadMemberVideo(v: PickedVideo, opts: VideoUploadOptions = {}): Promise<string> {
  // Native streams the file from disk; the web needs its bytes.
  const body = Platform.OS === "web" ? await (await fetch(v.uri)).blob() : { uri: v.uri };
  const res = await xhrUpload<{ id?: string; error?: string }>("/api/user/upload/video", body, {
    ...opts,
    headers: {
      "Content-Type": v.mimeType || "application/octet-stream",
      // Cut the plain name before encoding so a %XX escape is never split.
      "x-filename": encodeURIComponent(v.name.slice(0, 200)),
    },
  });
  if (!res.id) throw new ApiError(500, res.error ?? "Upload failed");
  return res.id;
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
