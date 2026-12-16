"use client";

/**
 * Shown on /u/[id] in place of a private member's posts, streaks and
 * badges (lib/privacy): they only show to people who follow each other.
 */
import { useT } from "./locale-context";

export function PrivateProfileNotice({ name }: { name: string }) {
  const t = useT();
  return (
    <section className="mt-4 flex items-start gap-3 rounded-[16px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-5 py-5 shadow-[var(--shadow-card)]">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand)]/10 text-[color:var(--color-brand)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <rect x="5" y="10.5" width="14" height="10" rx="2" />
          <path d="M8 10.5V7.5a4 4 0 018 0v3" />
        </svg>
      </span>
      <div className="min-w-0">
        <h2 className="text-[15.5px] font-semibold leading-tight tracking-[-0.015em]">
          {t("privacy.profilePrivateTitle", "This profile is private")}
        </h2>
        <p className="mt-1 max-w-[56ch] text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">
          {t(
            "privacy.profilePrivateBody",
            "{name} shares their posts, groups and details only with people they follow back. Get inspired by them, and once they follow you too, you'll see everything.",
            { name },
          )}
        </p>
      </div>
    </section>
  );
}
