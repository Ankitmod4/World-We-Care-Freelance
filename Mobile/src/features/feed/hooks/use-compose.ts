import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import * as ImagePicker from "expo-image-picker";
import { env } from "@/config/env";
import { errorMessage, queryKeys } from "@/lib/api";
import { toast } from "@/ui";
import type { Feed } from "@/types/api-types";
import { feedApi } from "../api/feed-api";

export const POST_MAX_CHARS = 5000;
export const POST_MAX_IMAGES = 6;

export interface PickedImage {
  uri: string;
  name: string;
  type: string;
  /** Set once uploaded. */
  url?: string;
  failed?: boolean;
}

export interface VideoState {
  localUri: string;
  /** Server asset id once the upload finishes. */
  assetId?: string;
  phase: "uploading" | "processing" | "ready" | "failed";
  /** 0–100 for the current phase. */
  percent: number;
  posterUrl?: string | null;
  error?: string;
}

/**
 * Raw-body video upload (POST /api/user/upload/video with x-filename).
 * XMLHttpRequest rather than fetch, for upload progress; it shares React
 * Native's cookie store, so the session cookie goes with it.
 */
function uploadVideo(
  uri: string,
  fileName: string,
  mimeType: string,
  onProgress: (pct: number) => void,
): Promise<Feed.FeedVideoUploadResponse> {
  return new Promise(async (resolve, reject) => {
    try {
      const blob = await (await fetch(uri)).blob();
      const xhr = new XMLHttpRequest();
      xhr.open("POST", `${env.apiUrl}/api/user/upload/video`);
      xhr.withCredentials = true;
      xhr.setRequestHeader("Content-Type", mimeType);
      xhr.setRequestHeader("x-filename", encodeURIComponent(fileName.slice(0, 300)));
      xhr.upload.onprogress = (e) => {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = () => {
        try {
          const body = JSON.parse(xhr.responseText || "{}");
          if (xhr.status >= 200 && xhr.status < 300 && body.ok) resolve(body);
          else reject(new Error(body.error ?? `Upload failed (${xhr.status})`));
        } catch {
          reject(new Error(`Upload failed (${xhr.status})`));
        }
      };
      xhr.onerror = () => reject(new Error("Upload failed. Check your connection."));
      xhr.send(blob);
    } catch (e) {
      reject(e);
    }
  });
}

/**
 * Everything the compose screen needs: text, anonymous switch, photos
 * (up to 6) OR one video — never both, the same rule as the web composer —
 * and posting.
 */
export function useCompose({ anonymousByDefault, countryId }: { anonymousByDefault: boolean; countryId?: string | null }) {
  const qc = useQueryClient();
  const [body, setBody] = useState("");
  const [anonymous, setAnonymous] = useState(anonymousByDefault);
  const [images, setImages] = useState<PickedImage[]>([]);
  const [video, setVideo] = useState<VideoState | null>(null);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (pollRef.current) clearInterval(pollRef.current);
  }, []);

  const uploadImage = useCallback(async (img: PickedImage) => {
    try {
      const url = await feedApi.uploadImage(img);
      setImages((list) => list.map((i) => (i.uri === img.uri ? { ...i, url, failed: false } : i)));
    } catch (e) {
      setImages((list) => list.map((i) => (i.uri === img.uri ? { ...i, failed: true } : i)));
      toast(e instanceof Error ? e.message : "Couldn't upload that photo.", "danger");
    }
  }, []);

  const pickImages = useCallback(async () => {
    const remaining = POST_MAX_IMAGES - images.length;
    if (remaining <= 0) return;
    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images"],
      allowsMultipleSelection: true,
      selectionLimit: remaining,
      // Re-encoding to JPEG means HEIC photos (which the server refuses) arrive as JPEG.
      quality: 0.85,
    });
    if (res.canceled) return;
    const picked: PickedImage[] = res.assets.slice(0, remaining).map((a, i) => ({
      uri: a.uri,
      name: a.fileName?.replace(/\.(heic|heif)$/i, ".jpg") ?? `photo-${Date.now()}-${i}.jpg`,
      type: a.mimeType && !/heic|heif/i.test(a.mimeType) ? a.mimeType : "image/jpeg",
    }));
    setImages((list) => [...list, ...picked]);
    picked.forEach((p) => void uploadImage(p));
  }, [images.length, uploadImage]);

  const removeImage = (uri: string) => setImages((list) => list.filter((i) => i.uri !== uri));

  const pickVideo = useCallback(async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["videos"], allowsMultipleSelection: false });
    if (res.canceled || !res.assets[0]) return;
    const a = res.assets[0];
    try {
      const limits = await feedApi.videoLimits();
      if (a.fileSize && a.fileSize > limits.maxMB * 1024 * 1024) {
        toast(`That video is over the ${limits.maxMB} MB limit.`, "danger");
        return;
      }
      if (limits.maxSeconds > 0 && a.duration && a.duration / 1000 > limits.maxSeconds) {
        toast(`Videos can be up to ${Math.round(limits.maxSeconds / 60)} minutes.`, "danger");
        return;
      }
    } catch {
      // Limits are advisory here; the server enforces them anyway.
    }

    setVideo({ localUri: a.uri, phase: "uploading", percent: 0 });
    try {
      const up = await uploadVideo(a.uri, a.fileName ?? "video.mp4", a.mimeType ?? "video/mp4", (pct) =>
        setVideo((v) => (v ? { ...v, percent: pct } : v)),
      );
      setVideo((v) => (v ? { ...v, assetId: up.id, phase: "processing", percent: 0 } : v));
      // The server converts it; poll every 1.5s until READY (docs: Uploads → Video status).
      pollRef.current = setInterval(async () => {
        try {
          const s = await feedApi.videoStatus(up.id);
          if (s.status === "READY") {
            if (pollRef.current) clearInterval(pollRef.current);
            setVideo((v) => (v ? { ...v, phase: "ready", percent: 100, posterUrl: s.posterUrl } : v));
          } else if (s.status === "FAILED") {
            if (pollRef.current) clearInterval(pollRef.current);
            setVideo((v) => (v ? { ...v, phase: "failed", error: s.error ?? "Processing failed." } : v));
          } else {
            setVideo((v) => (v ? { ...v, percent: s.percent } : v));
          }
        } catch {
          // A missed poll is fine; the next one will catch up.
        }
      }, 1500);
    } catch (e) {
      setVideo((v) => (v ? { ...v, phase: "failed", error: e instanceof Error ? e.message : "Upload failed." } : v));
    }
  }, []);

  const removeVideo = useCallback(() => {
    if (pollRef.current) clearInterval(pollRef.current);
    if (video?.assetId) void feedApi.discardVideo(video.assetId).catch(() => {});
    setVideo(null);
  }, [video]);

  const uploading = images.some((i) => !i.url && !i.failed) || (!!video && video.phase !== "ready" && video.phase !== "failed");
  const trimmed = body.trim();
  const hasMedia = images.some((i) => i.url) || video?.phase === "ready";
  const overLimit = body.length > POST_MAX_CHARS;
  const canPost = (trimmed.length > 0 || hasMedia) && !overLimit && !uploading;

  const post = useMutation({
    mutationFn: () =>
      feedApi.create({
        body: trimmed,
        isAnonymous: anonymous,
        images: images.filter((i) => i.url).map((i) => ({ url: i.url! })),
        videoAssetId: video?.phase === "ready" ? video.assetId : undefined,
        countryId: countryId ?? undefined,
      }),
    onSuccess: () => {
      // Create returns only {ok, id}; refetch so the new post appears with its full shape.
      void qc.invalidateQueries({ queryKey: queryKeys.feed.all });
      toast("Posted", "success");
    },
    onError: (e) => toast(errorMessage(e), "danger"),
  });

  return {
    body,
    setBody,
    anonymous,
    setAnonymous,
    images,
    pickImages,
    removeImage,
    retryImage: uploadImage,
    video,
    pickVideo,
    removeVideo,
    uploading,
    overLimit,
    canPost,
    post,
  };
}
