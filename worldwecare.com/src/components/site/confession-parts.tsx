"use client";

/**
 * The pieces the confession wall and a confession's own page share:
 * the tile, the ⋯ menu, the edit dialog and the status note.
 *
 * The rules they follow live in lib/confessions.ts. In short:
 *  • Anonymous is the default, and an anonymous confession has no
 *    author id here at all, so there is nothing to link to.
 *  • Your own confession can be waiting (PENDING), turned down
 *    (REJECTED) or taken down (REMOVED). Only you see it then, and the
 *    card says which, and why, instead of pretending it is live.
 *  • Editing changes the text and the category, nothing else, and new
 *    text can send it back for a check.
 */

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import type { ConfessionItem, HeldReason } from "@/lib/confessions";
import type { ReactionType } from "@/lib/reactions";
import type { TFunction } from "@/lib/i18n-core";
import { serverText } from "@/lib/i18n-core";
import { Button } from "@/components/ui/button";
import { EntryCardShell, EntryCardBody, cardIsTall } from "./entry-card";
import { ReactionButton } from "./reaction-button";
import { ReportModal } from "./report-modal";
import { CategoryPicker, type PublicCategory } from "./category-controls";
import { useT } from "./locale-context";

export const CONFESSION_BODY_MAX = 5000;

/* ── status ─────────────────────────────────────────────────── */

/** Why it is waiting, in words for its author. */
export function heldReasonText(t: TFunction, reason: HeldReason | null): string {
  return reason === "WORDS"
    ? t("confess.heldWords", "Something in it matched our word filter, so a moderator will take a quick look.")
    : t("confess.heldReview", "A moderator checks every confession before it appears on the wall.");
}

/**
 * The badge and the line under it, for your own confession when it is
 * not on the wall. Null for a live one.
 */
export function confessionStatus(
  t: TFunction,
  item: Pick<ConfessionItem, "status" | "heldReason" | "rejectionReason">,
): { label: string; detail: string; tone: "warning" | "danger" } | null {
  if (item.status === "PENDING") {
    return {
      label: t("confess.statusPending", "Waiting for review"),
      detail: `${heldReasonText(t, item.heldReason)} ${t("confess.onlyYou", "Only you can see it for now.")}`,
      tone: "warning",
    };
  }
  if (item.status === "REJECTED") {
    return {
      label: t("confess.statusRejected", "Not published"),
      detail: item.rejectionReason || t("confess.rejectedNoReason", "A moderator decided not to publish this one."),
      tone: "danger",
    };
  }
  if (item.status === "REMOVED") {
    return {
      label: t("confess.statusRemoved", "Taken down"),
      detail: item.rejectionReason || t("confess.removedNoReason", "A moderator took this one down."),
      tone: "danger",
    };
  }
  return null;
}

const TONE = {
  warning: "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
  danger: "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]",
} as const;

export function StatusPill({ label, tone }: { label: string; tone: "warning" | "danger" }) {
  return (
    <span className={"shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-semibold " + TONE[tone]}>{label}</span>
  );
}

/* ── a passing message ──────────────────────────────────────── */

/** A toast at the foot of the screen that goes by itself. */
export function useToast(): [React.ReactNode, (msg: string) => void] {
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 4500);
    return () => clearTimeout(id);
  }, [note]);
  const node =
    note && typeof document !== "undefined"
      ? createPortal(
          <div
            role="status"
            className="fixed bottom-[calc(1.5rem+var(--bottom-nav-h))] left-1/2 z-50 max-w-[90vw] -translate-x-1/2 rounded-[12px] bg-[color:var(--color-text)] px-4 py-3 text-[13.5px] text-[color:var(--color-surface)] shadow-[var(--shadow-elevated)]"
          >
            {note}
          </div>,
          document.body,
        )
      : null;
  return [node, setNote];
}

/* ── the ⋯ menu ─────────────────────────────────────────────── */

/**
 * Report for somebody else's; Edit and Delete for your own. Reporting
 * opens the shared reason picker (lib/report-reasons.ts) with notes.
 */
export function ConfessionMenu({
  item,
  onEdit,
  onDelete,
  placement = "top",
  onNotice,
}: {
  item: ConfessionItem;
  onEdit?: () => void;
  onDelete?: () => void;
  /** Which way the list opens. Tiles sit above other tiles, so "top". */
  placement?: "top" | "bottom";
  /** Where to say "thanks for the report". */
  onNotice: (msg: string) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [reporting, setReporting] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [open]);

  const canEdit = item.isOwn && item.canEdit && !!onEdit;
  const canDelete = item.isOwn && !!onDelete;
  // Only a live one can be reported; another member's is always live here.
  const canReport = !item.isOwn && item.status === "APPROVED";
  if (!canEdit && !canDelete && !canReport) return null;

  const row =
    "flex w-full items-center px-3.5 py-2 text-left text-[13px] hover:bg-[color:var(--color-surface-hover)]";

  return (
    <div ref={wrapRef} className="relative ml-auto shrink-0">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={t("confess.moreOptions", "More options")}
        className="-mr-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-[color:var(--color-text-subtle)] transition-colors hover:bg-[color:var(--color-surface-muted)] hover:text-[color:var(--color-text)]"
      >
        <svg width="16" height="16" viewBox="0 0 20 20" fill="currentColor" aria-hidden>
          <circle cx="4.5" cy="10" r="1.6" />
          <circle cx="10" cy="10" r="1.6" />
          <circle cx="15.5" cy="10" r="1.6" />
        </svg>
      </button>
      {open && (
        <div
          role="menu"
          className={
            "absolute right-0 z-30 min-w-[160px] overflow-hidden rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] py-1 shadow-[var(--shadow-elevated)] " +
            (placement === "top" ? "bottom-full mb-1" : "top-full mt-1")
          }
        >
          {canEdit && (
            <button
              type="button"
              role="menuitem"
              className={row}
              onClick={() => {
                setOpen(false);
                onEdit!();
              }}
            >
              {t("confess.edit", "Edit")}
            </button>
          )}
          {canDelete && (
            <button
              type="button"
              role="menuitem"
              className={row + " text-[color:var(--color-danger)]"}
              onClick={() => {
                setOpen(false);
                onDelete!();
              }}
            >
              {t("confess.delete", "Delete")}
            </button>
          )}
          {canReport && (
            <button
              type="button"
              role="menuitem"
              className={row + " text-[color:var(--color-danger)]"}
              onClick={() => {
                setOpen(false);
                setReporting(true);
              }}
            >
              {t("confess.report", "Report")}
            </button>
          )}
        </div>
      )}
      {reporting &&
        createPortal(
          <ReportModal
            what="confession"
            endpoint={`/api/user/confessions/${item.id}/report`}
            post={{ authorName: item.authorName, isAnonymous: item.isAnonymous, body: item.body }}
            onClose={() => setReporting(false)}
            onDone={(duplicate) => {
              setReporting(false);
              onNotice(
                duplicate
                  ? t("confess.reportDuplicate", "You've already reported this. A moderator will look at it.")
                  : t("confess.reportThanks", "Thanks. A moderator will review it."),
              );
            }}
            onError={(msg) => {
              setReporting(false);
              onNotice(msg);
            }}
          />,
          document.body,
        )}
    </div>
  );
}

/* ── editing ────────────────────────────────────────────────── */

/**
 * Change the text and the category. The photo or video stays as it
 * is: to change that, delete and post again (lib/confessions.ts).
 */
export function EditConfessionDialog({
  item,
  categories,
  onClose,
  onSaved,
}: {
  item: ConfessionItem;
  categories: PublicCategory[];
  onClose: () => void;
  onSaved: (next: ConfessionItem) => void;
}) {
  const t = useT();
  const [body, setBody] = useState(item.body);
  const [categoryId, setCategoryId] = useState<string | null>(item.category?.id ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, saving]);

  const needsCategory = categories.length > 0 && !categoryId;

  const save = async () => {
    if (!body.trim() || saving || needsCategory) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(`/api/user/confessions/${item.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: body.trim(),
          // Only when there are categories to choose from: with none,
          // the confession has none either.
          ...(categories.length > 0 ? { categoryId } : {}),
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { item?: ConfessionItem; error?: string };
      if (!res.ok || !d.item) {
        setError(serverText(t, d?.error) || t("confess.saveFailed", "Couldn't save your changes."));
        return;
      }
      onSaved(d.item);
    } catch {
      setError(t("confess.wentWrong", "Something went wrong. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={saving ? undefined : onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="confess-edit-title"
        className="relative max-h-[90vh] w-full overflow-y-auto rounded-t-2xl border border-[color:var(--color-border)] bg-[color:var(--color-surface)] shadow-[var(--shadow-elevated)] sm:max-w-lg sm:rounded-2xl"
      >
        <div className="border-b border-[color:var(--color-border-soft)] px-5 py-4">
          <h2 id="confess-edit-title" className="text-[16px] font-semibold tracking-[-0.01em]">
            {t("confess.editTitle", "Edit your confession")}
          </h2>
          <p className="mt-0.5 text-[12px] text-[color:var(--color-text-muted)]">
            {t("confess.editHint", "You can change the words and the category. To change a photo or video, delete it and post again.")}
          </p>
        </div>
        <div className="space-y-3 px-5 py-4">
          <textarea
            aria-label={t("confess.editLabel", "Your confession")}
            value={body}
            onChange={(e) => setBody(e.target.value.slice(0, CONFESSION_BODY_MAX))}
            rows={7}
            className="w-full resize-none rounded-[14px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 py-3 text-[14.5px] leading-relaxed focus:border-[color:var(--color-brand)] focus:outline-none focus:ring-2 focus:ring-[color:var(--color-brand)]/25"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CategoryPicker categories={categories} value={categoryId} onChange={setCategoryId} disabled={saving} required />
            <span className="ml-auto text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
              {body.length}/{CONFESSION_BODY_MAX}
            </span>
          </div>
          {item.status === "APPROVED" && (
            <p className="text-[12px] text-[color:var(--color-text-muted)]">
              {t("confess.editRecheck", "If the new words need a moderator's look, it will come off the wall until they have checked it.")}
            </p>
          )}
          {error && (
            <p role="alert" className="text-[12.5px] text-[color:var(--color-danger)]">
              {error}
            </p>
          )}
        </div>
        <div className="flex gap-2 border-t border-[color:var(--color-border-soft)] px-5 py-4">
          <Button variant="secondary" className="flex-1" onClick={onClose} disabled={saving}>
            {t("confess.cancel", "Cancel")}
          </Button>
          <Button className="flex-1" loading={saving} disabled={!body.trim() || needsCategory} onClick={save}>
            {t("confess.save", "Save")}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** What to tell the author after an edit. */
export function editedNotice(t: TFunction, next: ConfessionItem): string {
  return next.status === "PENDING"
    ? t("confess.editedPending", "Saved. It's waiting for a quick check before it shows on the wall.")
    : t("confess.edited", "Your changes are saved.");
}

/**
 * "Anonymous" for everyone — and "Anonymous (you)" for its author,
 * who can see it is theirs anyway (the menu offers Edit), and who
 * otherwise cannot tell their own from the rest on the wall.
 */
export function authorLabel(t: TFunction, item: Pick<ConfessionItem, "isAnonymous" | "isOwn" | "authorName">): string {
  if (!item.isAnonymous) return item.authorName;
  return item.isOwn ? t("confess.anonymousYou", "Anonymous (you)") : t("confess.anonymous", "Anonymous");
}

/* ── the tile ───────────────────────────────────────────────── */

export function ConfessionCard({
  item,
  index,
  onReact,
  onEdit,
  onDelete,
  onNotice,
}: {
  item: ConfessionItem;
  index: number;
  onReact: (type: ReactionType) => void;
  onEdit: () => void;
  onDelete: () => void;
  onNotice: (msg: string) => void;
}) {
  const t = useT();
  const href = `/confessions/${item.id}`;
  const status = confessionStatus(t, item);
  const menu = (
    <ConfessionMenu
      item={item}
      onEdit={item.isOwn ? onEdit : undefined}
      onDelete={item.isOwn ? onDelete : undefined}
      onNotice={onNotice}
    />
  );

  return (
    // Your own waiting or turned-down one still opens: its page says
    // what happened, in full, and that is where a notification lands.
    <EntryCardShell
      index={index}
      href={href}
      footer={
        status ? (
          <div className="flex items-center gap-2">
            <StatusPill label={status.label} tone={status.tone} />
            <span title={status.detail} className="min-w-0 flex-1 truncate text-[11.5px] text-[color:var(--color-text-subtle)]">
              {status.detail}
            </span>
            {menu}
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <ReactionButton mine={item.myReaction} count={item.supportCount} onPick={onReact} size="sm" placement="top" />
            <Link
              href={`${href}#comments`}
              aria-label={
                item.commentCount === 1
                  ? t("confess.oneComment", "1 comment")
                  : t("confess.nComments", "{n} comments", { n: item.commentCount })
              }
              className="inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[12.5px] font-medium text-[color:var(--color-text-muted)] transition-colors hover:bg-[color:var(--color-surface-muted)]"
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" aria-hidden>
                <path
                  d="M4 5.5A1.5 1.5 0 015.5 4h9A1.5 1.5 0 0116 5.5v6A1.5 1.5 0 0114.5 13H8l-3 3v-3H5.5A1.5 1.5 0 014 11.5v-6z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinejoin="round"
                />
              </svg>
              {item.commentCount > 0 ? item.commentCount : ""}
            </Link>
            {menu}
          </div>
        )
      }
    >
      <EntryCardBody
        authorName={authorLabel(t, item)}
        authorAvatar={item.authorAvatar}
        isAnonymous={item.isAnonymous}
        body={item.body}
        imageUrl={item.imageUrl}
        video={item.video}
        createdAt={item.createdAt}
        tall={cardIsTall(index)}
        quoted
      />
    </EntryCardShell>
  );
}
