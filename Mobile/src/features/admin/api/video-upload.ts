/**
 * Admin video upload for Library clips (admin-core.md → Media → Admin video upload):
 * POST /api/admin/upload/video?category=clips with the RAW file body and an
 * `x-filename` header (not multipart), then poll GET /api/admin/upload/video/[id]
 * until READY or FAILED. The poll also drives the server's processing queue.
 */
import * as ImagePicker from "expo-image-picker";
import { ApiError, api, buildUrl, request } from "@/lib/api";
import type { AdminCore } from "@/types/api-types";

export interface PickedVideo {
  uri: string;
  name: string;
  mimeType: string;
}

export async function pickVideo(): Promise<PickedVideo | null> {
  const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], quality: 1 });
  if (res.canceled) return null;
  const asset = res.assets[0];
  if (!asset) return null;
  return { uri: asset.uri, name: asset.fileName ?? "clip.mp4", mimeType: asset.mimeType ?? "video/mp4" };
}

/** Sends the file and returns the video asset id. */
export async function uploadAdminVideo(video: PickedVideo): Promise<string> {
  const blob = await (await fetch(video.uri)).blob();
  let res: Response;
  try {
    res = await fetch(buildUrl("/api/admin/upload/video", { category: "clips" }), {
      method: "POST",
      credentials: "include",
      headers: {
        Accept: "application/json",
        "Content-Type": video.mimeType || "application/octet-stream",
        "x-filename": encodeURIComponent(video.name).slice(0, 300),
      },
      body: blob,
    });
  } catch {
    throw new ApiError(0, "Network request failed");
  }
  const data = (await res.json().catch(() => null)) as (AdminCore.AdminVideoUploadResponse & { error?: string }) | null;
  if (!res.ok || !data?.id) throw new ApiError(res.status, data?.error ?? `Upload failed (${res.status})`);
  return data.id;
}

export function videoStatus(id: string) {
  return api.get<AdminCore.AdminVideoStatus>(`/api/admin/upload/video/${encodeURIComponent(id)}`);
}

export function discardVideo(id: string) {
  return request<AdminCore.AdminVideoDiscardResponse>(`/api/admin/upload/video/${encodeURIComponent(id)}`, { method: "DELETE" });
}

/** Polls every 1.5 s until the video is READY or FAILED, reporting progress. */
export async function waitForVideo(id: string, onProgress: (s: AdminCore.AdminVideoStatus) => void, signal?: { cancelled: boolean }): Promise<AdminCore.AdminVideoStatus> {
  for (;;) {
    if (signal?.cancelled) throw new Error("Cancelled");
    let s: AdminCore.AdminVideoStatus;
    try {
      s = await videoStatus(id);
    } catch {
      await new Promise((r) => setTimeout(r, 4000));
      continue;
    }
    onProgress(s);
    if (s.status === "READY" || s.status === "FAILED") return s;
    await new Promise((r) => setTimeout(r, 1500));
  }
}
