import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, type GalleryImage } from "@/features/admin";
import { PhotoPick, ResultState } from "@/features/money/components/CauseKit";
import { CountryPicker, useSession } from "@/features/auth";
import { contentKeys, eventsApi, useEventCategories } from "@/features/content";
import { deviceTimeZone, isValidTimeZone, zonedInputToIso, zonedReadable } from "@/features/content/components/EventZone";
import { EditGate, type Editing } from "@/features/submissions";
import { errorMessage, isApiError } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, dateToWallInput, DateTimeField, Icon, Page, SectionHeader, SelectField, TextField, wallInputToDate } from "@/ui";
import type { Content } from "@/types/api-types";

const TITLE_MAX = 200;
const SUMMARY_MAX = 400;
const PHOTOS_MAX = 12;

interface Form {
  title: string;
  summary: string;
  categoryId: string;
  description: string;
  startsAt: string;
  endsAt: string;
  timezone: string;
  mode: "inPerson" | "online";
  joinUrl: string;
  venueName: string;
  addressLine: string;
  city: string;
  countryId: string;
  capacity: string;
  coverUrl: string | null;
  photos: GalleryImage[];
}

const EMPTY: Form = {
  title: "",
  summary: "",
  categoryId: "",
  description: "",
  startsAt: "",
  endsAt: "",
  timezone: deviceTimeZone,
  mode: "inPerson",
  joinUrl: "",
  venueName: "",
  addressLine: "",
  city: "",
  countryId: "",
  capacity: "",
  coverUrl: null,
  photos: [],
};

/** A saved event as the form holds it. */
function formOf(v: Partial<Content.CreateEventRequest>): Form {
  const timezone = v.timezone || deviceTimeZone;
  const wall = (iso: string | null | undefined) => (iso ? dateToWallInput(new Date(iso), timezone) : "");
  return {
    title: v.title ?? "",
    summary: v.summary ?? "",
    categoryId: v.categoryId ?? "",
    description: v.description ?? "",
    startsAt: wall(v.startsAt),
    endsAt: wall(v.endsAt),
    timezone,
    mode: v.isOnline ? "online" : "inPerson",
    joinUrl: v.joinUrl ?? "",
    venueName: v.venueName ?? "",
    addressLine: v.addressLine ?? "",
    city: v.city ?? "",
    countryId: v.countryId ?? "",
    capacity: v.capacity ? String(v.capacity) : "",
    coverUrl: v.coverUrl ?? null,
    photos: v.photos ?? [],
  };
}

const orNull = (s: string) => (s.trim() ? s.trim() : null);

/** Client rules — the server's (content.md "Submit an event") plus a few stricter ones. */
function validate(t: TFunction, f: Form, startsIso: string | null, endsIso: string | null): string | null {
  const online = f.mode === "online";
  const cap = f.capacity.trim() ? Number(f.capacity) : null;
  if (!f.title.trim()) return t("mobile.events.errTitle", "Give your event a title.");
  if (f.title.trim().length > TITLE_MAX) return t("mobile.events.errTitleLong", "Keep the title under {max} characters.", { max: TITLE_MAX });
  if (f.summary.trim().length > SUMMARY_MAX) return t("mobile.events.errSummaryLong", "Keep the summary under {max} characters.", { max: SUMMARY_MAX });
  if (!f.categoryId) return t("mobile.events.errCategory", "Choose what kind of event this is.");
  if (!isValidTimeZone(f.timezone)) return t("mobile.events.errTimezone", "Timezone: use a name like Europe/London.");
  if (!f.startsAt.trim()) return t("mobile.events.errStartMissing", "Add when it starts.");
  if (!startsIso) return t("mobile.events.errStartFormat", "Start: use YYYY-MM-DD HH:mm.");
  if (new Date(startsIso).getTime() <= Date.now()) return t("mobile.events.errStartPast", "The start time has to be in the future.");
  if (f.endsAt.trim() && !endsIso) return t("mobile.events.errEndFormat", "End: use YYYY-MM-DD HH:mm.");
  if (endsIso && endsIso <= startsIso) return t("mobile.events.errEndBeforeStart", "It has to end after it starts.");
  if (online && !f.joinUrl.trim()) return t("mobile.events.errJoinMissing", "Online events need a join link.");
  if (online && !/^https?:\/\/\S+\.\S+/i.test(f.joinUrl.trim())) return t("mobile.events.errJoinFormat", "The join link should start with https://");
  if (!online && !f.venueName.trim() && !f.addressLine.trim()) return t("mobile.events.errVenue", "Add a venue or address, or mark the event as online.");
  if (cap !== null && (!Number.isInteger(cap) || cap <= 0)) return t("mobile.events.errCapacity", "Capacity must be a whole number above 0 (or leave it empty).");
  if (!f.description.trim()) return t("mobile.events.errDescription", "Describe the event — what happens, who it's for.");
  return null;
}

function VerifyCard() {
  const { spacing, colors } = useTheme();
  const t = useT();
  return (
    <Card color={statusColors.warning} tinted padding={spacing.lg}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name="mark-email-unread" size={24} color={colors.warning} />
        <AppText variant="cardTitle" style={{ flex: 1 }}>
          {t("mobile.events.verifyTitle", "Verify your email first")}
        </AppText>
      </View>
      <AppText tone="muted">
        {t("mobile.events.verifyMessage", "To keep the calendar safe, only members with a confirmed email can host events. It takes a minute — then come back and send it in.")}
      </AppText>
      <View style={{ flexDirection: "row" }}>
        <Button
          title={t("mobile.events.verifyButton", "Verify my email")}
          icon="mark-email-read"
          onPress={() => router.push("/verify-email")}
          accessibilityLabel={t("mobile.events.verifyButton", "Verify my email")}
        />
      </View>
    </Card>
  );
}

function Success({ title }: { title: string }) {
  const t = useT();
  return (
    <ResultState
      icon="event-available"
      title={t("mobile.events.sentTitle", "Sent for review")}
      message={t("mobile.events.sentMessageTitled", "“{title}” is with our moderators. We'll notify you as soon as it's approved — then it appears on the calendar with its own chat room.", { title })}
    >
      <Button title={t("mobile.events.goToMine", "Go to My events")} onPress={() => router.replace("/events/mine")} />
      <Button title={t("mobile.events.backToEvents", "Back to events")} variant="secondary" onPress={() => (router.canGoBack() ? router.back() : router.replace("/events"))} />
    </ResultState>
  );
}

function EventForm({ edit }: { edit: Editing<Content.CreateEventRequest> | null }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const cats = useEventCategories();
  const unverified = useSession((s) => s.status === "unverified" || (!!s.user && !s.user.emailVerifiedAt));
  const [f, setF] = useState<Form>(() => (edit ? formOf(edit.values) : EMPTY));
  const [touched, setTouched] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [needsVerify, setNeedsVerify] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((prev) => ({ ...prev, [k]: v }));
    setTouched(true);
    setServerError(null);
  };

  const tzOk = isValidTimeZone(f.timezone);
  // The pickers show and set the wall clock in the event's zone (device zone until it's valid).
  const pickerZone = tzOk ? f.timezone.trim() : null;
  const startsIso = tzOk ? zonedInputToIso(f.startsAt, f.timezone) : null;
  const endsIso = tzOk && f.endsAt.trim() ? zonedInputToIso(f.endsAt, f.timezone) : null;
  const online = f.mode === "online";
  const blocker = validate(t, f, startsIso, endsIso);
  const showVerify = unverified || needsVerify;
  const timeAndPlace = !!edit?.onlyTimeAndPlace;

  const submit = useMutation({
    mutationFn: (b: Content.CreateEventRequest) => eventsApi.create(b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: contentKeys.events.mine });
      if (edit) return edit.saved();
      setTouched(false);
      setDone(f.title.trim());
    },
    onError: (err) => {
      if (isApiError(err) && (err.needsVerification || err.status === 403)) setNeedsVerify(true);
      else setServerError(errorMessage(err));
    },
  });

  const send = () => {
    if (blocker || !startsIso) return;
    const cap = f.capacity.trim() ? Math.floor(Number(f.capacity)) : null;
    const photos = f.photos.filter((p) => p.url).slice(0, PHOTOS_MAX);
    submit.mutate({
      editId: edit?.id,
      title: f.title.trim(),
      summary: orNull(f.summary),
      description: f.description.trim(),
      categoryId: f.categoryId,
      startsAt: startsIso,
      endsAt: endsIso,
      timezone: f.timezone.trim(),
      isOnline: online,
      joinUrl: online ? orNull(f.joinUrl) : null,
      venueName: online ? null : orNull(f.venueName),
      addressLine: online ? null : orNull(f.addressLine),
      city: orNull(f.city),
      countryId: f.countryId || null,
      capacity: cap && cap > 0 ? cap : null,
      coverUrl: f.coverUrl ?? photos[0]?.url ?? null,
      photos: photos.length ? photos.map((p) => ({ url: p.url, ...(p.alt ? { alt: p.alt } : {}) })) : null,
    });
  };

  const leave = async () => {
    if (
      !touched ||
      (await confirmAction({
        title: t("mobile.events.discardTitle", "Discard your changes?"),
        message: t("mobile.events.discardMessage", "Your event hasn't been sent yet."),
        confirmText: t("mobile.events.discard", "Discard"),
        destructive: true,
      }))
    ) {
      if (router.canGoBack()) router.back();
      else router.replace("/events");
    }
  };

  if (done) return <Success title={done} />;

  const status = showVerify
    ? t("mobile.events.statusVerify", "Verify your email to send events.")
    : serverError
      ? serverError
      : touched || edit
        ? (blocker ?? t("mobile.events.readyToSend", "Ready to send"))
        : t("mobile.events.statusIntro", "Fill in the steps — it goes to a moderator first.");
  const tone = serverError || (showVerify && touched) ? "danger" : !blocker ? "success" : touched ? "danger" : "muted";

  const placeField = online ? (
    <TextField
      label={t("mobile.events.joinLinkLabel", "Join link")}
      value={f.joinUrl}
      onChangeText={(v) => set("joinUrl", v)}
      placeholder="https://meet.example.com/abc"
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="url"
      leading={<Icon name="videocam" size={22} color={colors.textMuted} />}
      hint={t("mobile.events.joinLinkHint", "Only members who RSVP see this link.")}
    />
  ) : (
    <>
      <TextField
        label={t("mobile.events.whereLabel", "Where")}
        value={f.venueName}
        onChangeText={(v) => set("venueName", v)}
        placeholder={t("mobile.events.venuePlaceholder", "Community hall")}
        leading={<Icon name="place" size={22} color={colors.textMuted} />}
      />
      <TextField
        label={t("mobile.events.addressLabel", "Address")}
        value={f.addressLine}
        onChangeText={(v) => set("addressLine", v)}
        placeholder={t("mobile.events.addressPlaceholder", "12 High Street, near gate 2")}
        hint={t("mobile.events.venueHint", "A venue or an address is needed.")}
      />
    </>
  );

  return (
    <Page
      area="events"
      title={edit?.title ?? t("mobile.events.newTitle", "Host an event")}
      subtitle={edit?.subtitle}
      back
      close
      onBack={() => void leave()}
      refreshing={cats.isRefetching}
      onRefresh={() => void cats.refetch()}
    >
      {edit ? null : (
        <AppText tone="muted" style={{ marginTop: -spacing.xs }}>
          {t("mobile.events.reviewIntro", "Our team checks every event before it goes live, usually within a day.")}
        </AppText>
      )}
      {showVerify ? <VerifyCard /> : null}
      {serverError ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: 14, backgroundColor: colors.dangerSoft }} accessibilityRole="alert">
          <Icon name="error-outline" size={20} color={colors.danger} />
          <AppText style={{ flex: 1, color: colors.danger, fontWeight: "600" }}>{serverError}</AppText>
        </View>
      ) : null}

      {timeAndPlace ? null : <PhotoPick value={f.coverUrl} onChange={(u) => set("coverUrl", u)} label={t("mobile.events.coverLabel", "Cover photo")} />}

      <View style={{ gap: spacing.md }}>
        {timeAndPlace ? null : (
          <TextField
            label={t("mobile.events.nameLabel", "Event name")}
            value={f.title}
            onChangeText={(v) => set("title", v)}
            maxLength={TITLE_MAX}
            placeholder={t("mobile.events.titlePlaceholder", "Beach clean-up at Juhu")}
          />
        )}
        <DateTimeField
          label={t("mobile.events.dateTimeLabel", "Date & time")}
          mode="datetime"
          value={wallInputToDate(f.startsAt, pickerZone)}
          onChange={(d) => set("startsAt", d ? dateToWallInput(d, pickerZone) : "")}
          timeZone={pickerZone}
          minimumDate={new Date()}
          color={colors.brand}
          hint={startsIso ? zonedReadable(startsIso, f.timezone) : undefined}
        />
        <DateTimeField
          label={t("mobile.events.endsLabel", "Ends (optional)")}
          mode="datetime"
          value={wallInputToDate(f.endsAt, pickerZone)}
          onChange={(d) => set("endsAt", d ? dateToWallInput(d, pickerZone) : "")}
          timeZone={pickerZone}
          minimumDate={startsIso ? new Date(startsIso) : new Date()}
          color={colors.brand}
          clearable
          hint={endsIso ? zonedReadable(endsIso, f.timezone) : undefined}
          error={endsIso && startsIso && endsIso <= startsIso ? t("mobile.events.errEndBeforeStart", "It has to end after it starts.") : undefined}
        />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t("mobile.events.modeA11y", "Where the event happens")}>
          <Chip label={t("mobile.events.modeInPerson", "In person")} active={!online} onPress={() => set("mode", "inPerson")} />
          <Chip label={t("mobile.events.modeOnline", "Online")} active={online} onPress={() => set("mode", "online")} />
        </View>
        {placeField}
        <TextField label={t("mobile.events.cityLabel", "City (optional)")} value={f.city} onChangeText={(v) => set("city", v)} placeholder={t("mobile.events.cityPlaceholder", "Mumbai")} />
        {timeAndPlace ? null : (
          <>
            <CountryPicker value={f.countryId} onChange={(id) => set("countryId", id)} />
            {f.countryId ? (
              <View style={{ flexDirection: "row" }}>
                <Button
                  title={t("mobile.events.clearCountry", "Clear country")}
                  variant="ghost"
                  size="sm"
                  onPress={() => set("countryId", "")}
                  accessibilityLabel={t("mobile.events.clearCountryA11y", "Clear the country")}
                />
              </View>
            ) : null}
          </>
        )}
        <TextField
          label={t("mobile.events.timezoneLabel", "Timezone")}
          value={f.timezone}
          onChangeText={(v) => set("timezone", v)}
          placeholder="Europe/London"
          autoCapitalize="none"
          autoCorrect={false}
          hint={t("mobile.events.timezoneHint", "Members see times in this zone. This device is {zone}.", { zone: deviceTimeZone })}
          error={f.timezone.trim() && !tzOk ? t("mobile.events.timezoneError", "Unknown timezone — try a name like Asia/Kolkata.") : undefined}
        />
      </View>

      {timeAndPlace ? null : (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={t("mobile.events.stepDetails", "Details")} />
          <SelectField
            label={t("mobile.events.categoryLabel", "Category")}
            value={f.categoryId}
            options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
            onChange={(v) => set("categoryId", v)}
            placeholder={cats.isPending ? t("mobile.events.loading", "Loading…") : t("mobile.events.categoryPlaceholder", "What kind of event is it?")}
            error={cats.isError ? t("mobile.events.categoriesError", "Couldn't load categories — pull down to retry.") : undefined}
          />
          <TextField
            label={t("mobile.events.descriptionLabel", "Description")}
            value={f.description}
            onChangeText={(v) => set("description", v)}
            multiline
            placeholder={t("mobile.events.descriptionPlaceholder", "What happens, who it's for, what to bring… (Markdown works: **bold**, - lists)")}
            style={{ minHeight: 140, textAlignVertical: "top" }}
          />
          <TextField
            label={t("mobile.events.summaryLabel", "Summary")}
            value={f.summary}
            onChangeText={(v) => set("summary", v)}
            maxLength={SUMMARY_MAX}
            multiline
            placeholder={t("mobile.events.summaryPlaceholder", "One line for the calendar card (optional)")}
            style={{ minHeight: 48, textAlignVertical: "top" }}
          />
          <TextField
            label={t("mobile.events.capacityLabel", "Capacity (optional)")}
            value={f.capacity}
            onChangeText={(v) => set("capacity", v.replace(/[^\d]/g, ""))}
            keyboardType="number-pad"
            placeholder={t("mobile.events.capacityPlaceholder", "No limit")}
            hint={t("mobile.events.capacityHint", "RSVPs close when it's full.")}
          />
          <GalleryField value={f.photos} onChange={(p) => set("photos", p)} color={colors.accent} max={PHOTOS_MAX} />
        </View>
      )}

      <View style={{ gap: spacing.sm }}>
        {touched || edit || serverError || showVerify ? (
          <AppText variant="caption" tone={tone === "danger" ? "danger" : "muted"} style={tone === "success" ? { color: colors.success } : undefined} align="center" accessibilityLiveRegion="polite">
            {status}
          </AppText>
        ) : null}
        <Button
          title={edit?.button ?? t("mobile.events.sendForReview", "Send for review")}
          loadingTitle={t("mobile.events.sending", "Sending…")}
          loading={submit.isPending}
          disabled={!!blocker || showVerify}
          onPress={send}
          accessibilityHint={blocker ?? undefined}
        />
      </View>
    </Page>
  );
}

export default function EventScreen() {
  return <EditGate<Content.CreateEventRequest> kind="event" area="events">{(edit) => <EventForm edit={edit} />}</EditGate>;
}
