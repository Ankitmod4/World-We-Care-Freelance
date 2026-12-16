"use client";

/**
 * Settings → Security and Settings → Privacy, the two cards mounted in
 * settings-client.
 *
 *  • Security: recent sign-ins and failed attempts (device from the user
 *    agent, a partly masked address) and "Sign out of all other devices"
 *    (GET /api/user/settings/security, POST …/security/sign-out-others).
 *  • Privacy: private profile and "Who can message me"
 *    (GET/PATCH /api/user/settings/privacy, lib/privacy).
 */

import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { serverText } from "@/lib/i18n-core";
import { ConfirmDialog } from "./confirm-dialog";
import { useLocale, useT } from "./locale-context";
import { Group, Row } from "./settings-client";

type Say = (tone: "ok" | "bad", text: string) => void;

interface SignInEntry {
  id: string;
  at: string;
  ok: boolean;
  detail: string;
  device: string | null;
  ip: string | null;
}

type MessagePolicy = "EVERYONE" | "FOLLOWING" | "NOBODY";

interface Privacy {
  privateProfile: boolean;
  messagePolicy: MessagePolicy;
}

const SHOWN = 6;

/* ── security ────────────────────────────────────────────────── */

export function SecuritySection({ say }: { say: Say }) {
  const t = useT();
  const { locale } = useLocale();
  const [items, setItems] = useState<SignInEntry[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/user/settings/security", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      return;
    }
    const d = (await res.json()) as { signIns: SignInEntry[] };
    setFailed(false);
    setItems(d.signIns ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const signOutOthers = async () => {
    setBusy(true);
    const res = await fetch("/api/user/settings/security/sign-out-others", { method: "POST" }).catch(() => null);
    setBusy(false);
    setConfirm(false);
    say(
      res?.ok ? "ok" : "bad",
      res?.ok
        ? t("security.signedOutOthers", "Signed out everywhere else. This device stays signed in.")
        : t("security.signOutFailed", "Couldn't sign the other devices out. Try again."),
    );
  };

  const when = (iso: string) => {
    try {
      return new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
    } catch {
      return new Date(iso).toLocaleString();
    }
  };

  const shown = items ? (all ? items : items.slice(0, SHOWN)) : [];

  return (
    <Group
      icon="shield"
      title={t("security.title", "Security")}
      subtitle={t("security.subtitle", "Where your account was signed in from. If something looks wrong, change your password.")}
    >
      <Row
        label={t("security.otherDevices", "Sign out of all other devices")}
        hint={t("security.otherDevicesHint", "Phones, other browsers, anything you left signed in. You stay signed in here.")}
        action={
          <Button size="sm" variant="secondary" onClick={() => setConfirm(true)}>
            {t("security.signOutButton", "Sign out others")}
          </Button>
        }
      />

      <div className="border-t border-[color:var(--color-border-soft)] py-4">
        <p className="text-[14px] font-medium leading-tight">{t("security.recent", "Recent sign-ins")}</p>
        {items === null && !failed ? (
          <div className="mt-3 space-y-2" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-11 animate-pulse rounded-xl bg-[color:var(--color-surface-muted)]" />
            ))}
          </div>
        ) : failed ? (
          <p className="mt-2 text-[12.5px] text-[color:var(--color-text-muted)]">
            {t("security.loadFailed", "Couldn't load your sign-ins.")}{" "}
            <button type="button" onClick={() => void load()} className="font-medium text-[color:var(--color-brand)] hover:underline">
              {t("common.tryAgain", "Try again")}
            </button>
          </p>
        ) : shown.length === 0 ? (
          <p className="mt-2 text-[12.5px] text-[color:var(--color-text-subtle)]">{t("security.none", "No sign-ins recorded yet.")}</p>
        ) : (
          <ul className="mt-2">
            {shown.map((s) => (
              <li key={s.id} className="flex items-start gap-3 border-t border-[color:var(--color-border-soft)] py-2.5 first:border-t-0">
                <span
                  aria-hidden
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${s.ok ? "bg-[color:var(--color-success)]" : "bg-[color:var(--color-danger)]"}`}
                />
                <div className="min-w-0 flex-1">
                  <p className="break-words text-[13.5px] font-medium leading-snug">
                    {s.device ? serverText(t, s.device) : t("security.unknownDevice", "Unknown device")}
                    {!s.ok && (
                      <span className="ml-2 rounded-full bg-[color:var(--color-danger)]/10 px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-danger)]">
                        {t("security.failed", "Failed")}
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 break-words text-[12px] leading-relaxed text-[color:var(--color-text-muted)]">
                    <span suppressHydrationWarning>{when(s.at)}</span>
                    {s.ip ? ` · ${s.ip}` : ""}
                    {!s.ok ? ` · ${serverText(t, s.detail)}` : ""}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {items && items.length > SHOWN && (
          <button type="button" onClick={() => setAll((v) => !v)} className="mt-2 text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline">
            {all ? t("security.showFewer", "Show fewer") : t("security.showAll", "Show all {count}", { count: items.length })}
          </button>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        title={t("security.confirmTitle", "Sign out of all other devices?")}
        message={t("security.confirmBody", "Everywhere else you're signed in will need your password again. This device stays signed in.")}
        confirmLabel={t("security.signOutButton", "Sign out others")}
        cancelLabel={t("common.cancel", "Cancel")}
        loading={busy}
        onConfirm={() => void signOutOthers()}
        onCancel={() => setConfirm(false)}
      />
    </Group>
  );
}

/* ── privacy ─────────────────────────────────────────────────── */

export function PrivacySection({ say }: { say: Say }) {
  const t = useT();
  const [privacy, setPrivacy] = useState<Privacy | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void fetch("/api/user/settings/privacy", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { privacy?: Privacy } | null) => setPrivacy(d?.privacy ?? null))
      .catch(() => {});
  }, []);

  const save = async (patch: Partial<Privacy>, note: string) => {
    if (!privacy) return;
    const before = privacy;
    setPrivacy({ ...privacy, ...patch });
    setSaving(true);
    const res = await fetch("/api/user/settings/privacy", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(patch),
    }).catch(() => null);
    setSaving(false);
    if (res?.ok) {
      const d = (await res.json().catch(() => null)) as { privacy?: Privacy } | null;
      if (d?.privacy) setPrivacy(d.privacy);
      say("ok", note);
    } else {
      setPrivacy(before);
      say("bad", t("settings.couldNotSave", "Couldn't save that."));
    }
  };

  const policies: { value: MessagePolicy; label: string }[] = [
    { value: "EVERYONE", label: t("privacy.msgEveryone", "Everyone") },
    { value: "FOLLOWING", label: t("privacy.msgFollowing", "People I follow") },
    { value: "NOBODY", label: t("privacy.msgNobody", "Nobody new") },
  ];

  return (
    <Group
      icon="user"
      title={t("settings.privacyGroup.title", "Privacy")}
      subtitle={t("settings.privacyGroup.subtitle", "Who sees your profile and who can start a conversation with you.")}
    >
      {privacy === null ? (
        <div className="space-y-2 py-4" aria-hidden>
          <div className="h-12 animate-pulse rounded-xl bg-[color:var(--color-surface-muted)]" />
          <div className="h-12 animate-pulse rounded-xl bg-[color:var(--color-surface-muted)]" />
        </div>
      ) : (
        <>
          <Row
            label={t("privacy.privateProfile", "Private profile")}
            hint={t(
              "privacy.privateProfileHint",
              "Only people you follow who follow you back see your posts, groups, badges and details. Everyone else sees your name and photo. What you post by name in rooms and the feed still shows there; anonymous posts are unaffected.",
            )}
            action={
              <PrivacySwitch
                label={t("privacy.privateProfile", "Private profile")}
                checked={privacy.privateProfile}
                disabled={saving}
                onChange={(v) =>
                  void save(
                    { privateProfile: v },
                    v ? t("privacy.privateOn", "Your profile is private.") : t("privacy.privateOff", "Your profile is public."),
                  )
                }
              />
            }
          />
          <Row
            label={t("privacy.whoCanMessage", "Who can message me")}
            hint={t("privacy.whoCanMessageHint", "Applies to new conversations. Ones you already have carry on.")}
            action={
              <select
                aria-label={t("privacy.whoCanMessage", "Who can message me")}
                value={privacy.messagePolicy}
                disabled={saving}
                onChange={(e) => void save({ messagePolicy: e.target.value as MessagePolicy }, t("privacy.msgSaved", "Saved."))}
                className="h-10 min-w-[170px] rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[13.5px] focus:border-[color:var(--color-brand)] focus:outline-none focus:ring-4 focus:ring-[color:var(--color-brand-soft)] disabled:opacity-50"
              >
                {policies.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            }
          />
        </>
      )}
    </Group>
  );
}

function PrivacySwitch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-[26px] w-[46px] shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50 ${
        checked ? "bg-[color:var(--color-brand)]" : "bg-[color:var(--color-border)]"
      }`}
    >
      <span
        className={`absolute top-[3px] h-5 w-5 rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-[23px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}
