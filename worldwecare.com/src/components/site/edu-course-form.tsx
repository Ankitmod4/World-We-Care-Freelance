"use client";

/**
 * The course form: /education/teach/new (a page of its own; saving
 * creates a DRAFT and opens its manage page) and the "Details" card on
 * /education/teach/[id] (saving patches it in place).
 *
 * Courses for teenagers, children or all ages need a teacher verified
 * to work with children; for anyone else those choices are shown but
 * disabled, with the reason, and the server refuses them regardless.
 *
 * Price (part 3): typed in whole currency units ("15" or "15.00") and
 * sent as cents; empty or 0 is free. The platform's limits come from
 * the public donations config as a hint; the server checks them again
 * and its {error} is shown as is.
 */

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { serverText } from "@/lib/i18n-core";
import { Img } from "@/components/ui/img";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { parseAmountToCents } from "@/lib/money";
import { PhotoAttach } from "./photo-attach";
import { EduBookingFields, useBookingFields } from "./edu-booking";
import { EduPacingField, type EduPacing } from "./edu-pacing-field";
import { useLocale, useT } from "./locale-context";
import {
  EDU_AUDIENCES,
  EDU_BOX,
  EDU_FIELD,
  EDU_HINT,
  EDU_LABEL,
  EDU_LEVELS,
  EDU_LIMITS,
  EDU_YOUNG,
  EduBack,
  ZoneSelect,
  formatPrice,
  audienceLabel,
  browserZone,
  levelLabel,
  type EduAudience,
  type EduCategory,
  type EduCourseDetail,
  type EduLevel,
} from "./edu-parts";

function choiceClass(on: boolean, disabled = false): string {
  return (
    "inline-flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-medium transition-colors " +
    (disabled
      ? "cursor-not-allowed border-[color:var(--color-border-soft)] text-[color:var(--color-text-subtle)] opacity-60"
      : on
        ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
        : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

export function EduCourseForm({
  categories,
  worksWithChildren,
  defaultTimezone,
  edit,
  onSaved,
}: {
  categories: EduCategory[];
  worksWithChildren: boolean;
  /** The teacher profile's zone, for a new course. */
  defaultTimezone?: string | null;
  /** The course being edited; null for a new one. */
  edit: EduCourseDetail | null;
  /** Embedded on the manage page: hand the saved course back instead of navigating. */
  onSaved?: (item: EduCourseDetail) => void;
}) {
  const t = useT();
  const { locale } = useLocale();
  const router = useRouter();
  const [title, setTitle] = useState(edit?.title ?? "");
  const [summary, setSummary] = useState(edit?.summary ?? "");
  const [description, setDescription] = useState(edit?.description ?? "");
  const [outcomes, setOutcomes] = useState(edit?.outcomes ?? "");
  const [language, setLanguage] = useState(edit?.language ?? "");
  const [categoryId, setCategoryId] = useState(edit?.category?.id ?? "");
  const [level, setLevel] = useState<EduLevel>(edit?.level ?? "ALL_LEVELS");
  const [audience, setAudience] = useState<EduAudience>(edit?.audience ?? "ADULTS");
  const [coverUrl, setCoverUrl] = useState<string | null>(edit?.coverUrl ?? null);
  const [maxStudents, setMaxStudents] = useState(edit?.maxStudents ? String(edit.maxStudents) : "");
  const [timezone, setTimezone] = useState(edit?.timezone ?? defaultTimezone ?? "UTC");
  const [price, setPrice] = useState(edit && edit.priceCents > 0 ? (edit.priceCents / 100).toFixed(2) : "");
  const [acceptsDonations, setAcceptsDonations] = useState(edit?.acceptsDonations ?? true);
  const booking = useBookingFields(edit);
  const [pacing, setPacing] = useState<EduPacing>(edit?.pacing ?? "SCHEDULED");
  /** The platform's payment limits and currency, for the hint. The server checks again. */
  const [pay, setPay] = useState<{ enabled: boolean; minCents: number; maxCents: number; currency: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // A new course with no profile zone starts in this device's zone.
  useEffect(() => {
    if (!edit && !defaultTimezone) setTimezone(browserZone());
  }, [edit, defaultTimezone]);

  useEffect(() => {
    let alive = true;
    void fetch("/api/public/donations/config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { enabled?: boolean; minCents?: number; maxCents?: number; currency?: string } | null) => {
        if (alive && d && typeof d.minCents === "number" && typeof d.maxCents === "number") {
          setPay({ enabled: !!d.enabled, minCents: d.minCents, maxCents: d.maxCents, currency: d.currency ?? "usd" });
        }
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  // A retired category stays selectable on a course that already has it.
  const categoryOptions =
    edit?.category && !categories.some((c) => c.id === edit.category!.id)
      ? [{ id: edit.category.id, name: edit.category.name, emoji: edit.category.emoji }, ...categories]
      : categories;

  const maxNum = Number(maxStudents);
  const maxOk =
    maxStudents.trim() === "" || (Number.isInteger(maxNum) && maxNum >= 1 && maxNum <= EDU_LIMITS.maxStudentsMax);
  const currency = edit?.currency ?? pay?.currency ?? "usd";
  const priceTyped = price.trim();
  const priceCents = priceTyped === "" ? 0 : parseAmountToCents(priceTyped);
  const priceUnreadable = priceCents === null;
  const priceOutOfRange =
    !!pay && priceCents !== null && priceCents > 0 && (priceCents < pay.minCents || priceCents > pay.maxCents);
  const titleLen = title.trim().length;
  const summaryLen = summary.trim().length;
  const descLen = description.trim().length;
  const langLen = language.trim().length;
  const ready =
    titleLen >= EDU_LIMITS.titleMin &&
    summaryLen >= EDU_LIMITS.summaryMin &&
    descLen >= EDU_LIMITS.descriptionMin &&
    langLen >= EDU_LIMITS.languageMin &&
    maxOk &&
    !priceUnreadable &&
    (worksWithChildren || !EDU_YOUNG.includes(audience));
  const locked = !!edit && !edit.me.canEdit;

  const submit = async () => {
    if (!ready || saving || locked) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(edit ? `/api/user/education/courses/${edit.id}` : "/api/user/education/courses", {
        method: edit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          summary: summary.trim(),
          description: description.trim(),
          outcomes: outcomes.trim() || null,
          language: language.trim(),
          categoryId: categoryId || null,
          level,
          audience,
          coverUrl: coverUrl ?? null,
          maxStudents: maxStudents.trim() === "" ? null : maxNum,
          timezone,
          priceCents: priceCents ?? 0,
          acceptsDonations,
          ...booking.body,
          pacing,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { item?: EduCourseDetail; error?: string };
      if (!res.ok || !d.item) {
        setError(serverText(t, d?.error) || t("edu.saveFailed", "Couldn't save it. Try again."));
        return;
      }
      if (onSaved) {
        onSaved(d.item);
        return;
      }
      router.push(`/education/teach/${d.item.id}`);
      router.refresh();
    } catch {
      setError(t("edu.network", "Network error. Try again."));
    } finally {
      setSaving(false);
    }
  };

  const body = (
    <div className="space-y-3 p-4 sm:p-5">
      <section className={EDU_BOX}>
        <p className="text-[13px] font-semibold">{t("edu.form.basics", "The course")}</p>
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.form.title", "Title")}</span>
          <Input
            value={title}
            maxLength={EDU_LIMITS.titleMax}
            disabled={locked}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={t("edu.form.titlePlaceholder", "Conversational Spanish for beginners")}
          />
        </label>
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.form.summary", "Summary")}</span>
          <Input
            value={summary}
            maxLength={EDU_LIMITS.summaryMax}
            disabled={locked}
            onChange={(e) => setSummary(e.target.value)}
            placeholder={t("edu.form.summaryPlaceholder", "One or two sentences shown on the course card.")}
          />
          <span className="mt-1 flex justify-between gap-2 text-[11.5px] text-[color:var(--color-text-subtle)]">
            <span>
              {summaryLen < EDU_LIMITS.summaryMin
                ? t("edu.form.atLeast", "At least {n} characters.", { n: EDU_LIMITS.summaryMin })
                : ""}
            </span>
            <span className="tabular-nums">
              {summary.length}/{EDU_LIMITS.summaryMax}
            </span>
          </span>
        </label>
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.form.description", "Description")}</span>
          <Textarea
            value={description}
            rows={8}
            maxLength={EDU_LIMITS.descriptionMax}
            disabled={locked}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t(
              "edu.form.descriptionPlaceholder",
              "What students will learn, how the classes work, and anything they should bring or know first.",
            )}
          />
          <span className="mt-1 flex justify-between gap-2 text-[11.5px] text-[color:var(--color-text-subtle)]">
            <span>
              {descLen < EDU_LIMITS.descriptionMin
                ? t("edu.form.atLeast", "At least {n} characters.", { n: EDU_LIMITS.descriptionMin })
                : ""}
            </span>
            <span className="tabular-nums">
              {description.length}/{EDU_LIMITS.descriptionMax}
            </span>
          </span>
        </label>
        <label className="block">
          <span className={EDU_LABEL}>{t("edu.form.outcomes", "What students will learn (optional)")}</span>
          <Textarea
            value={outcomes}
            rows={4}
            maxLength={3000}
            disabled={locked}
            onChange={(e) => setOutcomes(e.target.value)}
            placeholder={t("edu.form.outcomesPlaceholder", "One per line, e.g.\nSolve simple equations\nRead a graph")}
          />
          <span className={EDU_HINT}>
            {t("edu.form.outcomesHint", "Up to 20 lines. Shown as \"What you'll learn\" on the course page.")}
          </span>
        </label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={EDU_LABEL}>{t("edu.form.category", "Subject")}</span>
            <select value={categoryId} disabled={locked} onChange={(e) => setCategoryId(e.target.value)} className={EDU_FIELD}>
              <option value="">{t("edu.form.noCategory", "No subject")}</option>
              {categoryOptions.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.emoji ? `${c.emoji} ` : ""}
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={EDU_LABEL}>{t("edu.form.language", "Language it's taught in")}</span>
            <Input
              value={language}
              maxLength={EDU_LIMITS.languageMax}
              disabled={locked}
              onChange={(e) => setLanguage(e.target.value)}
              placeholder={t("edu.form.languagePlaceholder", "English")}
            />
          </label>
        </div>
      </section>

      <EduPacingField value={pacing} onChange={setPacing} disabled={locked} />

      <section className={EDU_BOX}>
        <p className="text-[13px] font-semibold">{t("edu.form.whoFor", "Who it's for")}</p>
        <div>
          <span className={EDU_LABEL}>{t("edu.form.level", "Level")}</span>
          <div role="radiogroup" aria-label={t("edu.form.level", "Level")} className="flex flex-wrap gap-1.5">
            {EDU_LEVELS.map((l) => (
              <button
                key={l}
                type="button"
                role="radio"
                aria-checked={level === l}
                disabled={locked}
                onClick={() => setLevel(l)}
                className={choiceClass(level === l)}
              >
                {levelLabel(t, l)}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className={EDU_LABEL}>{t("edu.form.audience", "Age group")}</span>
          <div role="radiogroup" aria-label={t("edu.form.audience", "Age group")} className="flex flex-wrap gap-1.5">
            {EDU_AUDIENCES.map((a) => {
              const blocked = !worksWithChildren && EDU_YOUNG.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={audience === a}
                  disabled={locked || blocked}
                  onClick={() => setAudience(a)}
                  className={choiceClass(audience === a, blocked)}
                >
                  {audienceLabel(t, a)}
                </button>
              );
            })}
          </div>
          {!worksWithChildren ? (
            <span className={EDU_HINT}>
              {t(
                "edu.form.youngNeedsCheck",
                "Courses for teenagers, children or all ages need a teacher verified to work with children. You can add this in Settings → Verification.",
              )}
            </span>
          ) : audience === "CHILDREN" ? (
            <span className={EDU_HINT}>
              {t(
                "edu.form.childrenNote",
                "Children's courses can be published, but students can't enrol until parent accounts arrive (coming soon).",
              )}
            </span>
          ) : null}
        </div>
        <label className="block max-w-[260px]">
          <span className={EDU_LABEL}>{t("edu.form.maxStudents", "Class size")}</span>
          <Input
            type="number"
            inputMode="numeric"
            min={1}
            max={EDU_LIMITS.maxStudentsMax}
            value={maxStudents}
            invalid={!maxOk}
            disabled={locked}
            onChange={(e) => setMaxStudents(e.target.value)}
            placeholder={t("edu.form.maxStudentsPlaceholder", "No limit")}
          />
          <span className={EDU_HINT}>
            {t("edu.form.maxStudentsHint", "Leave empty for no limit (up to {n}).", { n: EDU_LIMITS.maxStudentsMax })}
          </span>
        </label>
      </section>

      <section className={EDU_BOX}>
        <p className="text-[13px] font-semibold">{t("edu.pay.formTitle", "Price and donations")}</p>
        <label className="block max-w-[260px]">
          <span className={EDU_LABEL}>
            {t("edu.pay.formPrice", "Price per place ({currency})", { currency: currency.toUpperCase() })}
          </span>
          <Input
            inputMode="decimal"
            value={price}
            invalid={priceUnreadable || priceOutOfRange}
            disabled={locked}
            onChange={(e) => setPrice(e.target.value)}
            placeholder={t("edu.pay.formPricePlaceholder", "0.00 (free)")}
          />
          <span className={EDU_HINT}>
            {priceUnreadable
              ? t("edu.pay.formPriceBad", "Enter a price like 15 or 15.00.")
              : pay
                ? t("edu.pay.formPriceRange", "Leave empty or 0 for a free course. A paid place costs between {min} and {max}.", {
                    min: formatPrice(pay.minCents, currency, locale),
                    max: formatPrice(pay.maxCents, currency, locale),
                  })
                : t("edu.pay.formPriceHint", "Leave empty or 0 for a free course.")}
          </span>
        </label>
        {!!priceCents && priceCents > 0 && pay && !pay.enabled && (
          <p className="rounded-[10px] bg-[color:var(--color-warning-soft)] px-3 py-2 text-[12px] text-[color:var(--color-warning-ink)]">
            {t(
              "edu.pay.formPaymentsOff",
              "Payments aren't switched on yet, so students can't buy places until they are.",
            )}
          </p>
        )}
        <label className="flex min-h-11 cursor-pointer items-start gap-2.5 text-[13.5px]">
          <input
            type="checkbox"
            checked={acceptsDonations}
            disabled={locked}
            onChange={(e) => setAcceptsDonations(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-[color:var(--color-brand)]"
          />
          <span>
            <span className="block font-medium">{t("edu.pay.formDonations", "Accept donations")}</span>
            <span className="block text-[12px] text-[color:var(--color-text-muted)]">
              {t("edu.pay.formDonationsHint", "Shows “Support this teacher” on the course page. Donations come to you.")}
            </span>
          </span>
        </label>
      </section>

      <EduBookingFields state={booking} locked={locked} />

      <section className={EDU_BOX}>
        <p className="text-[13px] font-semibold">{t("edu.form.extras", "Cover and time zone")}</p>
        <div>
          <span className={EDU_LABEL}>{t("edu.form.cover", "Cover photo")}</span>
          {coverUrl && (
            <div className="mb-2 aspect-[16/9] w-full max-w-[360px] overflow-hidden rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)]">
              <Img src={coverUrl} alt="" className="h-full w-full object-cover" />
            </div>
          )}
          <PhotoAttach value={coverUrl} onChange={setCoverUrl} disabled={saving || locked} />
          <span className={EDU_HINT}>{t("edu.form.coverHint", "Optional. A wide picture works best.")}</span>
        </div>
        <div className="max-w-[360px]">
          <label htmlFor="edu-course-zone" className={EDU_LABEL}>
            {t("edu.form.timezone", "Your time zone for this course")}
          </label>
          <ZoneSelect id="edu-course-zone" value={timezone} onChange={setTimezone} disabled={locked} />
          <span className={EDU_HINT}>
            {t("edu.form.timezoneHint", "Students see class times in their own zone, with yours alongside.")}
          </span>
        </div>
      </section>
    </div>
  );

  const footer = (
    <div className="border-t border-[color:var(--color-border-soft)] px-4 py-3 sm:px-5">
      {error && (
        <p className="mb-2 text-[12.5px] text-[color:var(--color-danger)]" role="alert">
          {error}
        </p>
      )}
      <div className="flex items-center justify-end gap-2">
        {!edit && (
          <Link href="/education/teach">
            <Button variant="secondary" size="sm">
              {t("edu.cancel", "Cancel")}
            </Button>
          </Link>
        )}
        <Button size="sm" loading={saving} onClick={() => void submit()} disabled={!ready || locked}>
          {edit ? t("edu.save", "Save changes") : t("edu.form.create", "Save as draft")}
        </Button>
      </div>
    </div>
  );

  if (edit) {
    return (
      <>
        {body}
        {footer}
      </>
    );
  }

  return (
    <>
      <EduBack href="/education/teach">{t("edu.teach.back", "← My teaching")}</EduBack>
      <div className="overflow-hidden rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card">
        <div className="border-b border-[color:var(--color-border-soft)] px-5 py-4">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{t("edu.form.newTitle", "New course")}</h1>
          <p className="mt-1 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">
            {t(
              "edu.form.newBlurb",
              "It's saved as a draft. Add its classes next, then send it for review; it goes on the catalogue once the Education team approves it.",
            )}
          </p>
        </div>
        {body}
        {footer}
      </div>
    </>
  );
}
