"use client";

/**
 * Shown when a page fails to load on the server or crashes in the
 * browser. Offers a retry and a way home instead of Next's bare
 * "Application error" text. The details go to the server log, not here.
 */
import Link from "next/link";
import { useEffect } from "react";
import { useT } from "@/components/site/locale-context";

export default function PageError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main id="main" tabIndex={-1} className="flex min-h-dvh outline-none items-center justify-center bg-[color:var(--color-surface)] px-6 py-16">
      <div className="max-w-md text-center">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.02em]">{t("pageError.heading", "Something went wrong")}</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[color:var(--color-text-muted)]">
          {t("pageError.body", "This page didn't load. Please try again in a moment.")}
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex h-11 items-center justify-center rounded-[12px] bg-[color:var(--color-brand)] px-5 text-[15px] font-medium text-[color:var(--color-on-brand)] shadow-[var(--shadow-brand)] hover:bg-[color:var(--color-brand-hover)]"
          >
            {t("pageError.retry", "Try again")}
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-5 text-[15px] font-medium text-[color:var(--color-text)] hover:bg-[color:var(--color-surface-hover)]"
          >
            {t("pageError.home", "Go to the home page")}
          </Link>
        </div>
      </div>
    </main>
  );
}
