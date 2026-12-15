"use client";

/**
 * /cavalry/requests/new?section= and /cavalry/requests/[id]/edit.
 *
 * One form for a Rescue help request and a First Responders incident
 * report; the words change, the fields do not. A page rather than a
 * dialog, like every other member submission here (see
 * place-new-client.tsx for why).
 *
 * Two things the form is careful about:
 *  • An incident starts with the emergency number. Somebody reporting
 *    a fire should be told to call the fire brigade before they are
 *    asked to pick a category.
 *  • Location is approximate on purpose. The server rounds it to about
 *    1 km, and the form asks for a city, never an address.
 *
 * `volunteerCall` (Rescue's "Post a volunteer opportunity") is the same
 * request underneath, worded for someone organising help rather than
 * needing it: "how many volunteers" moves up and must be at least 1.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { AidRequestDetail } from "@/lib/aid-requests";
import { AID_LIMITS, AID_URGENCIES, INCIDENT_KINDS, RESCUE_KINDS } from "@/lib/aid-kinds";
import { serverText } from "@/lib/i18n-core";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { PhotoAttach } from "./photo-attach";
import { SensitiveCheckbox } from "./sensitive-gate";
import { useT } from "./locale-context";
import {
  AID_CARD,
  IncidentEmergencyBanner,
  aidKindLabel,
  urgencyLabel,
  type AidEmergency,
  type AidSection,
  type AidUrgencyValue,
} from "./aid-parts";

interface CountryOption {
  id: string;
  name: string;
  code?: string;
  emojiFlag: string | null;
}

interface MyStream {
  slug: string;
  title: string;
  status: "IDLE" | "LIVE" | "ENDED";
}

const LABEL = "mb-1 block text-[12px] font-medium text-[color:var(--color-text-muted)]";
const HINT = "mt-1 block text-[11.5px] text-[color:var(--color-text-subtle)]";
const FIELD =
  "h-11 w-full rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[14px] outline-none focus:border-[color:var(--color-brand)]";
const BOX = "space-y-3 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-3.5";

export function AidComposerClient({
  section,
  emergency,
  edit,
  initialKind = "",
  volunteerCall = false,
}: {
  section: AidSection;
  /** The member's own emergency number (from the hub), for incidents. */
  emergency: AidEmergency;
  /** The request being edited; null for a new one. */
  edit: AidRequestDetail | null;
  /** A new one's kind, picked already (a section page's category tile). */
  initialKind?: string;
  /** "Post a volunteer opportunity": starts out asking for 3 volunteers. */
  volunteerCall?: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const incident = section === "FIRST_RESPONDERS";
  const kinds = incident ? INCIDENT_KINDS : RESCUE_KINDS;
  /** A new volunteer opportunity (never when editing: it is then a request like any other). */
  const opportunity = volunteerCall && !incident && !edit;

  const [kind, setKind] = useState<string>(edit?.kind ?? initialKind);
  const [title, setTitle] = useState(edit?.title ?? "");
  const [body, setBody] = useState(edit?.body ?? "");
  const [urgency, setUrgency] = useState<AidUrgencyValue>(edit?.urgency ?? (incident ? "HIGH" : "MEDIUM"));
  const [countryId, setCountryId] = useState(edit?.country?.id ?? "");
  const [city, setCity] = useState(edit?.city ?? "");
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(
    edit && edit.lat !== null && edit.lng !== null ? { lat: edit.lat, lng: edit.lng } : null,
  );
  const [locating, setLocating] = useState(false);
  const [locError, setLocError] = useState<string | null>(null);
  const [needed, setNeeded] = useState<string>(String(edit?.volunteersNeeded ?? (incident ? 0 : volunteerCall ? 3 : 1)));
  const [photoUrl, setPhotoUrl] = useState<string | null>(edit?.photoUrl ?? null);
  const [consent, setConsent] = useState(edit?.photoConsent ?? false);
  const [streamSlug, setStreamSlug] = useState(edit?.liveStream?.slug ?? "");
  const [sensitive, setSensitive] = useState(edit?.sensitive ?? false);
  const [countries, setCountries] = useState<CountryOption[]>([]);
  const [streams, setStreams] = useState<MyStream[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A new request held for a moderator: say so instead of redirecting. */
  const [held, setHeld] = useState<{ id: string } | null>(null);

  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/public/geo/countries").catch(() => null);
      const d = (await res?.json().catch(() => ({ items: [] }))) as { items?: CountryOption[] } | undefined;
      setCountries(d?.items ?? []);
    })();
    void (async () => {
      const res = await fetch("/api/user/live/mine", { cache: "no-store" }).catch(() => null);
      if (!res?.ok) return;
      const d = (await res.json().catch(() => null)) as { streams?: MyStream[] } | null;
      setStreams(d?.streams ?? []);
    })();
  }, []);

  // Keep the linked broadcast in the list even if it isn't among the latest.
  const streamOptions: MyStream[] =
    edit?.liveStream && !streams.some((s) => s.slug === edit.liveStream!.slug)
      ? [edit.liveStream, ...streams]
      : streams;

  const locate = () => {
    setLocError(null);
    if (!("geolocation" in navigator)) {
      setLocError(t("cavalry.req.locNotSupported", "Your browser can't share a location."));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        // Rounded here too, so nothing finer than ~1 km ever leaves the browser.
        setCoords({
          lat: Math.round(pos.coords.latitude * 100) / 100,
          lng: Math.round(pos.coords.longitude * 100) / 100,
        });
      },
      () => {
        setLocating(false);
        setLocError(t("cavalry.req.locFailed", "Couldn't get your location. Type the city instead."));
      },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 300000 },
    );
  };

  const neededNum = Number(needed);
  const neededOk = opportunity
    ? Number.isInteger(neededNum) && neededNum >= 1 && neededNum <= AID_LIMITS.volunteersNeededMax
    : needed === "" || (Number.isInteger(neededNum) && neededNum >= 0 && neededNum <= AID_LIMITS.volunteersNeededMax);
  const ready =
    !!kind &&
    title.trim().length >= 5 &&
    body.trim().length >= AID_LIMITS.bodyMin &&
    neededOk &&
    (!photoUrl || consent);

  const submit = async () => {
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    const payload: Record<string, unknown> = {
      kind,
      title: title.trim(),
      body: body.trim(),
      urgency,
      countryId: countryId || null,
      city: city.trim() || null,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      photoUrl: photoUrl ?? null,
      photoConsent: !!photoUrl && consent,
      volunteersNeeded: needed === "" ? 0 : neededNum,
      liveStreamSlug: streamSlug || null,
      sensitive,
    };
    if (!edit) {
      payload.section = section;
      // Blank means "my profile country": leave it to the server.
      if (!countryId) delete payload.countryId;
    }
    try {
      const res = await fetch(edit ? `/api/user/cavalry/requests/${edit.id}` : "/api/user/cavalry/requests", {
        method: edit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const d = (await res.json().catch(() => ({}))) as { item?: AidRequestDetail; error?: string };
      if (!res.ok || !d.item) {
        setError(serverText(t, d?.error) || t("cavalry.req.saveFailed", "Couldn't save it. Try again."));
        return;
      }
      if (!edit && d.item.status === "PENDING") {
        setHeld({ id: d.item.id });
        return;
      }
      router.push(`/cavalry/requests/${d.item.id}`);
      router.refresh();
    } catch {
      setError(t("cavalry.req.network", "Network error. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const cancelHref = edit
    ? `/cavalry/requests/${edit.id}`
    : opportunity
      ? "/cavalry/rescue"
      : `/cavalry/requests?section=${section}`;

  const neededField = (
    <label className="block max-w-[260px]">
      <span className={LABEL}>
        {opportunity
          ? t("cavalry.req.oppNeeded", "How many volunteers?")
          : incident
            ? t("cavalry.req.respondersNeeded", "Responders needed")
            : t("cavalry.req.volunteersNeeded", "Volunteers needed")}
      </span>
      <Input
        type="number"
        inputMode="numeric"
        min={opportunity ? 1 : 0}
        max={AID_LIMITS.volunteersNeededMax}
        value={needed}
        invalid={!neededOk}
        onChange={(e) => setNeeded(e.target.value)}
      />
      <span className={HINT}>
        {opportunity
          ? t("cavalry.req.oppNeededHint", "Members can offer until this many are accepted. You choose who comes.")
          : incident
            ? t("cavalry.req.respondersNeededHint", "Leave 0 if you're not sure. Verified responders can respond either way.")
            : t("cavalry.req.volunteersNeededHint", "0 means you're not asking for people to come and help.")}
      </span>
    </label>
  );

  if (held) {
    return (
      <div className={`${AID_CARD} px-5 py-10 text-center`}>
        <span className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden>
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
            <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
          </svg>
        </span>
        <p className="text-[16px] font-semibold">{t("cavalry.req.heldTitle", "Thanks. It's waiting for a moderator.")}</p>
        <p className="mx-auto mt-1.5 max-w-[44ch] text-[13.5px] text-[color:var(--color-text-muted)]">
          {t(
            "cavalry.req.heldBlurb",
            "Something in it matched our word filter, so a moderator will take a quick look before it appears. Only you can see it for now.",
          )}
        </p>
        <div className="mt-4 flex items-center justify-center gap-2">
          <Link href={`/cavalry/requests/${held.id}`}>
            <Button size="sm">{t("cavalry.req.viewIt", "View it")}</Button>
          </Link>
          <Link href="/cavalry/requests?section=mine">
            <Button variant="secondary" size="sm">
              {t("cavalry.req.myRequests", "My requests")}
            </Button>
          </Link>
        </div>
      </div>
    );
  }

  return (
    <>
      <Link
        href={cancelHref}
        className="mb-3 inline-flex items-center gap-1 text-[13px] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-brand)]"
      >
        {edit
          ? t("cavalry.req.backToRequest", "← Back to the request")
          : opportunity
            ? t("cavalry.rescue.back", "← Rescue")
            : t("cavalry.req.backToList", "← All requests")}
      </Link>

      {incident && <IncidentEmergencyBanner emergency={emergency} />}

      <div className="overflow-hidden rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card">
        <div className="border-b border-[color:var(--color-border-soft)] px-5 py-4">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">
            {edit
              ? incident
                ? t("cavalry.req.editIncident", "Edit your incident report")
                : t("cavalry.req.editRequest", "Edit your help request")
              : incident
                ? t("cavalry.req.newIncident", "Report an incident")
                : opportunity
                  ? t("cavalry.req.oppTitle", "Post a volunteer opportunity")
                  : t("cavalry.req.newRequest", "Ask for help")}
          </h1>
          <p className="mt-1 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">
            {opportunity
              ? t(
                  "cavalry.req.oppBlurb",
                  "Organising help? Ask members to join you: a food drive, a shift at a shelter, an animal rescue, a clean-up. Any member can offer, and you choose who comes.",
                )
              : incident
              ? t(
                  "cavalry.req.newIncidentBlurb",
                  "Anyone can report an incident. Only verified first responders can respond to it, to keep untrained people out of danger.",
                )
              : t(
                  "cavalry.req.newRequestBlurb",
                  "For you, someone else or an animal. If you ask for volunteers, any member can offer to help, and you choose whose offer to accept.",
                )}
          </p>
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          <section className={BOX}>
            <p className="text-[13px] font-semibold">
              {incident
                ? t("cavalry.req.whatHappened", "What is happening")
                : opportunity
                  ? t("cavalry.req.oppWhat", "What will volunteers help with?")
                  : t("cavalry.req.whatNeeded", "What is needed")}
            </p>
            <div role="radiogroup" aria-label={t("cavalry.req.kindLabel", "Kind")} className="flex flex-wrap gap-1.5">
              {kinds.map((k) => {
                const l = aidKindLabel(t, k);
                const on = kind === k;
                return (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => setKind(k)}
                    className={
                      "inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors " +
                      (on
                        ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
                        : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
                    }
                  >
                    <span aria-hidden>{l.emoji}</span>
                    {l.label}
                  </button>
                );
              })}
            </div>

            <label className="block">
              <span className={LABEL}>{t("cavalry.req.titleLabel", "Title")}</span>
              <Input
                value={title}
                maxLength={AID_LIMITS.titleMax}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  incident
                    ? t("cavalry.req.titlePlaceholderIncident", "Flooding on the river road")
                    : opportunity
                      ? t("cavalry.req.oppTitlePlaceholder", "Volunteers to serve at the soup kitchen on Saturday")
                      : t("cavalry.req.titlePlaceholder", "Family of four needs food this week")
                }
              />
            </label>

            <label className="block">
              <span className={LABEL}>{t("cavalry.req.bodyLabel", "Description")}</span>
              <Textarea
                value={body}
                rows={6}
                maxLength={AID_LIMITS.bodyMax}
                onChange={(e) => setBody(e.target.value)}
                placeholder={
                  incident
                    ? t("cavalry.req.bodyPlaceholderIncident", "What you saw, when, and whether anyone is hurt.")
                    : opportunity
                      ? t(
                          "cavalry.req.oppBodyPlaceholder",
                          "What volunteers will do, the day and time, roughly where to meet, how long it takes, and anything to bring.",
                        )
                      : t("cavalry.req.bodyPlaceholder", "What's needed, by when, and how people can help.")
                }
              />
              <span className="mt-1 flex justify-between gap-2 text-[11.5px] text-[color:var(--color-text-subtle)]">
                <span>
                  {body.trim().length < AID_LIMITS.bodyMin
                    ? t("cavalry.req.bodyMin", "At least {n} characters.", { n: AID_LIMITS.bodyMin })
                    : ""}
                </span>
                <span className="tabular-nums">
                  {body.length}/{AID_LIMITS.bodyMax}
                </span>
              </span>
            </label>

            {opportunity && neededField}

            <div>
              <span className={LABEL}>{t("cavalry.req.urgencyLabel", "Urgency")}</span>
              <div role="radiogroup" aria-label={t("cavalry.req.urgencyLabel", "Urgency")} className="flex flex-wrap gap-1.5">
                {AID_URGENCIES.map((u) => {
                  const on = urgency === u;
                  return (
                    <button
                      key={u}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      onClick={() => setUrgency(u)}
                      className={
                        "inline-flex h-9 items-center rounded-full border px-3.5 text-[13px] font-medium transition-colors " +
                        (on
                          ? u === "CRITICAL" || u === "HIGH"
                            ? "border-[color:var(--color-danger)] bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]"
                            : "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
                          : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
                      }
                    >
                      {urgencyLabel(t, u)}
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          <section className={BOX}>
            <p className="text-[13px] font-semibold">{t("cavalry.req.where", "Where")}</p>
            <p className="text-[11.5px] text-[color:var(--color-text-subtle)]">
              {t(
                "cavalry.req.whereNote",
                "Locations are rounded to about 1 km. Don't give an exact address: share it privately with the people who come to help.",
              )}
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL}>{t("cavalry.req.countryLabel", "Country")}</span>
                <select value={countryId} onChange={(e) => setCountryId(e.target.value)} className={FIELD}>
                  <option value="">
                    {edit ? t("cavalry.req.countryNone", "Not set") : t("cavalry.req.countryProfile", "My profile country")}
                  </option>
                  {countries.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.emojiFlag ? `${c.emojiFlag} ` : ""}
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className={LABEL}>{t("cavalry.req.cityLabel", "City or area")}</span>
                <Input
                  value={city}
                  maxLength={AID_LIMITS.cityMax}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder={t("cavalry.req.cityPlaceholder", "Town, district or neighbourhood")}
                />
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {coords ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[color:var(--color-success-soft)] px-3 py-1 text-[12.5px] font-medium text-[color:var(--color-success-ink)]">
                    {t("cavalry.req.locAdded", "Approximate location added")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCoords(null)}
                    className="text-[12.5px] font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-danger)]"
                  >
                    {t("cavalry.req.locRemove", "Remove")}
                  </button>
                </>
              ) : (
                <Button type="button" variant="secondary" size="sm" loading={locating} onClick={locate}>
                  {t("cavalry.req.useLocation", "Use my approximate location")}
                </Button>
              )}
              {locError && <span className="text-[12px] text-[color:var(--color-danger)]">{locError}</span>}
            </div>
          </section>

          <section className={BOX}>
            <p className="text-[13px] font-semibold">{t("cavalry.req.extras", "Anything else (optional)")}</p>
            {!opportunity && neededField}

            <div>
              <span className={LABEL}>{t("cavalry.req.photoLabel", "Photo")}</span>
              <PhotoAttach
                value={photoUrl}
                onChange={(url) => {
                  setPhotoUrl(url);
                  if (!url) setConsent(false);
                }}
                disabled={saving}
              />
              {photoUrl && (
                <label className="mt-2 flex cursor-pointer items-start gap-2 rounded-[12px] border border-[color:var(--color-border)] px-3 py-2.5">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                    className="mt-0.5 accent-[color:var(--color-brand)]"
                  />
                  <span className="text-[13px] leading-snug">
                    {t("cavalry.req.photoConsent", "Everyone recognisable in this photo agreed to it being shared.")}
                  </span>
                </label>
              )}
              {photoUrl && !consent && (
                <span className={HINT}>{t("cavalry.req.photoConsentNeeded", "Tick the box to post with this photo, or remove it.")}</span>
              )}
              <SensitiveCheckbox
                checked={sensitive}
                onChange={setSensitive}
                disabled={saving}
                locked={!!edit?.sensitiveLocked && sensitive}
                className="mt-2 rounded-[12px] border border-[color:var(--color-border)] px-3 py-2.5"
              />
            </div>

            {streamOptions.length > 0 && (
              <label className="block">
                <span className={LABEL}>{t("cavalry.req.linkStream", "Link one of my broadcasts")}</span>
                <select value={streamSlug} onChange={(e) => setStreamSlug(e.target.value)} className={FIELD}>
                  <option value="">{t("cavalry.req.noStream", "No broadcast")}</option>
                  {streamOptions.map((s) => (
                    <option key={s.slug} value={s.slug}>
                      {s.status === "LIVE" ? `● ${s.title}` : s.title}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </section>
        </div>

        <div className="border-t border-[color:var(--color-border-soft)] px-4 py-3 sm:px-5">
          {error && (
            <p className="mb-2 text-[12.5px] text-[color:var(--color-danger)]" role="alert">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <Link href={cancelHref}>
              <Button variant="secondary" size="sm">
                {t("cavalry.req.cancel", "Cancel")}
              </Button>
            </Link>
            <Button size="sm" loading={saving} onClick={() => void submit()} disabled={!ready}>
              {edit
                ? t("cavalry.req.save", "Save changes")
                : incident
                  ? t("cavalry.req.submitIncident", "Report incident")
                  : opportunity
                    ? t("cavalry.req.oppSubmit", "Post opportunity")
                    : t("cavalry.req.submitRequest", "Post request")}
            </Button>
          </div>
        </div>
      </div>
    </>
  );
}
