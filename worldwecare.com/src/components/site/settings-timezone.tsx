"use client";

/**
 * "Time zone" under Settings → Preferences. Class reminders and "class
 * moved" notices state times in it (lib/class-times.ts), and the daily
 * digest arrives by it. The same saved value as the digest's
 * (User.timezone), through the same endpoint:
 * GET/PATCH /api/user/settings/digest { timezone }.
 */

import { useEffect, useMemo, useState } from "react";
import { useT } from "./locale-context";

function browserZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
}

function allZones(): string[] {
  try {
    const list = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone");
    if (list?.length) return list.includes("UTC") ? list : [...list, "UTC"];
  } catch {
    /* older engines */
  }
  return ["UTC", "Europe/London", "Europe/Dublin", "Europe/Paris", "Europe/Berlin", "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles", "Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Asia/Tokyo", "Australia/Sydney", "Africa/Lagos", "Africa/Nairobi"];
}

export function TimezoneRow({ say }: { say: (tone: "ok" | "bad", text: string) => void }) {
  const t = useT();
  const [saved, setSaved] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [device, setDevice] = useState("UTC");
  useEffect(() => setDevice(browserZone()), []);
  const zones = useMemo(() => allZones(), []);

  useEffect(() => {
    void fetch("/api/user/settings/digest", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { settings?: { timezone: string | null } } | null) => setSaved(d?.settings?.timezone ?? null))
      .catch(() => setSaved(null));
  }, []);

  const save = async (zone: string) => {
    if (!zone || busy) return;
    setBusy(true);
    const res = await fetch("/api/user/settings/digest", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ timezone: zone }),
    }).catch(() => null);
    setBusy(false);
    if (res?.ok) {
      setSaved(zone);
      say("ok", t("settings.tzSaved", "Time zone saved."));
    } else say("bad", t("settings.couldNotSave", "Couldn't save that."));
  };

  const base = [device, ...zones.filter((z) => z !== device)];
  const ordered = saved && !base.includes(saved) ? [saved, ...base] : base;

  return (
    <div className="border-t border-[color:var(--color-border-soft)] py-4 first:border-t-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-[14px] font-medium leading-tight">{t("settings.tz", "Time zone")}</p>
          <p className="mt-1 max-w-[52ch] text-[12px] leading-relaxed text-[color:var(--color-text-subtle)]">
            {saved === null
              ? t("settings.tzUnset", "Not set yet. Class reminders use the course's time zone until you choose yours.")
              : t("settings.tzHint", "Class reminders, changed class times and the daily digest use it.")}
          </p>
          {saved && saved !== device && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void save(device)}
              className="mt-1 text-[12px] font-medium text-[color:var(--color-brand)] hover:underline disabled:opacity-50"
            >
              {t("settings.tzUseDevice", "Use this device's time zone ({zone})", { zone: device })}
            </button>
          )}
        </div>
        <select
          aria-label={t("settings.tz", "Time zone")}
          value={saved ?? ""}
          disabled={busy || saved === undefined}
          onChange={(e) => void save(e.target.value)}
          className="h-10 w-full min-w-0 max-w-[260px] rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[13.5px] focus:border-[color:var(--color-brand)] focus:outline-none focus:ring-4 focus:ring-[color:var(--color-brand-soft)] disabled:opacity-50 sm:w-auto sm:min-w-[200px]"
        >
          {!saved && <option value="">{t("settings.tzChoose", "Choose…")}</option>}
          {ordered.map((z) => (
            <option key={z} value={z}>
              {z === device ? t("settings.tzDeviceOption", "{zone} (this device)", { zone: z.replace(/_/g, " ") }) : z.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}
