import { useMemo } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  adminKey,
  GalleryField,
  geographyAdmin,
  HoursField,
  ImageField,
  orNull,
  placesAdmin,
  readableDateTime,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
  type GalleryImage,
} from "@/features/admin";
import { PLACE_TYPES } from "@/features/admin/utils/place-types";
import { useCountries } from "@/features/auth";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  ErrorView,
  FormSection,
  GradientButton,
  Icon,
  LedeInput,
  LoadingView,
  Page,
  promptText,
  SelectField,
  StickyBar,
  TextField,
  TitleInput,
} from "@/ui";
import type { AdminContent } from "@/types/api-types";

interface Form {
  name: string;
  type: AdminContent.AdminPlaceType;
  summary: string;
  about: string;
  addressLine: string;
  city: string;
  postcode: string;
  countryId: string;
  stateId: string;
  latitude: string;
  longitude: string;
  phone: string;
  email: string;
  website: string;
  hours: AdminContent.AdminPlaceHour[];
  needs: string;
  coverUrl: string | null;
  photos: GalleryImage[];
  isDonor: boolean;
  status: AdminContent.AdminPlaceStatus;
}

const EMPTY: Form = {
  name: "",
  type: "OTHER",
  summary: "",
  about: "",
  addressLine: "",
  city: "",
  postcode: "",
  countryId: "",
  stateId: "",
  latitude: "",
  longitude: "",
  phone: "",
  email: "",
  website: "",
  hours: [],
  needs: "",
  coverUrl: null,
  photos: [],
  isDonor: false,
  status: "APPROVED",
};

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export default function PlaceEditor() {
  const { spacing } = useTheme();
  const a = useArea("places");
  // DELETE refuses MODERATOR (admin-content.md), so the button is hidden for them.
  const canDelete = useAdminCan("deleteContent");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const detail = useAdminQuery(adminKey("place", id), () => placesAdmin.get(id), !isNew);
  const countries = useCountries();
  const p = detail.data?.place;

  const loaded = useMemo<Form | undefined>(
    () =>
      p
        ? {
            name: p.name,
            type: p.type,
            summary: p.summary ?? "",
            about: p.about ?? "",
            addressLine: p.addressLine ?? "",
            city: p.city ?? "",
            postcode: p.postcode ?? "",
            countryId: p.countryId ?? "",
            stateId: p.stateId ?? "",
            latitude: p.latitude !== null ? String(p.latitude) : "",
            longitude: p.longitude !== null ? String(p.longitude) : "",
            phone: p.phone ?? "",
            email: p.email ?? "",
            website: p.website ?? "",
            hours: p.hours ?? [],
            needs: p.needs ?? "",
            coverUrl: p.coverUrl,
            photos: (p.photos ?? []).map((x) => ({ url: x.url, alt: x.alt })),
            isDonor: p.isDonor,
            status: p.status,
          }
        : undefined,
    [p],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);
  const states = useAdminQuery(adminKey("states", f.countryId), () => geographyAdmin.states({ countryId: f.countryId }), !!f.countryId);

  const lat = f.latitude.trim() ? Number(f.latitude) : null;
  const lng = f.longitude.trim() ? Number(f.longitude) : null;
  const badHours = f.hours.some((h) => !h.closed && ((h.opens && !TIME_RE.test(h.opens)) || (h.closes && !TIME_RE.test(h.closes))));
  const blocker = !f.name.trim()
    ? "Add the place's name."
    : f.website.trim() && !/^https?:\/\//i.test(f.website.trim())
      ? "The website must start with http:// or https://."
      : (lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90)) || (lng !== null && (Number.isNaN(lng) || lng < -180 || lng > 180))
        ? "Coordinates are out of range."
        : badHours
          ? "Opening hours: use HH:mm."
          : null;

  const body: AdminContent.AdminPlaceWriteRequest = {
    name: f.name.trim(),
    type: f.type,
    summary: orNull(f.summary),
    about: orNull(f.about),
    addressLine: orNull(f.addressLine),
    city: orNull(f.city),
    postcode: orNull(f.postcode),
    countryId: f.countryId || null,
    stateId: f.stateId || null,
    latitude: lat,
    longitude: lng,
    phone: orNull(f.phone),
    email: orNull(f.email),
    website: orNull(f.website),
    hours: f.hours.length ? f.hours : null,
    needs: orNull(f.needs),
    coverUrl: f.coverUrl,
    photos: f.photos.length ? f.photos.map((x) => ({ url: x.url, alt: orNull(x.alt ?? "") })) : null,
    isDonor: f.isDonor,
    status: f.status,
  };

  const invalidate = [["admin", "places"], ["admin", "place", id]];
  const create = useAdminMutation(placesAdmin.create, {
    success: "Place added ✨",
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/places/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminPlaceUpdateRequest) => placesAdmin.update(id, b), { success: "Place saved ✨", invalidate, onSuccess: markSaved });
  const review = useAdminMutation((b: AdminContent.AdminPlaceReviewRequest) => placesAdmin.review(id, b), {
    success: (r) => (r.status === "APPROVED" ? "Approved — it's in the directory 🎉" : "Rejected. The member was told."),
    invalidate,
  });
  const geocode = useAdminMutation(() => placesAdmin.geocode(id), {
    success: (r) => (r.ok && r.latitude !== null ? `Found it: ${r.latitude.toFixed(4)}, ${r.longitude?.toFixed(4)} 📍` : `Couldn't place it on the map${r.geocodeError ? `: ${r.geocodeError}` : "."}`),
    invalidate,
  });
  const remove = useAdminMutation(() => placesAdmin.remove(id), { success: "Place deleted.", invalidate, onSuccess: () => router.replace("/admin/places") });

  const reject = async () => {
    const note = await promptText({ title: "Why isn't it added?", message: "The member who submitted it sees this.", confirmText: "Reject", destructive: true });
    if (note !== null) review.mutate({ action: "reject", note: note || undefined });
  };
  const del = async () => {
    if (await confirmAction({ title: "Delete this place?", message: "This permanently deletes the listing, its photos, saves and reports.", confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };

  if (!isNew && detail.isPending) return <LoadingView />;
  if (!isNew && !p) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  return (
    <Page
      area="places"
      title={isNew ? "Add a place 📍" : "Edit place ✏️"}
      subtitle={p ? `${p.viewCount} views · ${p.saveCount} saves${p.submitterSnapshot ? ` · submitted by ${p.submitterSnapshot}` : ""}` : "Admin-added places go live straight away."}
      back
      onBack={() => void leave()}
      action={p?.status === "APPROVED" ? { label: "View", icon: "open-in-new", onPress: () => openOnWeb(`/places/${p.slug}`) } : undefined}
      footer={
        <StickyBar status={blocker ?? (dirty ? "Ready to save ✨" : "No changes yet")} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? "Add place" : "Save changes"}
            loadingTitle="Saving…"
            loading={create.isPending || update.isPending}
            disabled={!!blocker || !dirty}
            gradient={[a.strong, a.deep]}
            onPress={() => (isNew ? create.mutate(body) : update.mutate(body))}
          />
        </StickyBar>
      }
    >
      {p?.status === "PENDING" ? (
        <Card color={statusColors.warning} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon name="hourglass-top" size={20} color={statusColors.warning} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              Waiting for review
            </AppText>
          </View>
          <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
            <Button title="Approve" icon="check" color={statusColors.success} loading={review.isPending} onPress={() => review.mutate({ action: "approve" })} />
            <Button title="Reject" icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} />
          </View>
        </Card>
      ) : null}
      {p?.reviewNote ? (
        <Card color={statusColors.neutral} tinted>
          <AppText variant="label">Review note</AppText>
          <AppText tone="muted">{p.reviewNote}</AppText>
        </Card>
      ) : null}

      <FormSection step={1} title="The basics" color={a.strong}>
        <TitleInput label="Name" placeholder="Place name" value={f.name} onChangeText={(t) => set("name", t)} maxLength={200} color={a.color} />
        <LedeInput label="Summary" placeholder="One line about what they offer" value={f.summary} onChangeText={(t) => set("summary", t)} maxLength={400} color={a.color} />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <SelectField label="Type" value={f.type} options={PLACE_TYPES} onChange={(v) => set("type", v)} />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <SelectField<AdminContent.AdminPlaceStatus>
              label="Status"
              value={f.status}
              options={[
                { value: "APPROVED", label: "Approved (live)" },
                { value: "PENDING", label: "Pending review" },
                { value: "REJECTED", label: "Rejected" },
                { value: "CLOSED", label: "Closed" },
              ]}
              onChange={(v) => set("status", v)}
            />
          </View>
        </View>
        <Checkbox checked={f.isDonor} onChange={(c) => set("isDonor", c)} label="🎁 This business donates (shown first, with a donor badge)" />
        <TextField label="About" value={f.about} onChangeText={(t) => set("about", t)} multiline placeholder="Longer description (Markdown)" style={{ minHeight: 140, textAlignVertical: "top", paddingVertical: spacing.md }} />
        <TextField label="What they need" value={f.needs} onChangeText={(t) => set("needs", t)} multiline placeholder="Volunteers, tinned food, blankets…" />
      </FormSection>

      <FormSection step={2} title="Where" color={a.strong}>
        <TextField label="Address" value={f.addressLine} onChangeText={(t) => set("addressLine", t)} leading={<Icon name="place" size={20} />} />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 2, minWidth: 180 }}>
            <TextField label="City" value={f.city} onChangeText={(t) => set("city", t)} />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label="Postcode" value={f.postcode} onChangeText={(t) => set("postcode", t)} autoCapitalize="characters" />
          </View>
        </View>
        <SelectField
          label="Country"
          value={f.countryId}
          options={(countries.data ?? []).map((x) => ({ value: x.id, label: x.name, emoji: x.emojiFlag }))}
          onChange={(v) => {
            set("countryId", v);
            set("stateId", "");
          }}
          onClear={() => {
            set("countryId", "");
            set("stateId", "");
          }}
          clearLabel="Not set"
          placeholder="Not set"
          searchable
        />
        {states.data?.items.length ? (
          <SelectField
            label="State / region"
            value={f.stateId}
            options={states.data.items.map((s) => ({ value: s.id, label: s.name }))}
            onChange={(v) => set("stateId", v)}
            onClear={() => set("stateId", "")}
            clearLabel="Not set"
            placeholder="Not set"
            searchable
          />
        ) : null}
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField label="Latitude" value={f.latitude} onChangeText={(t) => set("latitude", t)} keyboardType="numbers-and-punctuation" placeholder="Auto" />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField label="Longitude" value={f.longitude} onChangeText={(t) => set("longitude", t)} keyboardType="numbers-and-punctuation" placeholder="Auto" />
          </View>
        </View>
        {p ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" tone={p.geocodeError ? "danger" : "muted"}>
              {p.geocodeError ? `Map lookup failed: ${p.geocodeError}` : p.geocodedAt ? `Placed on the map ${readableDateTime(p.geocodedAt)}` : "Not looked up on the map yet."}
            </AppText>
            <Button title="Find on map again" icon="my-location" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={geocode.isPending} onPress={() => geocode.mutate(undefined)} style={{ alignSelf: "flex-start" }} />
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            Leave coordinates empty and the server looks the address up.
          </AppText>
        )}
      </FormSection>

      <FormSection step={3} title="Contact" color={a.strong}>
        <TextField label="Phone" value={f.phone} onChangeText={(t) => set("phone", t)} keyboardType="phone-pad" leading={<Icon name="phone" size={20} />} />
        <TextField label="Email" value={f.email} onChangeText={(t) => set("email", t)} keyboardType="email-address" autoCapitalize="none" leading={<Icon name="mail-outline" size={20} />} />
        <TextField label="Website" value={f.website} onChangeText={(t) => set("website", t)} keyboardType="url" autoCapitalize="none" placeholder="https://…" leading={<Icon name="language" size={20} />} />
      </FormSection>

      <FormSection step={4} title="Opening hours" color={a.strong}>
        <HoursField value={f.hours} onChange={(h) => set("hours", h)} color={a.color} />
      </FormSection>

      <FormSection step={5} title="Photos" color={a.strong}>
        <ImageField label="Cover photo" value={f.coverUrl} onChange={(u) => set("coverUrl", u)} category="places" color={a.color} />
        <GalleryField value={f.photos} onChange={(x) => set("photos", x)} category="places" color={a.color} max={10} />
      </FormSection>

      {!isNew && canDelete ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">Danger zone ⚠️</AppText>
          <AppText variant="caption" tone="muted">
            Only an owner or admin can delete places.
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Delete place" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
