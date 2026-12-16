"use client";

/**
 * /settings/notifications — which notifications reach the member by
 * push and by email, one row per group (src/lib/notification-prefs.ts).
 *
 * Every switch saves the moment it is flipped: there is no Save button
 * to forget. The change shows at once and is put back, with a message,
 * if the server says no.
 *
 * The in-app list is not on this page because it can't be changed: it
 * always keeps everything. Crisis alerts and account and security
 * notices belong to no group, so nothing here can mute them.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { SiteShell, type ShellViewer } from "./site-shell";
import { NavIcon } from "./nav-icons";
import { Group, Skeleton, Toast } from "./settings-client";
import { Switch } from "@/components/ui/switch";
import { useT } from "./locale-context";
import { browserAlertsSupported, getBrowserAlertsPref, setBrowserAlertsPref } from "./message-alerts";

type NotifGroup =
  | "social"
  | "messages"
  | "events"
  | "submissions"
  | "confessions"
  | "money"
  | "cavalry"
  | "education"
  | "account"
  | "announcements";
type Channel = "push" | "email";

interface Prefs {
  push: Record<NotifGroup, boolean>;
  email: Record<NotifGroup, boolean>;
}

interface PrefsResponse {
  prefs: Prefs;
  groups: NotifGroup[];
  emailGroups: NotifGroup[];
}

type T = ReturnType<typeof useT>;

/** The name and the "what's in it" line for each group. Literal keys for the extractor. */
function groupLabels(t: T): Record<NotifGroup, { name: string; hint: string }> {
  return {
    social: {
      name: t("notifprefs.groupSocial", "Social"),
      hint: t(
        "notifprefs.groupSocialHintEmail",
        "Likes, comments, replies and people newly inspired by you. Emails cover comments and replies, at most one an hour per conversation.",
      ),
    },
    messages: {
      name: t("notifprefs.groupMessages", "Messages"),
      hint: t("notifprefs.groupMessagesHint", "Direct messages, plus replies, mentions and reactions in chatrooms."),
    },
    events: {
      name: t("notifprefs.groupEvents", "Events"),
      hint: t(
        "notifprefs.groupEventsHint",
        "Reminders, changes and cancellations for events, and decisions on events you submit.",
      ),
    },
    submissions: {
      name: t("notifprefs.groupSubmissions", "Your submissions"),
      hint: t(
        "notifprefs.groupSubmissionsHintNoConfessions",
        "Decisions on the places, petitions, campaigns and Town Hero nominations you send in.",
      ),
    },
    confessions: {
      name: t("notifprefs.groupConfessions", "Your confessions"),
      hint: t(
        "notifprefs.groupConfessionsHint",
        "Reactions and comments on your confessions, and decisions on them. Reactions never say who. Emails come at most once an hour per confession.",
      ),
    },
    money: {
      name: t("notifprefs.groupMoney", "Money"),
      hint: t("notifprefs.groupMoneyHint", "Donations you receive and updates on your payouts."),
    },
    cavalry: {
      name: t("notifprefs.groupCavalry", "Cavalry"),
      hint: t(
        "notifprefs.groupCavalryHintEmail",
        "Updates on help requests you made or offered to help with, and urgent requests in your country if you're a verified responder or organisation.",
      ),
    },
    education: {
      name: t("notifprefs.groupEducation", "Education"),
      hint: t("notifprefs.groupEducationHintEmail", "Enrolment confirmations, classes moved or cancelled, course changes and class reminders."),
    },
    account: {
      name: t("notifprefs.groupAccount", "Verification and support"),
      hint: t("notifprefs.groupAccountHint", "Decisions on your verification and replies to your support tickets."),
    },
    announcements: {
      name: t("notifprefs.groupAnnouncements", "Announcements"),
      hint: t("notifprefs.groupAnnouncementsHint", "News and notices from the World We Care team."),
    },
  };
}

export function NotificationPrefsClient({ viewer }: { viewer: ShellViewer }) {
  const t = useT();
  const labels = groupLabels(t);
  const [data, setData] = useState<PrefsResponse | null>(null);
  const [failed, setFailed] = useState(false);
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
      const res = await fetch("/api/user/settings/notifications", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) {
        setFailed(true);
        return;
      }
      setData((await res.json()) as PrefsResponse);
    })();
  }, []);

  const setOne = (channel: Channel, group: NotifGroup, value: boolean) =>
    setData((d) => (d ? { ...d, prefs: { ...d.prefs, [channel]: { ...d.prefs[channel], [group]: value } } } : d));

  const toggle = async (channel: Channel, group: NotifGroup, value: boolean) => {
    // Shown at once. The server merges, so each switch is its own save.
    setOne(channel, group, value);
    const res = await fetch("/api/user/settings/notifications", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ [channel]: { [group]: value } }),
    }).catch(() => null);
    if (res?.ok) {
      say("ok", t("notifprefs.saved", "Saved"));
    } else {
      setOne(channel, group, !value);
      say("bad", t("notifprefs.notSaved", "Couldn't save that. Try again."));
    }
  };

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
            {t("notifprefs.title", "Notifications")}
          </h1>
          <p className="mt-1 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
            {t("notifprefs.subtitle", "Choose what reaches your phone and your inbox. Changes save as you make them.")}
          </p>
        </header>

        <Note />

        {failed ? (
          <p className="rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] px-5 py-6 text-center text-[13.5px] text-[color:var(--color-text-muted)]">
            {t("notifprefs.loadFailed", "Couldn't load your notification settings. Refresh to try again.")}
          </p>
        ) : data === null ? (
          <Skeleton />
        ) : (
          <Group
            icon="bell"
            title={t("notifprefs.groupsTitle", "What reaches you")}
            subtitle={t(
              "notifprefs.groupsSubEmail",
              "Push is the alert on your phone. Email is only sent for the things worth keeping in your inbox. Emails about comments and confessions are off until you turn them on.",
            )}
          >
            <div
              aria-hidden
              className="grid grid-cols-[1fr_3.5rem_3.5rem] items-end gap-x-2 pb-1 pt-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]"
            >
              <span />
              <span className="text-center">{t("notifprefs.push", "Push")}</span>
              <span className="text-center">{t("notifprefs.email", "Email")}</span>
            </div>
            <ul>
              {data.groups.map((g) => {
                const label = labels[g] ?? { name: g, hint: "" };
                const hasEmail = data.emailGroups.includes(g);
                return (
                  <li
                    key={g}
                    className="grid grid-cols-[1fr_3.5rem_3.5rem] items-center gap-x-2 border-t border-[color:var(--color-border-soft)] py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-[14px] font-medium leading-tight">{label.name}</p>
                      {label.hint && (
                        <p className="mt-1 max-w-[52ch] text-[12px] leading-relaxed text-[color:var(--color-text-subtle)]">
                          {label.hint}
                        </p>
                      )}
                    </div>
                    <div className="flex justify-center">
                      <Switch
                        checked={data.prefs.push[g] !== false}
                        onChange={(v) => void toggle("push", g, v)}
                        label={t("notifprefs.pushFor", "Push notifications for {group}", { group: label.name })}
                      />
                    </div>
                    <div className="flex justify-center">
                      {hasEmail ? (
                        <Switch
                          checked={data.prefs.email[g] !== false}
                          onChange={(v) => void toggle("email", g, v)}
                          label={t("notifprefs.emailFor", "Emails for {group}", { group: label.name })}
                        />
                      ) : (
                        <span
                          title={t("notifprefs.noEmail", "We don't send emails for these.")}
                          className="text-[13px] text-[color:var(--color-text-subtle)]"
                        >
                          <span aria-hidden>—</span>
                          <span className="sr-only">{t("notifprefs.noEmail", "We don't send emails for these.")}</span>
                        </span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </Group>
        )}

        <BrowserAlerts say={say} />
      </div>

      {toast && <Toast tone={toast.tone}>{toast.text}</Toast>}
    </SiteShell>
  );
}

/** What the switches don't touch: the in-app list, crisis alerts, account and security notices. */
function Note() {
  const t = useT();
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] px-4 py-3.5">
      <span className="mt-px text-[color:var(--color-brand)]">
        <NavIcon name="shield" size={17} />
      </span>
      <div className="min-w-0 space-y-1 text-[12.5px] leading-relaxed text-[color:var(--color-text-muted)]">
        <p>
          {t(
            "notifprefs.noteInApp",
            "Your notifications list on the site always keeps everything. These switches only decide what also reaches you by push or email, so you won't miss anything by turning one off.",
          )}
        </p>
        <p>
          {t(
            "notifprefs.noteAlways",
            "Crisis alerts and notices about your account's security always reach you. They can't be switched off, because someone may be in danger or your account may need you.",
          )}
        </p>
      </div>
    </div>
  );
}

/**
 * Browser notifications for new messages while the site is open in a
 * background tab (message-alerts.tsx). Kept per browser, because the
 * permission it needs is per browser too. The in-site pop-up needs no
 * switch: muting a conversation is how to quiet one.
 */
function BrowserAlerts({ say }: { say: (tone: "ok" | "bad", text: string) => void }) {
  const t = useT();
  const [on, setOn] = useState(false);
  const [supported, setSupported] = useState(true);
  useEffect(() => {
    setSupported(browserAlertsSupported());
    setOn(getBrowserAlertsPref() && browserAlertsSupported() && Notification.permission === "granted");
  }, []);
  const flip = async (v: boolean) => {
    setOn(v);
    const r = await setBrowserAlertsPref(v);
    setOn(r === "on");
    if (r === "denied") say("bad", t("notifprefs.browserDenied", "Your browser blocked notifications. Allow them for this site in the browser's settings, then try again."));
    else say("ok", t("notifprefs.saved", "Saved"));
  };
  return (
    <Group
      icon="chat"
      title={t("notifprefs.browserTitle", "On this browser")}
      subtitle={t("notifprefs.browserSub", "While World We Care is open, new messages pop up on the page. Muted conversations stay quiet.")}
    >
      <div className="flex items-center justify-between gap-4 border-t border-[color:var(--color-border-soft)] py-3.5">
        <div className="min-w-0">
          <p className="text-[14px] font-medium leading-tight">{t("notifprefs.browserMessages", "Browser notifications for new messages")}</p>
          <p className="mt-1 max-w-[52ch] text-[12px] leading-relaxed text-[color:var(--color-text-subtle)]">
            {supported
              ? t("notifprefs.browserMessagesHint", "Also show a notification from your browser when the site is in another tab or window. Your browser will ask first.")
              : t("notifprefs.browserUnsupported", "This browser can't show notifications for websites.")}
          </p>
        </div>
        <Switch
          checked={on}
          disabled={!supported}
          onChange={(v) => void flip(v)}
          label={t("notifprefs.browserMessages", "Browser notifications for new messages")}
        />
      </div>
    </Group>
  );
}
