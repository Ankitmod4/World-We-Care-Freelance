"use client";

/**
 * /settings/sensitive-content — how posts, broadcasts and help
 * requests marked with a content warning are shown to this member
 * (src/lib/sensitive.ts):
 *   WARN  blurred behind "Sensitive content … View" (the default)
 *   SHOW  shown straight away, with a small label
 *   HIDE  left out of feeds and lists; opened directly it is WARN
 *
 * Saves the moment a choice is picked, like the notification switches,
 * and is put back with a message if the server says no.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SiteShell, type ShellViewer } from "./site-shell";
import { Group, Skeleton, Toast } from "./settings-client";
import { useT } from "./locale-context";

type Pref = "WARN" | "SHOW" | "HIDE";

export function SensitivePrefsClient({ viewer }: { viewer: ShellViewer }) {
  const t = useT();
  const [pref, setPref] = useState<Pref | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((tone: "ok" | "bad", text: string) => {
    if (timer.current) clearTimeout(timer.current);
    setToast({ tone, text });
    timer.current = setTimeout(() => setToast(null), 2400);
  }, []);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/user/settings/sensitive-content", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) {
        setFailed(true);
        return;
      }
      const d = (await res.json().catch(() => null)) as { pref?: Pref } | null;
      setPref(d?.pref ?? "WARN");
    })();
  }, []);

  const choose = async (next: Pref) => {
    if (saving || next === pref) return;
    const before = pref;
    setPref(next);
    setSaving(true);
    const res = await fetch("/api/user/settings/sensitive-content", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pref: next }),
    }).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      say("ok", t("sensitiveprefs.saved", "Saved"));
    } else {
      setPref(before);
      say("bad", t("sensitiveprefs.notSaved", "Couldn't save that. Try again."));
    }
  };

  const options: { value: Pref; label: string; hint: string }[] = [
    {
      value: "WARN",
      label: t("sensitiveprefs.warn", "Warn me first (recommended)"),
      hint: t("sensitiveprefs.warnHint", "Photos and video are blurred until you choose View."),
    },
    {
      value: "SHOW",
      label: t("sensitiveprefs.show", "Show it straight away"),
      hint: t("sensitiveprefs.showHint", "Shown as normal, with a small \"Sensitive\" label."),
    },
    {
      value: "HIDE",
      label: t("sensitiveprefs.hide", "Don't show it in feeds and lists"),
      hint: t(
        "sensitiveprefs.hideHint",
        "Left out of the feed, Live and help requests. If you open one from a link, you'll still be warned first.",
      ),
    },
  ];

  return (
    <SiteShell viewer={viewer} hideRightRail>
      <div className="mx-auto max-w-[660px] space-y-4 pb-8">
        <header>
          <Link
            href="/settings"
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
          >
            <span aria-hidden>‹</span>
            {t("menu.settings", "Settings")}
          </Link>
          <h1 className="mt-1 text-[27px] font-semibold leading-tight tracking-[-0.025em] sm:text-[30px]">
            {t("sensitiveprefs.title", "Sensitive content")}
          </h1>
          <p className="mt-1 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
            {t(
              "sensitiveprefs.subtitle",
              "Some posts, broadcasts and help requests carry a content warning because they may show injury, violence or death. Choose how you see them.",
            )}
          </p>
        </header>

        {failed ? (
          <p className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] px-5 py-6 text-center text-[13.5px] text-[color:var(--color-text-muted)]">
            {t("sensitiveprefs.loadFailed", "Couldn't load this setting. Refresh to try again.")}
          </p>
        ) : pref === null ? (
          <Skeleton />
        ) : (
          <Group
            icon="shield"
            title={t("sensitiveprefs.groupTitle", "When something carries a warning")}
            subtitle={t(
              "sensitiveprefs.groupSub",
              "Your own posts are always shown to you as normal. Text is never hidden, only photos and video.",
            )}
          >
            <fieldset className="pt-1">
              <legend className="sr-only">{t("sensitiveprefs.title", "Sensitive content")}</legend>
              <ul>
                {options.map((o) => (
                  <li key={o.value} className="border-t border-[color:var(--color-border-soft)] first:border-t-0">
                    <label className="flex cursor-pointer items-start gap-3 py-3.5">
                      <input
                        type="radio"
                        name="sensitive-pref"
                        value={o.value}
                        checked={pref === o.value}
                        disabled={saving}
                        onChange={() => void choose(o.value)}
                        className="mt-1 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
                      />
                      <span className="min-w-0">
                        <span className="block text-[14px] font-medium leading-tight">{o.label}</span>
                        <span className="mt-1 block max-w-[52ch] text-[12px] leading-relaxed text-[color:var(--color-text-subtle)]">
                          {o.hint}
                        </span>
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            </fieldset>
          </Group>
        )}
      </div>

      {toast && <Toast tone={toast.tone}>{toast.text}</Toast>}
    </SiteShell>
  );
}
