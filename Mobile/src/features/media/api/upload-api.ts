/**
 * Image upload. Contract: worldwecare.com/docs/features/feed.md (Uploads → Image upload).
 * POST /api/user/upload, multipart field "file". PNG/JPEG/WebP/GIF, max 8 MB by default.
 * HEIC is refused by the server, so the picker asks for JPEG (see pickImage).
 * Returns { ok: true, url } (relative /uploads/... path) or { ok: false, error }.
 */
import { Platform } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { request } from "@/lib/api";
import { getT } from "@/lib/i18n";

export interface PickedImage {
  uri: string;
  name: string;
  mimeType: string;
}

interface UploadResponse {
  ok: boolean;
  url?: string;
  error?: string;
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
  return { uri: asset.uri, name: asset.fileName ?? `photo.${ext}`, mimeType };
}

export interface UploadOptions {
  /** Admin uploads go to /api/admin/upload with a category (e.g. "articles"). */
  admin?: { category: string };
}

/** Uploads one picked image and returns its URL (relative "/uploads/…"). */
export async function uploadImage(image: PickedImage, opts: UploadOptions = {}): Promise<string> {
  const form = new FormData();
  if (opts.admin) form.append("category", opts.admin.category);
  if (Platform.OS === "web") {
    const blob = await (await fetch(image.uri)).blob();
    form.append("file", blob, image.name);
  } else {
    // React Native's FormData accepts { uri, name, type } for files.
    form.append("file", { uri: image.uri, name: image.name, type: image.mimeType } as unknown as Blob);
  }
  const res = await request<UploadResponse>(opts.admin ? "/api/admin/upload" : "/api/user/upload", { method: "POST", body: form });
  if (!res.ok || !res.url) {
    const t = getT();
    throw new Error(res.error ?? t("mobile.media.uploadPhotoFailed", "Couldn't upload that photo."));
  }
  return res.url;
}
