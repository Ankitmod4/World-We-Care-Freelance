"use client";

/**
 * Content warnings (src/lib/sensitive.ts; docs/api-types.ts
 * `ContentWarnings`). Posts, broadcasts and help requests carry
 * `sensitive`, `sensitiveLocked` and `contentGate`, worked out on the
 * server for this viewer. Here is how each one looks:
 *
 *   NONE     the media as normal (a small "Sensitive" label is the
 *            caller's job, next to the title or author).
 *   WARN     the media blurred behind "Sensitive content … View".
 *            Revealing is local state: nothing is saved.
 *   SIGN_IN  signed out. The server already left the media out, so
 *            this is a box with "Sign in to see this" instead.
 *
 * Text is never hidden; only what wraps photos, video and players.
 */

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { serverText, type TFunction } from "@/lib/i18n-core";
import { useT } from "./locale-context";

export type ContentGate = "NONE" | "WARN" | "SIGN_IN";
export type SensitiveKind = "post" | "stream" | "aid";

/** What every sensitive-aware item carries (all optional so older shapes still fit). */
export interface SensitiveFields {
  sensitive?: boolean;
  sensitiveLocked?: boolean;
  contentGate?: ContentGate;
}

/* ── the label ───────────────────────────────────────────────── */

export function SensitiveBadge({ className = "" }: { className?: string }) {
  const t = useT();
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 rounded-full bg-[color:var(--color-warning-soft)] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-warning-ink)] ${className}`}
      title={t("content.sensitive.badgeHint", "May show injury, violence or death.")}
    >
      <WarnIcon size={11} />
      {t("content.sensitive.badge", "Sensitive")}
    </span>
  );
}

/* ── the gate ────────────────────────────────────────────────── */

/**
 * Wrap the media of one item. `variant="thumb"` is for small pictures
 * inside a link (cards): blurred with no button, since the click
 * belongs to the card and the page behind it has the full gate.
 */
export function SensitiveGate({
  gate,
  children,
  variant = "full",
  signInNext,
  className = "",
}: {
  gate: ContentGate | undefined;
  children: React.ReactNode;
  variant?: "full" | "thumb";
  /** Where to come back to after signing in. Defaults to this page. */
  signInNext?: string;
  className?: string;
}) {
  const t = useT();
  const pathname = usePathname();
  const [revealed, setRevealed] = useState(false);

  if (!gate || gate === "NONE" || (gate === "WARN" && revealed)) return <>{children}</>;

  if (gate === "SIGN_IN") {
    if (variant === "thumb") return null;
    return <SensitiveSignInBox next={signInNext ?? pathname ?? "/"} className={`mt-3 ${className}`} />;
  }

  // WARN
  if (variant === "thumb") {
    return (
      <div
        className={`relative shrink-0 overflow-hidden rounded-[12px] ${className}`}
        role="img"
        aria-label={t("content.sensitive.title", "Sensitive content")}
      >
        <div aria-hidden inert className="pointer-events-none select-none blur-md">
          {children}
        </div>
        <span aria-hidden className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
          <WarnIcon size={18} />
        </span>
      </div>
    );
  }

  return (
    <div className={`relative mt-3 min-h-[200px] overflow-hidden rounded-[12px] bg-[color:var(--color-surface-muted)] ${className}`}>
      {/* Children keep their own top margin; the frame supplies it instead. */}
      <div aria-hidden inert className="pointer-events-none select-none blur-2xl [&>*:first-child]:mt-0">
        {children}
      </div>
      <SensitiveWarnOverlay onView={() => setRevealed(true)} />
    </div>
  );
}

/**
 * The "Sensitive content … View" layer, absolutely placed over whatever
 * holds it (the live player uses it on its own, without blurring).
 */
export function SensitiveWarnOverlay({ onView }: { onView: () => void }) {
  const t = useT();
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/55 px-4 text-center text-white">
      <WarnIcon size={22} />
      <p className="text-[14.5px] font-semibold tracking-[-0.01em]">
        {t("content.sensitive.title", "Sensitive content")}
      </p>
      <p className="max-w-sm text-[13px] leading-snug text-white/85">
        {t("content.sensitive.warnBody", "This may show injury, violence or death.")}
      </p>
      <button
        type="button"
        onClick={onView}
        className="mt-2 inline-flex h-9 items-center rounded-full border border-white/70 bg-white/10 px-4 text-[13px] font-semibold text-white transition-colors hover:bg-white/20"
      >
        {t("content.sensitive.view", "View")}
      </button>
    </div>
  );
}

/** Signed out: the media was never sent. */
export function SensitiveSignInBox({ next, className = "" }: { next: string; className?: string }) {
  const t = useT();
  return (
    <div
      className={`flex flex-col items-center justify-center gap-1.5 rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface-muted)] px-4 py-8 text-center ${className}`}
    >
      <span className="text-[color:var(--color-warning-ink)]">
        <WarnIcon size={22} />
      </span>
      <p className="text-[14.5px] font-semibold tracking-[-0.01em]">
        {t("content.sensitive.title", "Sensitive content")}
      </p>
      <p className="max-w-sm text-[13px] leading-snug text-[color:var(--color-text-muted)]">
        {t("content.sensitive.signInBody", "Sign in to see this. Members are 18 or over.")}
      </p>
      <Link
        href={`/login?next=${encodeURIComponent(next)}`}
        className="mt-2 inline-flex h-9 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
      >
        {t("content.sensitive.signIn", "Sign in")}
      </Link>
    </div>
  );
}

/* ── the composer tick ───────────────────────────────────────── */

export function SensitiveCheckbox({
  checked,
  onChange,
  disabled,
  locked,
  className = "",
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  disabled?: boolean;
  /** A moderator set it: shown ticked and can't be unticked. */
  locked?: boolean;
  className?: string;
}) {
  const t = useT();
  return (
    <label className={`flex cursor-pointer items-start gap-2.5 text-[13px] leading-snug ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled || locked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
      />
      <span>
        {t("content.sensitive.checkbox", "Content warning — this may show injury, violence or death")}
        {locked && (
          <span className="mt-0.5 block text-[12px] text-[color:var(--color-text-subtle)]">
            {t("content.sensitive.lockedNote", "A moderator added this warning")}
          </span>
        )}
      </span>
    </label>
  );
}

/* ── the author's add / remove ───────────────────────────────── */

/** PUT /api/user/content/sensitive. Throws the server's sentence (already translated) on failure. */
export async function putOwnSensitive(
  t: TFunction,
  kind: SensitiveKind,
  id: string,
  sensitive: boolean,
): Promise<{ sensitive: boolean; sensitiveLocked: boolean }> {
  let res: Response;
  try {
    res = await fetch("/api/user/content/sensitive", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, id, sensitive }),
    });
  } catch {
    throw new Error(t("content.sensitive.network", "Network error. Try again."));
  }
  const d = (await res.json().catch(() => ({}))) as { sensitive?: boolean; sensitiveLocked?: boolean; error?: string };
  if (!res.ok || typeof d.sensitive !== "boolean") {
    throw new Error(serverText(t, d.error) || t("content.sensitive.failed", "Couldn't change the content warning. Try again."));
  }
  return { sensitive: d.sensitive, sensitiveLocked: !!d.sensitiveLocked };
}

/**
 * "Add content warning" / "Remove content warning" for the author, or
 * "A moderator added this warning" when it is locked.
 */
export function OwnSensitiveToggle({
  kind,
  id,
  sensitive,
  locked,
  onChanged,
  onError,
  buttonClassName,
}: {
  kind: SensitiveKind;
  id: string;
  sensitive: boolean;
  locked: boolean;
  onChanged: (r: { sensitive: boolean; sensitiveLocked: boolean }) => void;
  onError: (message: string) => void;
  buttonClassName: string;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  if (sensitive && locked) {
    return (
      <span className="inline-flex items-center gap-1.5 text-[12.5px] text-[color:var(--color-text-subtle)]">
        <WarnIcon size={13} />
        {t("content.sensitive.lockedNote", "A moderator added this warning")}
      </span>
    );
  }
  return (
    <button
      type="button"
      disabled={busy}
      className={buttonClassName}
      onClick={async () => {
        setBusy(true);
        try {
          onChanged(await putOwnSensitive(t, kind, id, !sensitive));
        } catch (e) {
          onError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {sensitive
        ? t("content.sensitive.remove", "Remove content warning")
        : t("content.sensitive.add", "Add content warning")}
    </button>
  );
}

export function WarnIcon({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden>
      <path
        d="M10 3.2l7.2 12.6a.8.8 0 01-.7 1.2H3.5a.8.8 0 01-.7-1.2L10 3.2z"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M10 8.2v3.6M10 14.2v.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
    </svg>
  );
}
