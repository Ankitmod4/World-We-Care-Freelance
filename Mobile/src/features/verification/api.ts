/**
 * Verification (first responders, teachers, rescue organisations): the
 * member's side. Contract: the Verification namespace in @/types/api-types.
 *
 *   GET  /api/user/verifications                      → ListResponse
 *   GET  /api/user/verifications/[slug]               → ItemResponse (with limits)
 *   PUT  /api/user/verifications/[slug]               → ItemResponse
 *   POST /api/user/verifications/[slug]/submit        → ItemResponse
 *   POST /api/user/verifications/[slug]/withdraw      → ItemResponse
 *   POST /api/user/verifications/[slug]/documents     → ItemResponse (multipart: file, type, label?)
 *   DELETE /api/user/verifications/documents/[id]     → ItemResponse
 *   POST /api/user/verifications/documents/[id]/link  → DocumentLinkResponse
 *
 * Every change returns the whole application: it goes straight into the cache.
 */
import { Platform } from "react-native";
import * as DocumentPicker from "expo-document-picker";
import * as ImagePicker from "expo-image-picker";
import * as WebBrowser from "expo-web-browser";
import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { xhrUpload } from "@/features/media/api/xhr-upload";
import { ApiError, api, buildUrl } from "@/lib/api";
import { getT } from "@/lib/i18n";
import type { Verification as V } from "@/types/api-types";
import { KIND_SLUG } from "./labels";

const e = encodeURIComponent;
const base = (kind: V.Kind) => `/api/user/verifications/${KIND_SLUG[kind]}`;

/** Query keys for the module. ["verification"] refreshes everything. */
export const verificationKeys = {
  all: ["verification"] as const,
  list: ["verification", "list"] as const,
  item: (kind: V.Kind) => ["verification", "item", kind] as const,
};

/** A file picked for upload. */
export interface PickedFile {
  uri: string;
  name: string;
  mimeType: string;
  /** Bytes, when the picker knows it. */
  size: number | null;
  /** The browser File (web document picker only). */
  file?: File;
}

export interface UploadDocumentInput {
  file: PickedFile;
  type: V.DocType;
  label?: string;
  onProgress?: (fraction: number) => void;
}

export const verificationApi = {
  list: () => api.get<V.ListResponse>("/api/user/verifications"),
  get: (kind: V.Kind) => api.get<V.ItemResponse>(base(kind)),
  save: (kind: V.Kind, body: V.SaveRequest) => api.put<V.ItemResponse>(base(kind), body),
  submit: (kind: V.Kind) => api.post<V.ItemResponse>(`${base(kind)}/submit`, { declaration: true } satisfies V.SubmitRequest),
  withdraw: (kind: V.Kind) => api.post<V.ItemResponse>(`${base(kind)}/withdraw`),
  removeDocument: (id: string) => api.delete<V.ItemResponse>(`/api/user/verifications/documents/${e(id)}`),
  documentLink: (id: string) => api.post<V.DocumentLinkResponse>(`/api/user/verifications/documents/${e(id)}/link`),

  /** Sends one document (XHR: Expo's fetch can't stream local files). */
  async uploadDocument(kind: V.Kind, { file, type, label, onProgress }: UploadDocumentInput): Promise<V.ItemResponse> {
    const form = new FormData();
    form.append("type", type);
    if (label?.trim()) form.append("label", label.trim());
    if (Platform.OS === "web") {
      const blob = file.file ?? (await (await fetch(file.uri)).blob());
      form.append("file", blob, file.name);
    } else {
      // React Native's FormData takes { uri, name, type } for files.
      form.append("file", { uri: file.uri, name: file.name, type: file.mimeType } as unknown as Blob);
    }
    return xhrUpload<V.ItemResponse>(`${base(kind)}/documents`, form, { onProgress });
  },
};

/* ── picking files ─────────────────────────────────────────── */

const EXT_MIME: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function mimeFor(name: string, given: string | null | undefined): string {
  const g = (given ?? "").toLowerCase();
  if (g && g !== "application/octet-stream") return g;
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return EXT_MIME[ext] ?? (g || "application/octet-stream");
}

/** Opens the files picker for a PDF or a photo. Null when cancelled. */
export async function pickDocumentFile(): Promise<PickedFile | null> {
  const res = await DocumentPicker.getDocumentAsync({
    type: ["application/pdf", "image/jpeg", "image/png", "image/webp"],
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (res.canceled) return null;
  const a = res.assets[0];
  if (!a) return null;
  return { uri: a.uri, name: a.name || "document", mimeType: mimeFor(a.name, a.mimeType), size: typeof a.size === "number" ? a.size : null, file: a.file };
}

/** Opens the photo library. Asks for a JPEG rendition so iPhone HEIC photos are accepted. Null when cancelled. */
export async function pickDocumentPhoto(): Promise<PickedFile | null> {
  const res = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ["images"],
    allowsEditing: false,
    quality: 0.9,
    preferredAssetRepresentationMode: ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  });
  if (res.canceled) return null;
  const a = res.assets[0];
  if (!a) return null;
  const mimeType = a.mimeType && a.mimeType !== "image/heic" && a.mimeType !== "image/heif" ? a.mimeType : "image/jpeg";
  const ext = mimeType === "image/jpeg" ? "jpg" : (mimeType.split("/")[1] ?? "jpg");
  const name = a.fileName && !/\.hei[cf]$/i.test(a.fileName) ? a.fileName : `photo.${ext}`;
  return { uri: a.uri, name, mimeType, size: typeof a.fileSize === "number" ? a.fileSize : null };
}

/** A translated reason the file can't go up, or null when it may. */
export function checkDocumentFile(file: PickedFile, limits: V.Limits | undefined): string | null {
  const t = getT();
  const allowed = limits?.mimeTypes?.length ? limits.mimeTypes : ["application/pdf", "image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.mimeType)) {
    return t("mobile.verify.fileTypeUnsupported", "That file type isn't accepted. Send a PDF or a photo (JPEG, PNG or WebP).");
  }
  if (limits?.maxMB && file.size && file.size > limits.maxMB * 1024 * 1024) {
    return t("mobile.verify.fileTooBig", "That file is over {mb} MB. Choose a smaller one.", { mb: t.number(limits.maxMB) });
  }
  return null;
}

/** Opens one of the member's documents in the system browser (the link works for 5 minutes, no cookie needed). */
export async function openVerificationDocument(id: string): Promise<void> {
  const { url } = await verificationApi.documentLink(id);
  await WebBrowser.openBrowserAsync(/^https?:\/\//i.test(url) ? url : buildUrl(url));
}

/* ── cache ─────────────────────────────────────────────────── */

/** Puts a returned application into the cache (its page and the overview). */
export function putVerification(qc: QueryClient, r: V.ItemResponse) {
  const { item } = r;
  qc.setQueryData<V.ItemResponse>(verificationKeys.item(item.kind), (old) => ({ item, limits: r.limits ?? old?.limits }));
  qc.setQueryData<V.ListResponse>(verificationKeys.list, (old) =>
    old
      ? {
          ...old,
          items: old.items.map((s) => (s.kind === item.kind ? { kind: item.kind, status: item.status, updatedAt: item.updatedAt, decisionNote: item.decisionNote } : s)),
        }
      : old,
  );
}

/* ── hooks ─────────────────────────────────────────────────── */

export const useVerifications = () => useQuery({ queryKey: verificationKeys.list, queryFn: verificationApi.list });

export const useVerification = (kind: V.Kind) => useQuery({ queryKey: verificationKeys.item(kind), queryFn: () => verificationApi.get(kind) });

export function useSaveVerification(kind: V.Kind) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (body: V.SaveRequest) => verificationApi.save(kind, body), onSuccess: (r) => putVerification(qc, r) });
}

export function useSubmitVerification(kind: V.Kind) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => verificationApi.submit(kind), onSuccess: (r) => putVerification(qc, r) });
}

export function useWithdrawVerification(kind: V.Kind) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: () => verificationApi.withdraw(kind), onSuccess: (r) => putVerification(qc, r) });
}

export function useUploadVerificationDocument(kind: V.Kind) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: UploadDocumentInput) => {
      const limits = qc.getQueryData<V.ItemResponse>(verificationKeys.item(kind))?.limits;
      const invalid = checkDocumentFile(input.file, limits);
      if (invalid) throw new ApiError(400, invalid);
      return verificationApi.uploadDocument(kind, input);
    },
    onSuccess: (r) => putVerification(qc, r),
  });
}

export function useRemoveVerificationDocument() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: verificationApi.removeDocument, onSuccess: (r) => putVerification(qc, r) });
}
