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
    ? "Add a title."
    : !f.description.trim()
      ? "Describe the event."
      : !startsIso
        ? "Start: use YYYY-MM-DD HH:mm."
        : f.endsAt && !endsIso
          ? "End: use YYYY-MM-DD HH:mm."
          : endsIso && endsIso <= startsIso
            ? "It has to end after it starts."
            : online && !/^https?:\/\//i.test(f.joinUrl.trim())
              ? "Online events need a join link (http/https)."
              : !online && !f.venueName.trim() && !f.addressLine.trim()
                ? "Add a venue or address, or mark it online."
                : cap !== null && (!Number.isInteger(cap) || cap <= 0)
                  ? "Capacity must be a whole number above 0."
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
    // Always sent: the server clears the category on edits that omit it (known backend gap).
    categoryId: f.categoryId || null,
  };

  const invalidate = [["admin", "events"], ["admin", "event", id]];
  const create = useAdminMutation(eventsAdmin.create, {
    success: "Event created ✨",
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/events/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminEventUpdateRequest) => eventsAdmin.update(id, b), { success: "Event saved ✨", invalidate, onSuccess: markSaved });
  const review = useAdminMutation((b: AdminContent.AdminEventReviewRequest) => eventsAdmin.review(id, b), {
    success: (r) => ("cancelled" in r ? `Cancelled. ${r.cancelled} member${r.cancelled === 1 ? "" : "s"} who RSVP'd were told.` : r.status === "APPROVED" ? "Approved — it's on the calendar 🎉" : "Rejected. The host was told why."),
    invalidate,
  });
  const remove = useAdminMutation(() => eventsAdmin.remove(id), { success: "Event deleted.", invalidate, onSuccess: () => router.replace("/admin/events") });

  const reject = async () => {
    const reason = await promptText({ title: "Why isn't it approved?", message: "The host sees this reason.", confirmText: "Reject", destructive: true });
    if (reason !== null) review.mutate({ action: "reject", reason: reason || undefined });
  };
  const cancel = async () => {
    const reason = await promptText({ title: "Cancel this event?", message: `Everyone who RSVP'd (${e?.rsvpCount ?? 0}) gets a notification. Add a reason (optional).`, confirmText: "Cancel event", destructive: true });
    if (reason !== null) review.mutate({ action: "cancel", reason: reason || undefined });
  };
  const del = async () => {
    if (await confirmAction({ title: "Delete this event?", message: "This permanently deletes the event and every RSVP on it.", confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };

  if (!isNew && detail.isPending) return <LoadingView />;
  if (!isNew && !e) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  return (
    <Page
      area="events"
      title={isNew ? "New event 📅" : "Edit event ✏️"}
      subtitle={e ? `${e.rsvpCount} going${e.capacity ? ` of ${e.capacity}` : ""} · host ${e.hostNameSnapshot}` : "Times are entered in the event's timezone."}
      back
      onBack={() => void leave()}
      action={e?.status === "APPROVED" ? { label: "View", icon: "open-in-new", onPress: () => openOnWeb(`/events/${e.slug}`) } : undefined}
      footer={
        <StickyBar status={blocker ?? (dirty ? "Ready to save ✨" : "No changes yet")} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? "Create event" : "Save changes"}
            loadingTitle="Saving…"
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
              {e.status === "PENDING" ? "Waiting for review" : e.status === "APPROVED" ? "Live on the calendar" : e.status === "REJECTED" ? "Rejected" : "Cancelled"}
            </AppText>
          </View>
          {e.rejectionReason ? <AppText tone="muted">Reason: {e.rejectionReason}</AppText> : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {e.status !== "APPROVED" && e.status !== "CANCELLED" ? (
              <Button title="Approve" icon="check" color={statusColors.success} loading={review.isPending} onPress={() => review.mutate({ action: "approve" })} />
            ) : null}
            {e.status === "PENDING" ? <Button title="Reject" icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} /> : null}
            {e.status === "APPROVED" ? <Button title="Cancel event" icon="event-busy" variant="danger" disabled={review.isPending} onPress={() => void cancel()} /> : null}
          </View>
        </Card>
      ) : null}

      <FormSection step={1} title="The basics" color={a.strong}>
        <TitleInput label="Title" placeholder="Event title" value={f.title} onChangeText={(t) => set("title", t)} maxLength={200} color={a.color} />
        <LedeInput label="Summary" placeholder="One line for the calendar card (optional)" value={f.summary} onChangeText={(t) => set("summary", t)} maxLength={400} color={a.color} />
        <SelectField
          label="Category"
          value={f.categoryId}
          options={(cats.data ?? []).filter((c) => c.isActive !== false || c.id === f.categoryId).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
          onChange={(v) => set("categoryId", v)}
          onClear={() => set("categoryId", "")}
          clearLabel="No category"
          placeholder="Choose a category"
        />
        <TextField label="Description" value={f.description} onChangeText={(t) => set("description", t)} multiline placeholder="What happens, who it's for, what to bring… (Markdown)" style={{ minHeight: 160, textAlignVertical: "top", paddingVertical: spacing.md }} />
      </FormSection>

      <FormSection step={2} title="When" color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField label="Starts" value={f.startsAt} onChangeText={(t) => set("startsAt", t)} placeholder="YYYY-MM-DD HH:mm" hint={startsIso ? readableDateTime(startsIso) : "Your device's local time"} />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField label="Ends (optional)" value={f.endsAt} onChangeText={(t) => set("endsAt", t)} placeholder="YYYY-MM-DD HH:mm" hint={endsIso ? readableDateTime(endsIso) : undefined} />
          </View>
        </View>
        <TextField label="Timezone" value={f.timezone} onChangeText={(t) => set("timezone", t)} placeholder="Europe/London" autoCapitalize="none" hint={`Shown to members in this zone. This device is ${deviceTz}.`} />
      </FormSection>

      <FormSection step={3} title="Where" color={a.strong}>
        <SegmentedControl<Form["mode"]>
          options={[
            { value: "inPerson", label: "📍 In person" },
            { value: "online", label: "💻 Online" },
          ]}
          value={f.mode}
          onChange={(m) => set("mode", m)}
          color={a.strong}
        />
        {online ? (
          <TextField label="Join link" value={f.joinUrl} onChangeText={(t) => set("joinUrl", t)} placeholder="https://meet…" autoCapitalize="none" keyboardType="url" />
        ) : (
          <>
            <TextField label="Venue" value={f.venueName} onChangeText={(t) => set("venueName", t)} placeholder="Community hall" />
            <TextField label="Address" value={f.addressLine} onChangeText={(t) => set("addressLine", t)} placeholder="12 High Street" />
          </>
        )}
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <TextField label="City" value={f.city} onChangeText={(t) => set("city", t)} />
          </View>
          <View style={{ width: 140 }}>
            <TextField label="Capacity" value={f.capacity} onChangeText={(t) => set("capacity", t.replace(/[^\d]/g, ""))} keyboardType="number-pad" placeholder="No limit" />
          </View>
        </View>
        <SelectField
          label="Country"
          value={f.countryId}
          options={(countries.data ?? []).map((x) => ({ value: x.id, label: x.name, emoji: x.emojiFlag }))}
          onChange={(v) => set("countryId", v)}
          onClear={() => set("countryId", "")}
          clearLabel="Not set"
          placeholder="Not set"
          searchable
        />
      </FormSection>

      <FormSection step={4} title="Photos" color={a.strong}>
        <ImageField label="Cover photo" value={f.coverUrl} onChange={(u) => set("coverUrl", u)} category="events" color={a.color} hint="Optional — otherwise it gets a 🎉 card." />
        <GalleryField value={f.photos} onChange={(p) => set("photos", p)} category="events" color={a.color} max={12} />
      </FormSection>

      {!isNew ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">Danger zone ⚠️</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Delete event" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
