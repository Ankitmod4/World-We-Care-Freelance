"use client";

/**
 * Learning material (module 7): the pieces the materials page, the
 * learning dashboard and the admin course page share — what kind of
 * file a piece is, its icon, its size, and opening a file through its
 * five-minute link.
 *
 * Shapes come from src/lib/course-materials.ts as TYPES only (erased at
 * build time). LITERAL t() calls throughout, so the string extractor can
 * see every key.
 */

import type { CourseMaterialDto } from "@/lib/course-materials";
import { serverText, type TFunction } from "@/lib/i18n-core";
import { useLocale } from "./locale-context";
import { useViewerZone } from "./edu-parts";

export type EduMaterial = CourseMaterialDto;

export type MaterialType = "pdf" | "image" | "word" | "powerpoint" | "excel" | "link" | "video" | "file";

/** What a piece is, by its kind and the file's real type (the server sniffed it). */
export function materialType(m: Pick<EduMaterial, "kind" | "mime">): MaterialType {
  if (m.kind === "LINK") return "link";
  if (m.kind === "VIDEO") return "video";
  const mime = m.mime ?? "";
  if (mime === "application/pdf") return "pdf";
  if (mime.startsWith("image/")) return "image";
  if (mime.includes("wordprocessingml")) return "word";
  if (mime.includes("presentationml")) return "powerpoint";
  if (mime.includes("spreadsheetml")) return "excel";
  return "file";
}

export function materialTypeLabel(t: TFunction, type: MaterialType): string {
  switch (type) {
    case "pdf":
      return t("edu.materials.type.pdf", "PDF");
    case "image":
      return t("edu.materials.type.image", "Image");
    case "word":
      return t("edu.materials.type.word", "Word document");
    case "powerpoint":
      return t("edu.materials.type.powerpoint", "PowerPoint");
    case "excel":
      return t("edu.materials.type.excel", "Excel spreadsheet");
    case "link":
      return t("edu.materials.type.link", "Link");
    case "video":
      return t("edu.materials.type.video", "Lesson video");
    default:
      return t("edu.materials.type.file", "File");
  }
}

const ICON_TONE: Record<MaterialType, string> = {
  pdf: "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]",
  image: "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]",
  word: "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]",
  powerpoint: "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
  excel: "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]",
  link: "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]",
  video: "bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]",
  file: "bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-muted)]",
};

/** A small square badge for the type. Decorative: the type is also said in words beside it. */
export function MaterialIcon({ type, size = "md" }: { type: MaterialType; size?: "sm" | "md" }) {
  const box = size === "sm" ? "h-8 w-8 rounded-[9px]" : "h-10 w-10 rounded-[11px]";
  return (
    <span aria-hidden className={`flex shrink-0 items-center justify-center ${box} ${ICON_TONE[type]}`}>
      {type === "link" ? (
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
          <path
            d="M8.5 11.5a3.5 3.5 0 005 0l2.5-2.5a3.5 3.5 0 00-5-5l-1 1M11.5 8.5a3.5 3.5 0 00-5 0L4 11a3.5 3.5 0 005 5l1-1"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      ) : type === "video" ? (
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
          <rect x="2.5" y="5" width="11" height="10" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M13.5 9l4-2.5v7l-4-2.5" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      ) : type === "image" ? (
        <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
          <rect x="3" y="4" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="7.5" cy="8.5" r="1.4" fill="currentColor" />
          <path d="M3.5 14l4-4 3 3 2-2 4 4" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      ) : (
        <span className="text-[10px] font-bold uppercase tracking-[0.02em]">
          {type === "pdf" ? "PDF" : type === "word" ? "DOC" : type === "powerpoint" ? "PPT" : type === "excel" ? "XLS" : "FILE"}
        </span>
      )}
    </span>
  );
}

/** 2 400 000 → "2.3 MB"; 52 000 → "51 KB". */
export function formatFileSize(bytes: number | null): string {
  if (bytes === null || bytes < 0) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** "15 Dec 2026" in the viewer's zone (UTC until the browser's zone is known, like LocalTime). */
export function LocalDate({ iso }: { iso: string }) {
  const zone = useViewerZone();
  const { locale } = useLocale();
  let text = "";
  try {
    text = new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: zone }).format(new Date(iso));
  } catch {
    text = iso.slice(0, 10);
  }
  return (
    <time dateTime={iso} className="tabular-nums">
      {text}
    </time>
  );
}

/**
 * Open a file through its five-minute link. The tab is opened straight
 * away, while the click still counts as the reader's own, or the
 * browser blocks it as a pop-up once the link comes back. Resolves to
 * an error to show, "signin" when the session has run out, or null.
 */
export async function openMaterialFile(linkUrl: string, t: TFunction): Promise<string | "signin" | null> {
  const tab = window.open("", "_blank");
  if (tab) tab.opener = null;
  const res = await fetch(linkUrl, { method: "POST" }).catch(() => null);
  const d = (await res?.json().catch(() => null)) as { url?: string; error?: string } | null;
  if (!res?.ok || !d?.url) {
    tab?.close();
    if (res?.status === 401) return "signin";
    if (!res) return t("edu.network", "Network error. Try again.");
    return serverText(t, d?.error) || t("edu.materials.openFailed", "That file couldn't be opened. Try again.");
  }
  if (tab) tab.location.href = d.url;
  else window.open(d.url, "_blank", "noopener");
  return null;
}
