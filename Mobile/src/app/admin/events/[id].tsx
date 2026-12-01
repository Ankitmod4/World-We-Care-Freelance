import { useMemo } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  adminKey,
  categoriesAdmin,
  eventsAdmin,
  fromLocalInput,
  GalleryField,
  ImageField,
  orNull,
  readableDateTime,
  toLocalInput,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
  type GalleryImage,
} from "@/features/admin";
import { useCountries } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  ErrorView,
  FormSection,
  GradientButton,
  Icon,
  LedeInput,
  LoadingView,
  Page,
  promptText,
  SegmentedControl,
  SelectField,
  StickyBar,
  TextField,
  TitleInput,
} from "@/ui";
import type { AdminContent } from "@/types/api-types";

interface Form {
  title: string;
  summary: string;
  description: string;
  categoryId: string;
  coverUrl: string | null;
  photos: GalleryImage[];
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
}

const deviceTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
const EMPTY: Form = {
  title: "",
  summary: "",
  description: "",
  categoryId: "",
  coverUrl: null,
  photos: [],
  startsAt: "",
  endsAt: "",
  timezone: deviceTz,
  mode: "inPerson",
  joinUrl: "",
  venueName: "",
  addressLine: "",
  city: "",
  countryId: "",
  capacity: "",
};

export default function EventEditor() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("events");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const detail = useAdminQuery(adminKey("event", id), () => eventsAdmin.get(id), !isNew);
  const cats = useAdminQuery(adminKey("categories", "event"), () => categoriesAdmin.list("event"));
  const countries = useCountries();
  const e = detail.data?.event;

  const loaded = useMemo<Form | undefined>(
    () =>
      e
        ? {
            title: e.title,
            summary: e.summary ?? "",
            description: e.description,
            categoryId: e.categoryId ?? "",
            coverUrl: e.coverUrl,
            photos: (e.photos ?? []).map((p) => ({ url: p.url, alt: p.alt ?? "" })),
            startsAt: toLocalInput(e.startsAt),
            endsAt: toLocalInput(e.endsAt),
            timezone: e.timezone,
            mode: e.isOnline ? "online" : "inPerson",
            joinUrl: e.joinUrl ?? "",
            venueName: e.venueName ?? "",
            addressLine: e.addressLine ?? "",
            city: e.city ?? "",
            countryId: e.countryId ?? "",
            capacity: e.capacity ? String(e.capacity) : "",
          }
        : undefined,
    [e],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);

  const startsIso = fromLocalInput(f.startsAt);
  const endsIso = f.endsAt ? fromLocalInput(f.endsAt) : null;
  const online = f.mode === "online";
  const cap = f.capacity.trim() ? Number(f.capacity) : null;

  // Validated on the device first (Design.md §10) — the same rules the server applies.
  const blocker = !f.title.trim()
    ? t("mobile.admin.eventsNeedTitle", "Add a title.")
    : !f.description.trim()
      ? t("mobile.admin.eventsNeedDescription", "Describe the event.")
      : !startsIso
        ? t("mobile.admin.eventsStartFormat", "Start: use YYYY-MM-DD HH:mm.")
        : f.endsAt && !endsIso
          ? t("mobile.admin.eventsEndFormat", "End: use YYYY-MM-DD HH:mm.")
          : endsIso && endsIso <= startsIso
            ? t("mobile.admin.eventsEndAfterStart", "It has to end after it starts.")
            : online && !/^https?:\/\//i.test(f.joinUrl.trim())
              ? t("mobile.admin.eventsNeedJoinLink", "Online events need a join link (http/https).")
              : !online && !f.venueName.trim() && !f.addressLine.trim()
                ? t("mobile.admin.eventsNeedVenue", "Add a venue or address, or mark it online.")
                : cap !== null && (!Number.isInteger(cap) || cap <= 0)
                  ? t("mobile.admin.eventsCapacityInvalid", "Capacity must be a whole number above 0.")
                  : null;

  const body: AdminContent.AdminEventWriteRequest = {
    title: f.title.trim(),
    description: f.description,
    summary: orNull(f.summary),
    coverUrl: f.coverUrl,
    photos: f.photos.length ? f.photos.map((p) => ({ url: p.url, ...(p.alt ? { alt: p.alt } : {}) })) : null,
    startsAt: startsIso ?? "",
    endsAt: endsIso,
    timezone: f.timezone.trim() || "UTC",
    isOnline: online,
    joinUrl: online ? orNull(f.joinUrl) : null,
    venueName: online ? null : orNull(f.venueName),
    addressLine: online ? null : orNull(f.addressLine),
    city: orNull(f.city),
    countryId: f.countryId || null,
    capacity: cap,
    // Always sent so the picker (including "No category") is authoritative.
    categoryId: f.categoryId || null,
  };

  const invalidate = [["admin", "events"], ["admin", "event", id]];
  const create = useAdminMutation(eventsAdmin.create, {
    success: t("mobile.admin.eventsCreated", "Event created ✨"),
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/events/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminEventUpdateRequest) => eventsAdmin.update(id, b), {
    success: t("mobile.admin.eventsSaved", "Event saved ✨"),
    invalidate,
    onSuccess: markSaved,
  });
  const review = useAdminMutation((b: AdminContent.AdminEventReviewRequest) => eventsAdmin.review(id, b), {
    success: (r) =>
      "cancelled" in r
        ? t.plural("mobile.admin.eventsCancelledToast", r.cancelled, { one: "Cancelled. {count} member who RSVP'd were told.", other: "Cancelled. {count} members who RSVP'd were told." })
        : r.status === "APPROVED"
          ? t("mobile.admin.eventsApprovedToast", "Approved — it's on the calendar 🎉")
          : t("mobile.admin.eventsRejectedToast", "Rejected. The host was told why."),
    invalidate,
  });
  const remove = useAdminMutation(() => eventsAdmin.remove(id), {
    success: t("mobile.admin.eventsDeleted", "Event deleted."),
    invalidate,
    onSuccess: () => router.replace("/admin/events"),
  });

  const reject = async () => {
    const reason = await promptText({
      title: t("mobile.admin.eventsRejectTitle", "Why isn't it approved?"),
      message: t("mobile.admin.eventsRejectMessage", "The host sees this reason."),
      confirmText: t("mobile.admin.eventsReject", "Reject"),
      destructive: true,
    });
    if (reason !== null) review.mutate({ action: "reject", reason: reason || undefined });
  };
  const cancel = async () => {
    const reason = await promptText({
      title: t("mobile.admin.eventsCancelTitle", "Cancel this event?"),
      message: t("mobile.admin.eventsCancelMessage", "Everyone who RSVP'd ({count}) gets a notification. Add a reason (optional).", { count: t.number(e?.rsvpCount ?? 0) }),
      confirmText: t("mobile.admin.eventsCancelEvent", "Cancel event"),
      destructive: true,
    });
    if (reason !== null) review.mutate({ action: "cancel", reason: reason || undefined });
  };
  const del = async () => {
    if (await confirmAction({
        title: t("mobile.admin.eventsDeleteConfirmTitle", "Delete this event?"),
        message: t("mobile.admin.eventsDeleteConfirmMessage", "This permanently deletes the event and every RSVP on it."),
        confirmText: t("mobile.admin.eventsDelete", "Delete"),
        destructive: true,
      })) remove.mutate(undefined);
  };

  if (!isNew && detail.isPending) return <LoadingView />;
  if (!isNew && !e) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  return (
    <Page
      area="events"
      title={isNew ? t("mobile.admin.eventsNewTitle", "New event 📅") : t("mobile.admin.eventsEditTitle", "Edit event ✏️")}
      subtitle={
        e
          ? e.capacity
            ? t("mobile.admin.eventsEditSubtitleCapacity", "{count} going of {capacity} · host {host}", { count: t.number(e.rsvpCount), capacity: t.number(e.capacity), host: e.hostNameSnapshot })
            : t("mobile.admin.eventsEditSubtitle", "{count} going · host {host}", { count: t.number(e.rsvpCount), host: e.hostNameSnapshot })
          : t("mobile.admin.eventsNewSubtitle", "Times are entered in the event's timezone.")
      }
      back
      onBack={() => void leave()}
      action={e?.status === "APPROVED" ? { label: t("mobile.admin.eventsView", "View"), icon: "open-in-new", onPress: () => openOnWeb(`/events/${e.slug}`) } : undefined}
      footer={
        <StickyBar
          status={blocker ?? (dirty ? t("mobile.admin.eventsReadyToSave", "Ready to save ✨") : t("mobile.admin.eventsNoChanges", "No changes yet"))} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? t("mobile.admin.eventsCreate", "Create event") : t("mobile.admin.eventsSaveChanges", "Save changes")}
            loadingTitle={t("mobile.admin.eventsSaving", "Saving…")}
            loading={create.isPending || update.isPending}
            disabled={!!blocker || !dirty}
            gradient={[a.strong, a.deep]}
            onPress={() => (isNew ? create.mutate(body) : update.mutate(body))}
          />
        </StickyBar>
      }
    >
      {e ? (
        <Card color={e.status === "PENDING" ? statusColors.warning : a.color} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon name={e.status === "PENDING" ? "hourglass-top" : e.status === "APPROVED" ? "event-available" : "event-busy"} size={20} color={e.status === "PENDING" ? statusColors.warning : a.text} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              {e.status === "PENDING"
                ? t("mobile.admin.eventsStatusWaiting", "Waiting for review")
                : e.status === "APPROVED"
                  ? t("mobile.admin.eventsStatusLive", "Live on the calendar")
                  : e.status === "REJECTED"
                    ? t("mobile.admin.eventsFilterRejected", "Rejected")
                    : t("mobile.admin.eventsFilterCancelled", "Cancelled")}
            </AppText>
          </View>
          {e.rejectionReason ? <AppText tone="muted">{t("mobile.admin.eventsReason", "Reason: {reason}", { reason: e.rejectionReason })}</AppText> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {e.status !== "APPROVED" && e.status !== "CANCELLED" ? (
              <Button title={t("mobile.admin.eventsApprove", "Approve")} icon="check" color={statusColors.success} loading={review.isPending} onPress={() => review.mutate({ action: "approve" })} />
            ) : null}
            {e.status === "PENDING" ? <Button title={t("mobile.admin.eventsReject", "Reject")} icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} /> : null}
            {e.status === "APPROVED" ? <Button title={t("mobile.admin.eventsCancelEvent", "Cancel event")} icon="event-busy" variant="danger" disabled={review.isPending} onPress={() => void cancel()} /> : null}
          </View>
        </Card>
      ) : null}

      <FormSection step={1} title={t("mobile.admin.eventsSectionBasics", "The basics")} color={a.strong}>
        <TitleInput
          label={t("mobile.admin.eventsFieldTitle", "Title")}
          placeholder={t("mobile.admin.eventsFieldTitlePlaceholder", "Event title")} value={f.title} onChangeText={(v) => set("title", v)} maxLength={200} color={a.color} />
        <LedeInput
          label={t("mobile.admin.eventsSummary", "Summary")}
          placeholder={t("mobile.admin.eventsSummaryPlaceholder", "One line for the calendar card (optional)")} value={f.summary} onChangeText={(v) => set("summary", v)} maxLength={400} color={a.color} />
        <SelectField
          label={t("mobile.admin.eventsCategory", "Category")}
          value={f.categoryId}
          options={(cats.data ?? []).filter((c) => c.isActive !== false || c.id === f.categoryId).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
          onChange={(v) => set("categoryId", v)}
          onClear={() => set("categoryId", "")}
          clearLabel={t("mobile.admin.eventsNoCategory", "No category")}
          placeholder={t("mobile.admin.eventsChooseCategory", "Choose a category")}
        />
        <TextField
          label={t("mobile.admin.eventsDescription", "Description")}
          value={f.description}
          onChangeText={(v) => set("description", v)}
          multiline
          placeholder={t("mobile.admin.eventsDescriptionPlaceholder", "What happens, who it's for, what to bring… (Markdown)")} style={{ minHeight: 160, textAlignVertical: "top", paddingVertical: spacing.md }} />
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.eventsSectionWhen", "When")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField
              label={t("mobile.admin.eventsStarts", "Starts")}
              value={f.startsAt}
              onChangeText={(v) => set("startsAt", v)}
              placeholder="YYYY-MM-DD HH:mm"
              hint={startsIso ? readableDateTime(startsIso) : t("mobile.admin.eventsDeviceTime", "Your device's local time")}
            />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField label={t("mobile.admin.eventsEnds", "Ends (optional)")} value={f.endsAt} onChangeText={(v) => set("endsAt", v)} placeholder="YYYY-MM-DD HH:mm" hint={endsIso ? readableDateTime(endsIso) : undefined} />
          </View>
        </View>
        <TextField
          label={t("mobile.admin.eventsTimezone", "Timezone")}
          value={f.timezone}
          onChangeText={(v) => set("timezone", v)}
          placeholder="Europe/London"
          autoCapitalize="none"
          hint={t("mobile.admin.eventsTimezoneHint", "Shown to members in this zone. This device is {tz}.", { tz: deviceTz })}
        />
      </FormSection>

      <FormSection step={3} title={t("mobile.admin.eventsSectionWhere", "Where")} color={a.strong}>
        <SegmentedControl<Form["mode"]>
          options={[
            { value: "inPerson", label: t("mobile.admin.eventsModeInPerson", "📍 In person") },
            { value: "online", label: t("mobile.admin.eventsModeOnline", "💻 Online") },
          ]}
          value={f.mode}
          onChange={(m) => set("mode", m)}
          color={a.strong}
        />
        {online ? (
          <TextField label={t("mobile.admin.eventsJoinLink", "Join link")} value={f.joinUrl} onChangeText={(v) => set("joinUrl", v)} placeholder="https://meet…" autoCapitalize="none" keyboardType="url" />
        ) : (
          <>
            <TextField
              label={t("mobile.admin.eventsVenue", "Venue")}
              value={f.venueName}
              onChangeText={(v) => set("venueName", v)}
              placeholder={t("mobile.admin.eventsVenuePlaceholder", "Community hall")}
            />
            <TextField
              label={t("mobile.admin.eventsAddress", "Address")}
              value={f.addressLine}
              onChangeText={(v) => set("addressLine", v)}
              placeholder={t("mobile.admin.eventsAddressPlaceholder", "12 High Street")}
            />
          </>
        )}
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <TextField label={t("mobile.admin.eventsCity", "City")} value={f.city} onChangeText={(v) => set("city", v)} />
          </View>
          <View style={{ width: 140 }}>
            <TextField
              label={t("mobile.admin.eventsCapacity", "Capacity")}
              value={f.capacity}
              onChangeText={(v) => set("capacity", v.replace(/[^\d]/g, ""))}
              keyboardType="number-pad"
              placeholder={t("mobile.admin.eventsNoLimit", "No limit")}
            />
          </View>
        </View>
        <SelectField
          label={t("mobile.admin.eventsCountry", "Country")}
          value={f.countryId}
          options={(countries.data ?? []).map((x) => ({ value: x.id, label: x.name, emoji: x.emojiFlag }))}
          onChange={(v) => set("countryId", v)}
          onClear={() => set("countryId", "")}
          clearLabel={t("mobile.admin.eventsNotSet", "Not set")}
          placeholder={t("mobile.admin.eventsNotSet", "Not set")}
          searchable
        />
      </FormSection>

      <FormSection step={4} title={t("mobile.admin.eventsSectionPhotos", "Photos")} color={a.strong}>
        <ImageField
          label={t("mobile.admin.eventsCoverPhoto", "Cover photo")}
          value={f.coverUrl}
          onChange={(u) => set("coverUrl", u)}
          category="events"
          color={a.color}
          hint={t("mobile.admin.eventsCoverHint", "Optional — otherwise it gets a 🎉 card.")}
        />
        <GalleryField value={f.photos} onChange={(p) => set("photos", p)} category="events" color={a.color} max={12} />
      </FormSection>

      {!isNew ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">{t("mobile.admin.eventsDangerZone", "Danger zone ⚠️")}</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.admin.eventsDeleteEvent", "Delete event")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
