/**
 * Your teacher profile: GET / PUT /api/user/education/teacher-profile.
 * Headline, about you, subjects, languages, qualifications, years of
 * teaching, time zone (searchable IANA list) and website. PUT replaces every field, so the whole form is sent.
 * New courses use this time zone unless you pick another one.
 */
import { useState } from "react";
import { router, usePreventRemove, type Href } from "expo-router";
import { COURSE_LIMITS, TimeZoneField, deviceTimeZone, eduRoutes, useMyTeacherProfile, useSaveTeacherProfile } from "@/features/education";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, LoadingView, Page, TextField, toast } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/education/teach" as Href));

export default function TeacherProfileScreen() {
  const t = useT();
  const q = useMyTeacherProfile();
  const title = t("mobile.edu.teacherProfile", "Teacher profile");

  if (!q.data) {
    return (
      <Page area="library" title={title} back close onBack={leave}>
        {q.isError ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : <LoadingView />}
      </Page>
    );
  }
  if (!q.data.verified) {
    return (
      <Page area="library" title={title} back close onBack={leave}>
        <EmptyState
          emoji="🎓"
          title={t("mobile.edu.notTeacherTitle", "Only verified teachers can run courses")}
          message={t("mobile.edu.notTeacherMessage", "Apply as a teacher under Settings → Verification. Once the team approves you, you can create courses here.")}
          actionLabel={t("mobile.edu.getVerified", "Get verified")}
          onAction={eduRoutes.verify}
        />
      </Page>
    );
  }
  return <ProfileForm initial={q.data.profile} />;
}

function ProfileForm({ initial }: { initial: Ed.MyTeacherProfile["profile"] }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const save = useSaveTeacherProfile();
  const [headline, setHeadline] = useState(initial.headline);
  const [bio, setBio] = useState(initial.bio ?? "");
  const [subjects, setSubjects] = useState(initial.subjects ?? "");
  const [languages, setLanguages] = useState(initial.languages ?? "");
  const [timezone, setTimezone] = useState<string | null>(initial.timezone ?? null);
  const [website, setWebsite] = useState(initial.website ?? "");
  const [qualifications, setQualifications] = useState(initial.qualifications ?? "");
  const [yearsText, setYearsText] = useState(initial.experienceYears !== null && initial.experienceYears !== undefined ? String(initial.experienceYears) : "");
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const dirty =
    headline !== initial.headline ||
    bio !== (initial.bio ?? "") ||
    subjects !== (initial.subjects ?? "") ||
    languages !== (initial.languages ?? "") ||
    timezone !== (initial.timezone ?? null) ||
    website !== (initial.website ?? "") ||
    qualifications !== (initial.qualifications ?? "") ||
    yearsText !== (initial.experienceYears !== null && initial.experienceYears !== undefined ? String(initial.experienceYears) : "");

  const site = website.trim();
  const years = yearsText.trim() ? Number(yearsText.trim()) : null;
  const badYears = years !== null && (!Number.isInteger(years) || years < 0 || years > COURSE_LIMITS.experienceMax);
  const blocker =
    site && !/^https?:\/\//i.test(site)
      ? t("mobile.edu.websiteHttp", "The website must start with http:// or https://.")
      : badYears
        ? t("mobile.edu.experienceRange", "Years of teaching go from 0 to {max}.", { max: t.number(COURSE_LIMITS.experienceMax) })
        : null;

  const disablePrevention = usePreventRemove(dirty && !done, ({ repeat }) => {
    void confirmAction({
      title: t("mobile.edu.discardEditTitle", "Discard your changes?"),
      message: t("mobile.edu.discardMessage", "What you've written will be lost."),
      confirmText: t("mobile.edu.discard", "Discard"),
      destructive: true,
    }).then((ok) => {
      if (ok) repeat();
    });
  });

  const submit = () => {
    if (blocker || save.isPending) return;
    setServerError(null);
    save.mutate(
      {
        headline: headline.trim(),
        bio: bio.trim() || null,
        subjects: subjects.trim() || null,
        languages: languages.trim() || null,
        timezone,
        website: site || null,
        qualifications: qualifications.trim() || null,
        experienceYears: years,
      },
      {
        onSuccess: () => {
          setDone(true);
          disablePrevention();
          toast(t("mobile.edu.profileSaved", "Teacher profile saved."), "success");
          leave();
        },
        onError: (err) => setServerError(errorMessage(err)),
      },
    );
  };

  return (
    <Page area="library" title={t("mobile.edu.teacherProfile", "Teacher profile")} back close onBack={leave}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19, marginTop: -spacing.xs }}>
        {t("mobile.edu.profileIntro", "Shown on your teacher page and next to your courses.")}
      </AppText>
      <TextField
        label={t("mobile.edu.headline", "Headline")}
        value={headline}
        onChangeText={(v) => setHeadline(v.slice(0, COURSE_LIMITS.headlineMax))}
        maxLength={COURSE_LIMITS.headlineMax}
        placeholder={t("mobile.edu.headlinePlaceholder", "e.g. Maths teacher with 10 years in secondary schools")}
      />
      <TextField
        label={t("mobile.edu.bio", "About you (optional)")}
        value={bio}
        onChangeText={(v) => setBio(v.slice(0, COURSE_LIMITS.bioMax))}
        multiline
        hint={`${t.number(bio.length)} / ${t.number(COURSE_LIMITS.bioMax)}`}
        style={{ minHeight: 120 }}
      />
      <TextField
        label={t("mobile.edu.subjects", "Subjects (optional)")}
        value={subjects}
        onChangeText={(v) => setSubjects(v.slice(0, COURSE_LIMITS.subjectsMax))}
        maxLength={COURSE_LIMITS.subjectsMax}
        placeholder={t("mobile.edu.subjectsPlaceholder", "e.g. Maths, physics, exam prep")}
      />
      <TextField
        label={t("mobile.edu.languages", "Languages you teach in (optional)")}
        value={languages}
        onChangeText={(v) => setLanguages(v.slice(0, COURSE_LIMITS.languagesMax))}
        maxLength={COURSE_LIMITS.languagesMax}
        placeholder={t("mobile.edu.languagesPlaceholder", "e.g. English, Portuguese")}
      />
      <TextField
        label={t("mobile.edu.qualificationsLabel", "Qualifications (optional)")}
        value={qualifications}
        onChangeText={(v) => setQualifications(v.slice(0, COURSE_LIMITS.qualificationsMax))}
        multiline
        placeholder={t("mobile.edu.qualificationsPlaceholder", "e.g. BSc Mathematics")}
        hint={t("mobile.edu.qualificationsHint", "Degrees, certificates or teaching licences, one per line. Shown on your teacher page.")}
        style={{ minHeight: 90 }}
      />
      <TextField
        label={t("mobile.edu.experienceLabel", "Years of teaching (optional)")}
        value={yearsText}
        onChangeText={(v) => setYearsText(v.replace(/[^0-9]/g, "").slice(0, 2))}
        keyboardType="number-pad"
        maxLength={2}
        placeholder="0"
      />
      <TimeZoneField
        label={t("mobile.edu.timezone", "Time zone")}
        value={timezone}
        onChange={setTimezone}
        clearable
        hint={
          timezone
            ? t("mobile.edu.timezoneHint", "New courses use this time zone. Students see class times in their own.")
            : t("mobile.edu.timezoneUnset", "Not set: new courses use UTC. Your device is on {tz}.", { tz: deviceTimeZone })
        }
      />
      <TextField
        label={t("mobile.edu.websiteLabel", "Website (optional)")}
        value={website}
        onChangeText={(v) => setWebsite(v.slice(0, COURSE_LIMITS.websiteMax))}
        maxLength={COURSE_LIMITS.websiteMax}
        autoCapitalize="none"
        keyboardType="url"
        placeholder="https://"
        error={blocker ?? undefined}
      />
      <Button title={t("mobile.edu.saveProfile", "Save profile")} loading={save.isPending} loadingTitle={t("mobile.edu.saving", "Saving…")} disabled={!!blocker || !dirty} onPress={submit} />
      {serverError ? (
        <AppText align="center" style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.sm, color: colors.danger }} accessibilityLiveRegion="polite">
          {serverError}
        </AppText>
      ) : null}
    </Page>
  );
}
