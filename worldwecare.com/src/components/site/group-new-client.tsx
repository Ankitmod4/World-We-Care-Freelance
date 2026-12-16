"use client";

/**
 * /groups/new — create a group. It goes to review first (lib/groups.ts
 * rule 1); until then only its creator sees it. Same fields and limits
 * as the app's "Create a group".
 */

import { useState } from "react";
import Link from "next/link";
import { SiteShell, type ShellViewer } from "./site-shell";
import { useT } from "./locale-context";
import { PhotoDropzone, type DropzonePhoto } from "@/components/ui/photo-dropzone";
import { CountrySelect, type CountryChoice } from "@/components/ui/country-select";
import type { PublicGroupCategory } from "@/lib/groups";
import { BackLink, btnPrimary, btnSecondary, callApi, cardClass, inputClass } from "./group-parts";

const NAME_MIN = 3;
const ABOUT_MIN = 30;

export function GroupNewClient({
  viewer,
  categories,
  countries,
}: {
  viewer: ShellViewer;
  categories: PublicGroupCategory[];
  countries: CountryChoice[];
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [about, setAbout] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [countryId, setCountryId] = useState("");
  const [cover, setCover] = useState<DropzonePhoto[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const blocker =
    name.trim().length < NAME_MIN
      ? t("groups.errName", "Give the group a name — at least {min} characters.", { min: NAME_MIN })
      : !categoryId
        ? t("groups.errCategory", "Choose what the group is about.")
        : about.trim().length < ABOUT_MIN
          ? t("groups.errAbout", "Say what the group is for — at least {min} characters.", { min: ABOUT_MIN })
          : null;

  const submit = async () => {
    if (blocker) return setError(blocker);
    setBusy(true);
    setError(null);
    const r = await callApi<{ slug: string }>(
      t,
      "/api/user/groups",
      {
        method: "POST",
        body: { name: name.trim(), tagline: tagline.trim() || null, about: about.trim(), categoryId, countryId: countryId || null, coverUrl: cover[0]?.url ?? null },
      },
      t("groups.createFailed", "Couldn't create the group."),
    );
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setDone(r.data.slug);
  };

  if (done) {
    return (
      <SiteShell viewer={viewer}>
        <div className={`${cardClass} mx-auto max-w-xl p-8 text-center`}>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{t("groups.sentHeading", "Your group is on its way")}</h1>
          <p className="mt-2 text-[14px] leading-relaxed text-[color:var(--color-text-muted)]">
            {t("groups.sentMessage", "Our team checks every new group before it goes public. You'll get a notification as soon as it's live, and then people can join.")}
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link href={`/groups/${done}`} className={btnPrimary}>
              {t("groups.seeMine", "See my group")}
            </Link>
            <Link href="/groups" className={btnSecondary}>
              {t("groups.browse", "Browse groups")}
            </Link>
          </div>
        </div>
      </SiteShell>
    );
  }

  return (
    <SiteShell viewer={viewer}>
      <BackLink href="/groups" label={t("groups.all", "All groups")} />
      <div className={`${cardClass} overflow-hidden`}>
        <div className="border-b border-[color:var(--color-border-soft)] px-5 py-4">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{t("groups.createTitle", "Create a group")}</h1>
          <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">{t("groups.createSubtitle", "Bring people together around a cause")}</p>
        </div>

        <div className="space-y-4 p-5">
          <Field label={t("groups.coverLabel", "Cover photo")} hint={t("groups.coverHint", "Optional. A photo of the people or the place does more than a logo.")}>
            <PhotoDropzone value={cover} onChange={setCover} endpoint="/api/user/upload" max={1} disabled={busy} />
          </Field>

          <Field label={t("groups.nameLabel", "Group name")}>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t("groups.namePlaceholder", "Sober Sundays Bristol")} className={inputClass} />
          </Field>

          <Field label={t("groups.taglineLabel", "Tagline (optional)")}>
            <input value={tagline} onChange={(e) => setTagline(e.target.value)} maxLength={160} placeholder={t("groups.taglinePlaceholder", "One line on what you do together")} className={inputClass} />
          </Field>

          <Field label={t("groups.categoryHeading", "What's it about?")}>
            <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className={inputClass}>
              <option value="">{t("common.chooseOne", "Choose one…")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji ? `${c.emoji} ` : ""}
                  {c.name}
                </option>
              ))}
            </select>
          </Field>

          <Field
            label={t("groups.aboutLabel", "About the group")}
            hint={
              about.trim().length < ABOUT_MIN
                ? t("groups.aboutMinHint", "{count}/{min} characters minimum", { count: about.trim().length, min: ABOUT_MIN })
                : undefined
            }
          >
            <textarea
              value={about}
              onChange={(e) => setAbout(e.target.value)}
              rows={6}
              maxLength={5000}
              placeholder={t("groups.aboutPlaceholder", "Who is it for, what do you do together, and what are you working towards?")}
              className={`${inputClass} resize-y leading-relaxed`}
            />
          </Field>

          <div>
            <span className="mb-1 block text-[13.5px] font-medium">{t("groups.countryLabel", "Country")}</span>
            <span className="mb-1.5 block text-[12px] text-[color:var(--color-text-subtle)]">
              {t("groups.countryHint", "Optional — for a local group. Leave empty if anyone anywhere can join.")}
            </span>
            <CountrySelect value={countryId} onChange={setCountryId} countries={countries} placeholder={t("groups.anyCountry", "Anywhere")} />
          </div>

          <div className="rounded-xl bg-[color:var(--color-surface-muted)] p-4 text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">
            <p className="font-semibold text-[color:var(--color-text)]">{t("groups.nextHeading", "What happens next")}</p>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              <li>{t("groups.nextReview", "Our team checks the group, usually within a day. Until then only you can see it.")}</li>
              <li>{t("groups.nextOwner", "You'll run it as the group's owner. Anyone can join with one tap.")}</li>
              <li>{t("groups.nextMissionsHelp", "Members can start missions: something to do together, with a call for responders to come and help.")}</li>
              <li>{t("groups.nextPetitionsVote", "Members post petitions and vote on them. The group supports one once two thirds of its members vote for it. One post a week each, so it never gets flooded.")}</li>
            </ul>
          </div>

          {error && (
            <p className="text-[13px] text-[color:var(--color-danger)]" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1">
            <button type="button" onClick={() => void submit()} disabled={busy} className={btnPrimary}>
              {busy ? t("groups.sending", "Sending…") : t("groups.sendForReview", "Send for review")}
            </button>
            <Link href="/groups" className="text-[13.5px] text-[color:var(--color-text-muted)] hover:underline">
              {t("common.cancel", "Cancel")}
            </Link>
          </div>
        </div>
      </div>
    </SiteShell>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[13.5px] font-medium">{label}</span>
      {hint && <span className="mb-1.5 block text-[12px] text-[color:var(--color-text-subtle)]">{hint}</span>}
      {children}
    </label>
  );
}
