"use client";

/**
 * The teacher area: /education/teach (my courses) and
 * /education/teach/profile (the public teacher profile), plus the
 * call to action every teacher page shows a member who isn't a
 * verified teacher.
 */

import { useState } from "react";
import Link from "next/link";
import { serverText } from "@/lib/i18n-core";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { PageHeading } from "./page-heading";
import { useToast } from "./confession-parts";
import { useT } from "./locale-context";
import { EduTeachBookingsLink } from "./edu-booking";
import {
  ChildrenBadge,
  CourseGrid,
  EDU_BOX,
  EDU_HINT,
  EDU_LABEL,
  EDU_SECONDARY_LINK,
  EduBack,
  EduEmpty,
  TeachVerifyCard,
  ZoneSelect,
  browserZone,
  type EduCourseCard,
} from "./edu-parts";

/* ── not a verified teacher ─────────────────────────────────── */

export function EduTeachGate() {
  const t = useT();
  return (
    <>
      <EduBack href="/education">{t("edu.backHome", "← Education")}</EduBack>
      <PageHeading title={t("edu.teach.title", "My teaching")} />
      <TeachVerifyCard />
    </>
  );
}

/* ── my courses ─────────────────────────────────────────────── */

export function EduTeachClient({
  courses,
  worksWithChildren,
  teacherId,
}: {
  courses: EduCourseCard[];
  worksWithChildren: boolean;
  teacherId: string;
}) {
  const t = useT();
  const sentBack = courses.filter((c) => c.status === "REJECTED").length;

  return (
    <>
      <EduBack href="/education">{t("edu.backHome", "← Education")}</EduBack>
      <PageHeading
        title={t("edu.teach.title", "My teaching")}
        intro={t(
          "edu.teach.intro",
          "Write a course, add its classes and send it for review. The Education team checks every new course before it goes on the catalogue.",
        )}
        note={worksWithChildren ? <ChildrenBadge /> : undefined}
        actions={
          <div className="flex flex-wrap gap-2">
            <EduTeachBookingsLink />
            <Link href="/education/teach/profile" className={EDU_SECONDARY_LINK}>
              {t("edu.teach.editProfile", "Teacher profile")}
            </Link>
            <Link href={`/education/teachers/${teacherId}`} className={EDU_SECONDARY_LINK}>
              {t("edu.teach.viewPublic", "View my public page")}
            </Link>
            <Link href="/profile" className={EDU_SECONDARY_LINK}>
              {t("edu.teach.viewProfile", "View my profile")}
            </Link>
            <Link
              href="/education/teach/new"
              className="inline-flex h-10 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
            >
              {t("edu.teach.newCourse", "New course")}
            </Link>
          </div>
        }
      />

      {sentBack > 0 && (
        <div
          role="status"
          className="mb-4 rounded-[14px] bg-[color:var(--color-danger-soft)] px-4 py-3 text-[13px] text-[color:var(--color-danger-ink)]"
        >
          {sentBack === 1
            ? t("edu.teach.oneSentBack", "1 course was sent back. Open it to read the note from the Education team.")
            : t("edu.teach.nSentBack", "{n} courses were sent back. Open them to read the notes from the Education team.", {
                n: sentBack,
              })}
        </div>
      )}

      {courses.length === 0 ? (
        <EduEmpty
          title={t("edu.teach.empty", "You haven't written a course yet")}
          blurb={t("edu.teach.emptyBlurb", "Start with a draft. Nobody sees it until you send it for review and it's published.")}
        >
          <Link
            href="/education/teach/new"
            className="inline-flex h-10 items-center rounded-full bg-[color:var(--color-brand)] px-5 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
          >
            {t("edu.teach.newCourse", "New course")}
          </Link>
        </EduEmpty>
      ) : (
        <CourseGrid courses={courses} showStatus hrefFor={(c) => `/education/teach/${c.id}`} />
      )}
    </>
  );
}

/* ── the teacher profile ────────────────────────────────────── */

interface MyTeacherProfile {
  verified: boolean;
  worksWithChildren: boolean;
  profile: {
    headline: string;
    bio: string | null;
    subjects: string | null;
    languages: string | null;
    timezone: string | null;
    website: string | null;
    qualifications: string | null;
    experienceYears: number | null;
  };
}

export function EduTeacherProfileForm({ initial, teacherId }: { initial: MyTeacherProfile; teacherId: string }) {
  const t = useT();
  const [toast, notify] = useToast();
  const p = initial.profile;
  const [headline, setHeadline] = useState(p.headline);
  const [bio, setBio] = useState(p.bio ?? "");
  const [subjects, setSubjects] = useState(p.subjects ?? "");
  const [languages, setLanguages] = useState(p.languages ?? "");
  const [timezone, setTimezone] = useState(p.timezone ?? "");
  const [website, setWebsite] = useState(p.website ?? "");
  const [qualifications, setQualifications] = useState(p.qualifications ?? "");
  const [years, setYears] = useState(p.experienceYears === null ? "" : String(p.experienceYears));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const websiteOk = !website.trim() || /^https?:\/\/\S+$/i.test(website.trim());
  const yearsOk = !years.trim() || (/^\d{1,2}$/.test(years.trim()) && Number(years) <= 70);

  const save = async () => {
    if (saving || !websiteOk || !yearsOk) return;
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/user/education/teacher-profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          headline: headline.trim(),
          bio: bio.trim() || null,
          subjects: subjects.trim() || null,
          languages: languages.trim() || null,
          timezone: timezone || null,
          website: website.trim() || null,
          qualifications: qualifications.trim() || null,
          experienceYears: years.trim() ? Number(years) : null,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as Partial<MyTeacherProfile> & { error?: string };
      if (!res.ok || !d.profile) {
        setError(serverText(t, d?.error) || t("edu.saveFailed", "Couldn't save it. Try again."));
        return;
      }
      setWebsite(d.profile.website ?? "");
      notify(t("edu.profile.saved", "Your teacher profile is saved."));
    } catch {
      setError(t("edu.network", "Network error. Try again."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <EduBack href="/education/teach">{t("edu.teach.back", "← My teaching")}</EduBack>

      <div className="overflow-hidden rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] shadow-card">
        <div className="border-b border-[color:var(--color-border-soft)] px-5 py-4">
          <h1 className="text-[20px] font-semibold tracking-[-0.02em]">{t("edu.profile.title", "My teacher profile")}</h1>
          <p className="mt-1 max-w-[62ch] text-[13px] text-[color:var(--color-text-muted)]">
            {t("edu.profile.blurb", "Shown on your page in the teachers directory and beside every course you teach.")}
          </p>
          {initial.worksWithChildren && (
            <div className="mt-2">
              <ChildrenBadge />
            </div>
          )}
        </div>

        <div className="space-y-3 p-4 sm:p-5">
          <section className={EDU_BOX}>
            <label className="block">
              <span className={EDU_LABEL}>{t("edu.profile.headline", "Headline")}</span>
              <Input
                value={headline}
                maxLength={160}
                onChange={(e) => setHeadline(e.target.value)}
                placeholder={t("edu.profile.headlinePlaceholder", "Maths teacher, 12 years in secondary schools")}
              />
            </label>
            <label className="block">
              <span className={EDU_LABEL}>{t("edu.profile.bio", "About you")}</span>
              <Textarea
                value={bio}
                rows={6}
                maxLength={3000}
                onChange={(e) => setBio(e.target.value)}
                placeholder={t("edu.profile.bioPlaceholder", "How you teach, what you've taught, and who you like teaching.")}
              />
              <span className="mt-1 block text-right text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                {bio.length}/3000
              </span>
            </label>
            <label className="block">
              <span className={EDU_LABEL}>{t("edu.profile.qualifications", "Qualifications")}</span>
              <Textarea
                value={qualifications}
                rows={4}
                maxLength={2000}
                onChange={(e) => setQualifications(e.target.value)}
                placeholder={t(
                  "edu.profile.qualificationsPlaceholder",
                  "One per line, e.g.\nBSc Mathematics, University of Lisbon\nQualified teacher status (QTS)",
                )}
              />
              <span className={EDU_HINT}>
                {t("edu.profile.qualificationsHint", "One per line. Learners see these on your page.")}
              </span>
            </label>
            <label className="block sm:max-w-[240px]">
              <span className={EDU_LABEL}>{t("edu.profile.experience", "Years of teaching")}</span>
              <Input
                type="number"
                inputMode="numeric"
                min={0}
                max={70}
                step={1}
                value={years}
                invalid={!yearsOk}
                onChange={(e) => setYears(e.target.value)}
                placeholder="0"
              />
              {!yearsOk && (
                <span className={EDU_HINT}>{t("edu.profile.experienceHint", "A whole number from 0 to 70.")}</span>
              )}
            </label>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block">
                <span className={EDU_LABEL}>{t("edu.profile.subjects", "Subjects")}</span>
                <Input
                  value={subjects}
                  maxLength={300}
                  onChange={(e) => setSubjects(e.target.value)}
                  placeholder={t("edu.profile.subjectsPlaceholder", "Algebra, statistics, exam prep")}
                />
              </label>
              <label className="block">
                <span className={EDU_LABEL}>{t("edu.profile.languages", "Languages you teach in")}</span>
                <Input
                  value={languages}
                  maxLength={200}
                  onChange={(e) => setLanguages(e.target.value)}
                  placeholder={t("edu.profile.languagesPlaceholder", "English, Portuguese")}
                />
              </label>
              <div className="block">
                <label htmlFor="edu-profile-zone" className={EDU_LABEL}>
                  {t("edu.profile.timezone", "Time zone")}
                </label>
                <ZoneSelect
                  id="edu-profile-zone"
                  value={timezone}
                  onChange={setTimezone}
                  allowEmpty
                  emptyLabel={t("edu.profile.timezoneNone", "Not set")}
                />
                <span className={EDU_HINT}>
                  {t("edu.profile.timezoneHint", "New courses start in this zone.")}{" "}
                  <button
                    type="button"
                    onClick={() => setTimezone(browserZone())}
                    className="font-medium text-[color:var(--color-brand)] hover:underline"
                  >
                    {t("edu.profile.useMine", "Use this device's zone")}
                  </button>
                </span>
              </div>
              <label className="block">
                <span className={EDU_LABEL}>{t("edu.profile.website", "Website")}</span>
                <Input
                  type="url"
                  value={website}
                  maxLength={300}
                  invalid={!websiteOk}
                  onChange={(e) => setWebsite(e.target.value)}
                  placeholder="https://"
                />
                {!websiteOk && (
                  <span className={EDU_HINT}>{t("edu.profile.websiteHint", "Start it with http:// or https://")}</span>
                )}
              </label>
            </div>
          </section>
        </div>

        <div className="border-t border-[color:var(--color-border-soft)] px-4 py-3 sm:px-5">
          {error && (
            <p className="mb-2 text-[12.5px] text-[color:var(--color-danger)]" role="alert">
              {error}
            </p>
          )}
          <div className="flex items-center justify-end gap-2">
            <Link href={`/education/teachers/${teacherId}`}>
              <Button variant="secondary" size="sm">
                {t("edu.teach.viewPublic", "View my public page")}
              </Button>
            </Link>
            <Button size="sm" loading={saving} disabled={!websiteOk || !yearsOk} onClick={() => void save()}>
              {t("edu.save", "Save changes")}
            </Button>
          </div>
        </div>
      </div>

      {toast}
    </>
  );
}
