/**
 * Member video upload (feed.md → Uploads → Video upload / status / discard).
 * POST /api/user/upload/video with the RAW file body + `x-filename` (not
 * multipart) → { ok, id }. Poll GET /api/user/upload/video/[id] until READY or
 * FAILED (each poll also drives the server's queue). DELETE discards it.
 * Email verification is required (403 otherwise).
 */
import * as ImagePicker from "expo-image-picker";
import { ApiError, api, buildUrl, request } from "@/lib/api";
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
  if (v.sizeBytes && v.sizeBytes > limits.maxMB * 1024 * 1024) return t("mobile.media.videoTooBig", "That video is over {mb} MB.", { mb: t.number(limits.maxMB) });
  if (v.durationSec && limits.maxSeconds && v.durationSec > limits.maxSeconds) {
    const m = Math.floor(limits.maxSeconds / 60);
    const s = limits.maxSeconds % 60;
    const length = m && s ? t("mobile.media.minSec", "{min} min {sec} s", { min: m, sec: s }) : m ? t("mobile.media.min", "{min} min", { min: m }) : t("mobile.media.sec", "{sec} s", { sec: s });
    return t("mobile.media.videoTooLong", "Videos can be up to {length} long.", { length });
  }
  return null;
}

/** Sends the file and returns the video asset id. */
export async function uploadMemberVideo(v: PickedVideo): Promise<string> {
  const blob = await (await fetch(v.uri)).blob();
  let res: Response;
  try {
    res = await fetch(buildUrl("/api/user/upload/video"), {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json", "Content-Type": v.mimeType || "application/octet-stream", "x-filename": encodeURIComponent(v.name).slice(0, 300) },
      body: blob,
    });
  } catch {
    throw new ApiError(0, "Network request failed");
  }
  const data = (await res.json().catch(() => null)) as { ok?: boolean; id?: string; error?: string } | null;
  if (!res.ok || !data?.id) throw new ApiError(res.status, data?.error ?? `Upload failed (${res.status})`);
  return data.id;
}

/** Polls every 1.5 s until READY or FAILED, reporting progress. Set `signal.cancelled` to stop. */
export async function waitForMemberVideo(id: string, onProgress: (s: Feed.FeedVideoStatusResponse) => void, signal?: { cancelled: boolean }): Promise<Feed.FeedVideoStatusResponse> {
  for (;;) {
    if (signal?.cancelled) throw new Error("Cancelled");
    let s: Feed.FeedVideoStatusResponse;
    try {
      s = await videoApi.status(id);
    } catch {
      await new Promise((r) => setTimeout(r, 4000));
      continue;
    }
    onProgress(s);
    if (s.status === "READY" || s.status === "FAILED") return s;
    await new Promise((r) => setTimeout(r, 1500));
  }
}
