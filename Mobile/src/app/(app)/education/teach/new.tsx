/**
 * Start a course (POST /api/user/education/courses → a DRAFT), or with
 * `?id=` change your own (PATCH /courses/[id], only what changed).
 *
 *  - Title (5–160), summary (10–300), description (50–10000), teaching language.
 *  - Category, level, who it's for. Teenagers, children and all ages need a
 *    teacher verified to work with children; the server says so if you're not.
 *  - Optional cover photo (member upload), class size (empty = no limit) and
 *    time zone (defaults to your teacher profile's, then UTC).
 *  - Price per place in whole currency units (empty or 0 = free; sent as
 *    `priceCents`, within the platform's donation limits, which the server
 *    re-checks) and whether students may send the teacher a donation.
 *    Students buy paid places on the website, not in the app (question 1.7).
 */
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams, usePreventRemove, type Href } from "expo-router";
import { ImageField } from "@/features/admin";
import { CavalryNotice } from "@/features/cavalry";
import {
  AUDIENCES,
  BookingFields,
  COURSE_LIMITS,
  LEVELS,
  PacingField,
  TimeZoneField,
  eduRoutes,
  useCourse,
  useCourseCategories,
  useCreateCourse,
  useMyTeacherProfile,
  useTeaching,
  useBookingFields,
  usePacingField,
  useUpdateCourse,
} from "@/features/education";
import { money, parseAmountToCents, useDonationsConfig } from "@/features/money";
import { SwitchCard } from "@/features/money/components/CauseKit";
import { errorMessage, isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, GroupHeading, LoadingView, Page, SelectField, TextField, toast } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/education/teach" as Href));

export default function NewCourseScreen() {
  const { id = "" } = useLocalSearchParams<{ id?: string }>();
  const t = useT();
  const teaching = useTeaching();
  if (id) return <EditCourse id={id} />;
  if (teaching.data && !teaching.data.isTeacher) {
    return (
      <Page area="library" title={t("mobile.edu.newCourse", "New course")} back close onBack={leave}>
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
  return <CourseForm />;
}

function EditCourse({ id }: { id: string }) {
  const t = useT();
  const item = useCourse(id);

  if (item.data?.me.canEdit) return <CourseForm key={item.data.id} editing={item.data} />;

  const missing = item.data || (isApiError(item.error) && item.error.status === 404);
  return (
    <Page area="library" title={t("mobile.edu.editCourse", "Edit course")} back close onBack={leave}>
      {missing ? (
        <EmptyState
          emoji="🔒"
          title={t("mobile.edu.cantEditTitle", "This course can't be changed")}
          message={t("mobile.edu.cantEditMessage", "Only its teacher can edit it, and not after the Education team has taken it down.")}
          actionLabel={t("mobile.edu.back", "Go back")}
          onAction={leave}
        />
      ) : item.isPending ? (
        <LoadingView />
      ) : (
        <ErrorView error={item.error} onRetry={() => void item.refetch()} />
      )}
    </Page>
  );
}

function CourseForm({ editing }: { editing?: Ed.CourseDetail }) {
  const { colors, spacing, gold } = useTheme();
  const t = useT();
  const categories = useCourseCategories();
  const teaching = useTeaching();
  const profile = useMyTeacherProfile();
  const worksWithChildren = teaching.data?.worksWithChildren ?? true;

  const [title, setTitle] = useState(editing?.title ?? "");
  const [summary, setSummary] = useState(editing?.summary ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [outcomes, setOutcomes] = useState(editing?.outcomes ?? "");
  const [language, setLanguage] = useState(editing?.language ?? "");
  const [categoryId, setCategoryId] = useState(editing?.category?.id ?? "");
  const [level, setLevel] = useState<Ed.CourseLevel>(editing?.level ?? "ALL_LEVELS");
  const [audience, setAudience] = useState<Ed.CourseAudience>(editing?.audience ?? "ADULTS");
  const [coverUrl, setCoverUrl] = useState<string | null>(editing?.coverUrl ?? null);
  const [maxText, setMaxText] = useState(editing?.maxStudents ? String(editing.maxStudents) : "");
  const [timezone, setTimezone] = useState<string | null>(editing?.timezone ?? null);
  const [priceText, setPriceText] = useState(
    editing && editing.priceCents > 0 ? (editing.priceCents % 100 === 0 ? String(editing.priceCents / 100) : (editing.priceCents / 100).toFixed(2)) : "",
  );
  const [acceptsDonations, setAcceptsDonations] = useState(editing?.acceptsDonations ?? true);
  const booking = useBookingFields(editing);
  const pacing = usePacingField(editing);
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const create = useCreateCourse();
  const update = useUpdateCourse(editing?.id ?? "");
  const busy = create.isPending || update.isPending;

  const tTitle = title.trim();
  const tSummary = summary.trim();
  const tDesc = description.trim();
  const tLang = language.trim();
  const maxStudents = maxText.trim() ? Number(maxText.trim()) : null;
  const maxBad = maxStudents !== null && (!Number.isInteger(maxStudents) || maxStudents < 0 || maxStudents > COURSE_LIMITS.maxStudentsMax);
  const cleanMax = maxStudents ? maxStudents : null;
  const young = AUDIENCES.find((a) => a.value === audience)?.young ?? false;

  // Price: whole units in the platform currency ("25"); empty or 0 = free. The limits are the donation limits.
  const payCfg = useDonationsConfig();
  const pay = payCfg.config;
  const currency = (editing?.currency || pay.currency || "usd").toLowerCase();
  const priceCents = priceText.trim() ? parseAmountToCents(priceText) : 0;
  const priceError =
    priceCents === null
      ? t("mobile.edu.pay.priceFormat", "Enter the price as a number, like 25.")
      : priceCents > 0 && payCfg.data && (priceCents < pay.minCents || priceCents > pay.maxCents)
        ? t("mobile.edu.pay.priceRange", "A price must be between {min} and {max}, or empty for a free course.", {
            min: money(pay.minCents, currency),
            max: money(pay.maxCents, currency),
          })
        : null;
  const cleanPrice = priceCents ?? 0;

  const dirty = editing
    ? booking.dirty ||
      pacing.dirty ||
      title !== editing.title ||
      summary !== editing.summary ||
      description !== editing.description ||
      outcomes.trim() !== (editing.outcomes ?? "") ||
      language !== editing.language ||
      categoryId !== (editing.category?.id ?? "") ||
      level !== editing.level ||
      audience !== editing.audience ||
      coverUrl !== editing.coverUrl ||
      cleanMax !== (editing.maxStudents || null) ||
      timezone !== editing.timezone ||
      priceCents !== editing.priceCents ||
      acceptsDonations !== editing.acceptsDonations
    : !!(title || summary || description || outcomes || language || categoryId || coverUrl || maxText || priceText || !acceptsDonations);

  const blocker =
    tTitle.length < COURSE_LIMITS.titleMin
      ? t("mobile.edu.needTitle", "Give it a title (at least {min} characters).", { min: t.number(COURSE_LIMITS.titleMin) })
      : tSummary.length < COURSE_LIMITS.summaryMin
        ? t("mobile.edu.needSummary", "Write a short summary (at least {min} characters).", { min: t.number(COURSE_LIMITS.summaryMin) })
        : tDesc.length < COURSE_LIMITS.descriptionMin
          ? t("mobile.edu.needDescription", "Describe the course in at least {min} characters.", { min: t.number(COURSE_LIMITS.descriptionMin) })
          : tLang.length < COURSE_LIMITS.languageMin
            ? t("mobile.edu.needLanguage", "Say which language you teach it in.")
            : maxBad
              ? t("mobile.edu.needMax", "The class size must be a whole number up to {max}, or empty for no limit.", { max: t.number(COURSE_LIMITS.maxStudentsMax) })
              : priceError
                ? priceError
                : editing && !dirty
                ? t("mobile.edu.noChanges", "Nothing has changed yet.")
                : null;

  // Swipe-back, the Android back button and the header back all ask first.
  const disablePrevention = usePreventRemove(dirty && !done, ({ repeat }) => {
    void confirmAction({
      title: editing ? t("mobile.edu.discardEditTitle", "Discard your changes?") : t("mobile.edu.discardTitle", "Discard this course?"),
      message: t("mobile.edu.discardMessage", "What you've written will be lost."),
      confirmText: t("mobile.edu.discard", "Discard"),
      destructive: true,
    }).then((ok) => {
      if (ok) repeat();
    });
  });

  const submit = () => {
    if (blocker || busy) return;
    setServerError(null);
    const tt = getT();
    const onError = (err: unknown) => setServerError(errorMessage(err));
    if (editing) {
      const patch: Partial<Ed.CourseInput> = {
        ...(tTitle !== editing.title.trim() ? { title: tTitle } : {}),
        ...(tSummary !== editing.summary.trim() ? { summary: tSummary } : {}),
        ...(tDesc !== editing.description.trim() ? { description: tDesc } : {}),
        ...(outcomes.trim() !== (editing.outcomes ?? "") ? { outcomes: outcomes.trim() || null } : {}),
        ...(tLang !== editing.language.trim() ? { language: tLang } : {}),
        ...(categoryId !== (editing.category?.id ?? "") ? { categoryId: categoryId || null } : {}),
        ...(level !== editing.level ? { level } : {}),
        ...(audience !== editing.audience ? { audience } : {}),
        ...(coverUrl !== editing.coverUrl ? { coverUrl } : {}),
        ...(cleanMax !== (editing.maxStudents || null) ? { maxStudents: cleanMax } : {}),
        ...(timezone && timezone !== editing.timezone ? { timezone } : {}),
        ...(cleanPrice !== editing.priceCents ? { priceCents: cleanPrice } : {}),
        ...(acceptsDonations !== editing.acceptsDonations ? { acceptsDonations } : {}),
        ...booking.patch,
        ...pacing.patch,
      };
      update.mutate(patch, {
        onSuccess: () => {
          setDone(true);
          disablePrevention();
          toast(tt("mobile.edu.courseSaved", "Changes saved."), "success");
          leave();
        },
        onError,
      });
      return;
    }
    create.mutate(
      {
        title: tTitle,
        summary: tSummary,
        description: tDesc,
        ...(outcomes.trim() ? { outcomes: outcomes.trim() } : {}),
        language: tLang,
        level,
        audience,
        ...(categoryId ? { categoryId } : {}),
        ...(coverUrl ? { coverUrl } : {}),
        ...(cleanMax ? { maxStudents: cleanMax } : {}),
        ...(timezone ? { timezone } : {}),
        priceCents: cleanPrice,
        acceptsDonations,
        ...booking.body,
        ...pacing.body,
      },
      {
        onSuccess: ({ item }) => {
          setDone(true);
          disablePrevention();
          toast(tt("mobile.edu.courseCreated", "Draft saved. Add classes, then send it for review."), "success");
          router.replace({ pathname: "/education/teach/[id]", params: { id: item.id } } as Href);
        },
        onError,
      },
    );
  };

  const profileZone = profile.data?.profile.timezone ?? null;

  return (
    <Page area="library" title={editing ? t("mobile.edu.editCourse", "Edit course") : t("mobile.edu.newCourse", "New course")} back close onBack={leave}>
      {editing?.status === "PUBLISHED" ? (
        <CavalryNotice tone="neutral" icon="info-outline" title={t("mobile.edu.editLiveTitle", "This course is live")}>
          {t("mobile.edu.editLive", "Changes show straight away to students and on the catalogue.")}
        </CavalryNotice>
      ) : null}

      <TextField
        label={t("mobile.edu.titleLabel", "Course title")}
        value={title}
        onChangeText={(v) => setTitle(v.slice(0, COURSE_LIMITS.titleMax))}
        maxLength={COURSE_LIMITS.titleMax}
        placeholder={t("mobile.edu.titlePlaceholder", "e.g. Conversational Spanish for beginners")}
        returnKeyType="next"
      />
      <TextField
        label={t("mobile.edu.summaryLabel", "Summary")}
        value={summary}
        onChangeText={(v) => setSummary(v.slice(0, COURSE_LIMITS.summaryMax))}
        multiline
        placeholder={t("mobile.edu.summaryPlaceholder", "One or two lines shown on the course card")}
        hint={`${t.number(summary.length)} / ${t.number(COURSE_LIMITS.summaryMax)}`}
      />
      <TextField
        label={t("mobile.edu.descriptionLabel", "Description")}
        value={description}
        onChangeText={(v) => setDescription(v.slice(0, COURSE_LIMITS.descriptionMax))}
        multiline
        placeholder={t("mobile.edu.descriptionPlaceholder", "What students will learn, who it's for, what they need, and how the classes work.")}
        hint={`${t.number(description.length)} / ${t.number(COURSE_LIMITS.descriptionMax)}`}
        style={{ minHeight: 140 }}
      />
      <TextField
        label={t("mobile.edu.outcomesLabel", "What students will learn (optional)")}
        value={outcomes}
        onChangeText={(v) => setOutcomes(v.slice(0, COURSE_LIMITS.outcomesMax))}
        multiline
        placeholder={t("mobile.edu.outcomesPlaceholder", "e.g. Solve simple equations")}
        hint={t("mobile.edu.outcomesHint", "One learning outcome per line, up to 20. Shown as a list on the course page.")}
        style={{ minHeight: 100 }}
      />
      <TextField
        label={t("mobile.edu.languageLabel", "Teaching language")}
        value={language}
        onChangeText={(v) => setLanguage(v.slice(0, COURSE_LIMITS.languageMax))}
        maxLength={COURSE_LIMITS.languageMax}
        placeholder={t("mobile.edu.languagePlaceholder", "e.g. English")}
      />

      <SelectField<string>
        label={t("mobile.edu.categoryLabel", "Category (optional)")}
        value={categoryId}
        options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
        onChange={setCategoryId}
        onClear={() => setCategoryId("")}
        clearLabel={t("mobile.edu.noCategory", "No category")}
      />

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.edu.levelLabel", "Level")} />
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {LEVELS.map((l) => (
            <Chip key={l.value} label={t.msg(l.label)} active={level === l.value} onPress={() => setLevel(l.value)} />
          ))}
        </View>
      </View>

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.edu.audienceLabel", "Who it's for")} />
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {AUDIENCES.map((a) => (
            <Chip key={a.value} label={t.msg(a.label)} emoji={a.emoji} active={audience === a.value} onPress={() => setAudience(a.value)} />
          ))}
        </View>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t.msg(AUDIENCES.find((a) => a.value === audience)!.hint)}
        </AppText>
        {young && !worksWithChildren ? (
          <CavalryNotice tone="warning" icon="lock-outline" title={t("mobile.edu.youngNeedsCheckTitle", "Needs a children's check")}>
            {t("mobile.edu.youngNeedsCheck", "Courses for teenagers, children or all ages need you to be verified to work with children. Update your teacher verification under Settings → Verification.")}
          </CavalryNotice>
        ) : null}
      </View>

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.edu.coverOptional", "Cover photo · optional")} />
        <ImageField
          label={t("mobile.edu.cover", "Cover photo")}
          value={coverUrl}
          onChange={setCoverUrl}
          color={gold}
          aspect={[16, 9]}
          hint={t("mobile.edu.coverHint", "JPEG, PNG, WebP or GIF up to 8 MB. Wide pictures work best.")}
        />
      </View>

      <TextField
        label={t("mobile.edu.maxLabel", "Class size (optional)")}
        value={maxText}
        onChangeText={(v) => setMaxText(v.replace(/[^0-9]/g, "").slice(0, 4))}
        keyboardType="number-pad"
        placeholder={t("mobile.edu.maxPlaceholder", "No limit")}
        hint={t("mobile.edu.maxHint", "The most students who can enrol. Leave it empty for no limit.")}
        error={maxBad ? t("mobile.edu.needMax", "The class size must be a whole number up to {max}, or empty for no limit.", { max: t.number(COURSE_LIMITS.maxStudentsMax) }) : undefined}
      />

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.edu.pay.priceHeading", "Price and donations")} />
        <TextField
          label={t("mobile.edu.pay.priceLabel", "Price per place (optional)")}
          value={priceText}
          onChangeText={(v) => setPriceText(v.replace(/[^0-9.]/g, "").slice(0, 9))}
          keyboardType="number-pad"
          placeholder={t("mobile.edu.pay.free", "Free")}
          leading={<AppText style={{ fontWeight: "700", fontSize: 16 }}>{currency === "usd" ? "$" : currency.toUpperCase()}</AppText>}
          hint={
            payCfg.data
              ? t("mobile.edu.pay.priceHintRange", "In whole {currency}, between {min} and {max}. Leave it empty or 0 for a free course.", {
                  currency: currency.toUpperCase(),
                  min: money(pay.minCents, currency),
                  max: money(pay.maxCents, currency),
                })
              : t("mobile.edu.pay.priceHint", "In whole {currency}. Leave it empty or 0 for a free course.", { currency: currency.toUpperCase() })
          }
          error={priceError ?? undefined}
        />
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {cleanPrice > 0
            ? t("mobile.edu.pay.buyOnWebsiteTeacherHint", "Students buy places on the World We Care website, not in the app. Once they've paid, they're enrolled and you're told.")
            : t("mobile.edu.pay.freeTeacherHint", "Free courses: students enrol straight from the app. Paid places are bought on the World We Care website.")}
          {payCfg.data && !pay.enabled ? " " + t("mobile.edu.pay.paymentsOffTeacher", "Payments aren't switched on yet, so paid places and donations can't be paid for until they are.") : ""}
        </AppText>
        <SwitchCard
          label={t("mobile.edu.pay.acceptDonations", "Accept donations")}
          hint={
            acceptsDonations
              ? t("mobile.edu.pay.acceptDonationsOn", "Students can send you a thank-you donation from the course page.")
              : t("mobile.edu.pay.acceptDonationsOff", "The course page won't ask for donations.")
          }
          value={acceptsDonations}
          onValueChange={setAcceptsDonations}
        />
      </View>

      <PacingField state={pacing} />

      <BookingFields state={booking} />

      <TimeZoneField
        label={t("mobile.edu.courseTimezone", "Course time zone")}
        value={timezone}
        onChange={setTimezone}
        clearable={!editing}
        hint={
          timezone
            ? t("mobile.edu.courseTimezoneHint", "You'll pick class times on this clock. Students see them in their own time.")
            : profileZone
              ? t("mobile.edu.courseTimezoneProfile", "Not set: uses your teacher profile's ({tz}).", { tz: profileZone })
              : t("mobile.edu.courseTimezoneUtc", "Not set: uses UTC. Set one in your teacher profile, or pick one here.")
        }
      />

      <Button
        title={editing ? t("mobile.edu.save", "Save changes") : t("mobile.edu.createDraft", "Save draft")}
        loading={busy}
        loadingTitle={t("mobile.edu.saving", "Saving…")}
        disabled={!!blocker}
        onPress={submit}
      />
      <AppText
        align="center"
        style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.sm, color: serverError ? colors.danger : colors.textMuted }}
        accessibilityLiveRegion="polite"
      >
        {serverError ??
          (blocker && dirty ? blocker : null) ??
          (editing ? t("mobile.edu.editHint", "Only what you change is saved.") : t("mobile.edu.createHint", "It stays a private draft until you send it for review."))}
      </AppText>
    </Page>
  );
}
