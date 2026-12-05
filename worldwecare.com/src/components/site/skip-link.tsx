"use client";

/**
 * "Skip to content": the first thing a keyboard or screen-reader user
 * reaches on every page, so they don't tab through the whole header and
 * menu each time. Hidden until it has focus. Pages mark their content
 * with id="main".
 */
import { useT } from "./locale-context";

export function SkipLink() {
  const t = useT();
  return (
    <a
      href="#main"
      className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[100] focus:rounded-[10px] focus:bg-[color:var(--color-brand)] focus:px-4 focus:py-2.5 focus:text-[14px] focus:font-semibold focus:text-[color:var(--color-on-brand)] focus:shadow-lg"
    >
      {t("a11y.skipToContent", "Skip to content")}
    </a>
  );
}
