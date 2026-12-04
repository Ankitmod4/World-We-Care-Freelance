/**
 * Image upload. Contract: worldwecare.com/docs/features/feed.md (Uploads → Image upload).
 * POST /api/user/upload, multipart field "file". PNG/JPEG/WebP/GIF, max 8 MB by default.
 * HEIC is refused by the server, so the picker asks for JPEG (see pickImage).
 * Returns { ok: true, url, thumbUrl, width, height } (relative /uploads/... paths)
 * or { ok: false, error }. Server-side limits (platform.md § G.2): the MIME
 * allow-list below and `storage.maxFileMB` (default 8 MB; not exposed to
 * members, so only the server message reports a lower admin-set cap).
 */
import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { ApiError, request } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { xhrUpload } from "./xhr-upload";

export interface PickedImage {
  uri: string;
  name: string;
  mimeType: string;
  /** Bytes, when the picker knows it. */
  sizeBytes?: number | null;
}

interface UploadResponse {
  ok: boolean;
  url?: string;
  thumbUrl?: string | null;
  width?: number | null;
  height?: number | null;
  error?: string;
}

/** What the server stored: the image, its 480 px thumbnail and its size. */
export interface UploadedImage {
  url: string;
  thumbUrl: string | null;
  width: number | null;
  height: number | null;
}

/** The server's MIME allow-list for images (src/lib/upload.ts). */
const IMAGE_MIME = new Set(["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml", "image/x-icon", "image/vnd.microsoft.icon"]);
/**
 * Checks a picked image before spending the bandwidth. Returns a translated
 * message, or null when it may go up. Size is checked when `maxMB` is known
 * (members: GET /api/user/upload → { maxMB }, cached for the session).
 */
export function checkImage(image: PickedImage, maxMB?: number): string | null {
  const t = getT();
  if (!IMAGE_MIME.has(image.mimeType.toLowerCase())) {
    return t("mobile.media.imageTypeUnsupported", "That file type isn't supported. Choose a JPEG, PNG, WebP or GIF image.");
  }
  if (maxMB && image.sizeBytes && image.sizeBytes > maxMB * 1024 * 1024) {
    return t("mobile.media.imageTooBig", "That photo is over {mb} MB. Choose a smaller one.", { mb: t.number(maxMB) });
  }
  return null;
}

/** Opens the photo library. Returns null when cancelled. */
export async function pickImage(aspect: [number, number]): Promise<PickedImage | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: true,
    aspect,
    quality: 0.85,
    // Ask for a JPEG rendition so iPhone HEIC photos are accepted by the server.
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (res.canceled) return null;
  const asset = res.assets[0];
  if (!asset) return null;
  const mimeType = asset.mimeType && asset.mimeType !== "image/heic" ? asset.mimeType : "image/jpeg";
  const ext = mimeType.split("/")[1] ?? "jpg";
  return { uri: asset.uri, name: asset.fileName ?? `photo.${ext}`, mimeType, sizeBytes: typeof asset.fileSize === "number" ? asset.fileSize : null };
}

export interface UploadOptions {
  /** Admin uploads go to /api/admin/upload with a category (e.g. "articles"). */
  admin?: { category: string };
}

/** Uploads one picked image and returns its URL (relative "/uploads/…"). */
export async function uploadImage(image: PickedImage, opts: UploadOptions = {}): Promise<string> {
  return (await uploadImageDetailed(image, opts)).url;
}

/**
 * Uploads one picked image and returns everything the server stored, so list
 * screens can show `thumbUrl` instead of the full image. Refuses an
 * unsupported type before uploading, as an ApiError (status 400) so
 * `errorMessage(e)` shows its message.
 */
let memberMaxMB: Promise<number | undefined> | null = null;
/** The member image size limit (storage.maxFileMB), fetched once; undefined if unavailable. */
function getMemberMaxMB(): Promise<number | undefined> {
  memberMaxMB ??= request<{ maxMB?: number }>("/api/user/upload")
    .then((r) => (typeof r.maxMB === "number" && r.maxMB > 0 ? r.maxMB : undefined))
    .catch(() => {
      memberMaxMB = null; // try again next time
      return undefined;
    });
  return memberMaxMB;
}

export async function uploadImageDetailed(image: PickedImage, opts: UploadOptions = {}): Promise<UploadedImage> {
  const invalid = checkImage(image, opts.admin ? undefined : await getMemberMaxMB());
  if (invalid) throw new ApiError(400, invalid);
  const form = new FormData();
  if (opts.admin) form.append("category", opts.admin.category);
  if (Platform.OS === "web") {
    const blob = await (await fetch(image.uri)).blob();
    form.append("file", blob, image.name);
  } else {
    // React Native's FormData accepts { uri, name, type } for files (sent by xhrUpload, not fetch).
    form.append("file", { uri: image.uri, name: image.name, type: image.mimeType } as unknown as Blob);
  }
  const res = await xhrUpload<UploadResponse>(opts.admin ? "/api/admin/upload" : "/api/user/upload", form);
  if (!res.ok || !res.url) {
    const t = getT();
    throw new Error(res.error ? t.server(res.error) : t("mobile.media.uploadPhotoFailed", "Couldn't upload that photo."));
  }
  return { url: res.url, thumbUrl: res.thumbUrl ?? null, width: res.width ?? null, height: res.height ?? null };
}
