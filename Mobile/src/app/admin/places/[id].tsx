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
import { openInMaps, PlaceMiniMap } from "@/features/places";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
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
  const stText = useStatusColors().text;
  const t = useT();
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
  const baseline = loaded ?? EMPTY;
  const states = useAdminQuery(adminKey("states", f.countryId), () => geographyAdmin.states({ countryId: f.countryId }), !!f.countryId);

  const lat = f.latitude.trim() ? Number(f.latitude) : null;
  const lng = f.longitude.trim() ? Number(f.longitude) : null;
  // Coordinates are only sent when the admin typed them: sending the stored
  // pair back on every save would count as a manual pin and stop the server
  // re-geocoding an edited address (admin-content.md → Places).
  const coordsTouched = f.latitude.trim() !== baseline.latitude.trim() || f.longitude.trim() !== baseline.longitude.trim();
  const sendCoords = lat !== null && lng !== null && (isNew || coordsTouched);
  const badHours = f.hours.some((h) => !h.closed && ((h.opens && !TIME_RE.test(h.opens)) || (h.closes && !TIME_RE.test(h.closes))));
  const blocker = !f.name.trim()
    ? t("mobile.admin.placesNeedName", "Add the place's name.")
    : f.website.trim() && !/^https?:\/\//i.test(f.website.trim())
      ? t("mobile.admin.placesWebsiteInvalid", "The website must start with http:// or https://.")
      : (lat !== null && (Number.isNaN(lat) || lat < -90 || lat > 90)) || (lng !== null && (Number.isNaN(lng) || lng < -180 || lng > 180))
        ? t("mobile.admin.placesCoordsOutOfRange", "Coordinates are out of range.")
        : (lat === null) !== (lng === null)
          ? t("mobile.admin.placesCoordsBoth", "Enter both latitude and longitude, or leave both empty.")
          : lat === 0 && lng === 0
            ? t("mobile.admin.placesCoordsZero", "0, 0 isn't a real place. Leave both empty to look the address up.")
        : badHours
          ? t("mobile.admin.placesHoursFormat", "Opening hours: use HH:mm.")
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
    ...(sendCoords ? { latitude: lat, longitude: lng } : {}),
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
    success: t("mobile.admin.placesAdded", "Place added ✨"),
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/places/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminPlaceUpdateRequest) => placesAdmin.update(id, b), {
    success: t("mobile.admin.placesSaved", "Place saved ✨"),
    invalidate,
    onSuccess: markSaved,
  });
  const review = useAdminMutation((b: AdminContent.AdminPlaceReviewRequest) => placesAdmin.review(id, b), {
    success: (r) =>
      r.status === "APPROVED" ? t("mobile.admin.placesApprovedToast", "Approved — it's in the directory 🎉") : t("mobile.admin.placesRejectedToast", "Rejected. The member was told."),
    invalidate,
    onSuccess: (r) => {
      // Keep the form's status in step, or the next save would undo the review.
      const wasDirty = dirty;
      set("status", r.status);
      if (!wasDirty) markSaved();
    },
  });
  const geocode = useAdminMutation(() => placesAdmin.geocode(id), {
    onSuccess: (r) => {
      // The form loads once, so copy the new pin in — otherwise the next save
      // would send the old coordinates back as a manual pin.
      const wasDirty = dirty;
      set("latitude", r.latitude !== null ? String(r.latitude) : "");
      set("longitude", r.longitude !== null ? String(r.longitude) : "");
      if (!wasDirty) markSaved();
    },
    success: (r) =>
      r.ok && r.latitude !== null
        ? t("mobile.admin.placesGeocodeFound", "Found it: {lat}, {lng} 📍", { lat: r.latitude.toFixed(4), lng: r.longitude?.toFixed(4) ?? "" })
        : r.geocodeError
          ? t("mobile.admin.placesGeocodeFailedReason", "Couldn't place it on the map: {error}", { error: r.geocodeError })
          : t("mobile.admin.placesGeocodeFailed", "Couldn't place it on the map."),
    invalidate,
  });
  const remove = useAdminMutation(() => placesAdmin.remove(id), {
    success: t("mobile.admin.placesDeleted", "Place deleted."),
    invalidate,
    onSuccess: () => router.replace("/admin/places"),
  });

  const reject = async () => {
    const note = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.placesRejectTitle", "Why isn't it added?"),
      message: t("mobile.admin.placesRejectMessage", "The member who submitted it sees this."),
      confirmText: t("mobile.admin.placesReject", "Reject"),
      destructive: true,
    });
    if (note !== null) review.mutate({ action: "reject", note: note ? note.slice(0, 2000) : undefined });
  };
  const regeocode = async () => {
    if (
      p?.latitude != null &&
      !(await confirmAction({
        title: t("mobile.admin.placesRegeocodeTitle", "Look the address up again?"),
        message: t("mobile.admin.placesRegeocodeMessage", "If the lookup fails, the current pin is removed. You can always type coordinates by hand."),
        confirmText: t("mobile.admin.placesRegeocodeConfirm", "Look it up"),
      }))
    )
      return;
    geocode.mutate(undefined);
  };
  const del = async () => {
    if (await confirmAction({
        title: t("mobile.admin.placesDeleteConfirmTitle", "Delete this place?"),
        message: t("mobile.admin.placesDeleteConfirmMessage", "This permanently deletes the listing, its photos, saves and reports."),
        confirmText: t("mobile.admin.placesDelete", "Delete"),
        destructive: true,
      })) remove.mutate(undefined);
  };

  if (!isNew && detail.isPending) return <LoadingView />;
  if (!isNew && !p) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  return (
    <Page
      area="places"
      title={isNew ? t("mobile.admin.placesAddTitle", "Add a place 📍") : t("mobile.admin.placesEditTitle", "Edit place ✏️")}
      subtitle={
        p
          ? p.submitterSnapshot
            ? t("mobile.admin.placesEditSubtitleSubmitted", "{views} views · {saves} saves · submitted by {name}", { views: t.number(p.viewCount), saves: t.number(p.saveCount), name: p.submitterSnapshot })
            : t("mobile.admin.placesEditSubtitle", "{views} views · {saves} saves", { views: t.number(p.viewCount), saves: t.number(p.saveCount) })
          : t("mobile.admin.placesAddSubtitle", "Admin-added places go live straight away.")
      }
      back
      onBack={() => void leave()}
      action={p?.status === "APPROVED" ? { label: t("mobile.admin.placesView", "View"), icon: "open-in-new", onPress: () => openOnWeb(`/places/${p.slug}`) } : undefined}
      footer={
        <StickyBar
          status={blocker ?? (dirty ? t("mobile.admin.placesReadyToSave", "Ready to save ✨") : t("mobile.admin.placesNoChanges", "No changes yet"))} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? t("mobile.admin.placesAddPlace", "Add place") : t("mobile.admin.placesSaveChanges", "Save changes")}
            loadingTitle={t("mobile.admin.placesSavingLookup", "Saving… (finding it on the map)")}
            loading={create.isPending || update.isPending}
            disabled={!!blocker || !dirty}
            gradient={[a.strong, a.deep]}
            onPress={() => (isNew ? create.mutate(body) : update.mutate(body))}
          />
        </StickyBar>
      }
    >
      {p?.status === "PENDING" || p?.status === "REJECTED" ? (
        <Card color={p.status === "PENDING" ? statusColors.warning : statusColors.danger} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon name={p.status === "PENDING" ? "hourglass-top" : "block"} size={20} color={p.status === "PENDING" ? stText.warning : stText.danger} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              {p.status === "PENDING" ? t("mobile.admin.placesWaitingForReview", "Waiting for review") : t("mobile.admin.placesRejectedCard", "Rejected — not in the directory")}
            </AppText>
          </View>
          {p.submitterSnapshot ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.placesSubmittedBy", "Submitted by {name}", { name: p.submitterSnapshot })}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
            <Button title={t("mobile.admin.placesApprove", "Approve")} icon="check" color={statusColors.success} loading={review.isPending} onPress={() => review.mutate({ action: "approve" })} />
            {p.status === "PENDING" ? <Button title={t("mobile.admin.placesReject", "Reject")} icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} /> : null}
          </View>
        </Card>
      ) : null}
      {p?.reviewNote ? (
        <Card color={statusColors.neutral} tinted>
          <AppText variant="label">{t("mobile.admin.placesReviewNote", "Review note")}</AppText>
          <AppText tone="muted">{p.reviewNote}</AppText>
        </Card>
      ) : null}

      <FormSection step={1} title={t("mobile.admin.placesSectionBasics", "The basics")} color={a.strong}>
        <TitleInput
          label={t("mobile.admin.placesName", "Name")}
          placeholder={t("mobile.admin.placesNamePlaceholder", "Place name")} value={f.name} onChangeText={(v) => set("name", v)} maxLength={200} color={a.color} />
        <LedeInput
          label={t("mobile.admin.placesSummary", "Summary")}
          placeholder={t("mobile.admin.placesSummaryPlaceholder", "One line about what they offer")} value={f.summary} onChangeText={(v) => set("summary", v)} maxLength={400} color={a.color} />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <SelectField
              label={t("mobile.admin.placesType", "Type")}
              value={f.type}
              options={PLACE_TYPES.map((x) => ({ ...x, label: t.msg(x.label) }))}
              onChange={(v) => set("type", v)}
            />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <SelectField<AdminContent.AdminPlaceStatus>
              label={t("mobile.admin.placesStatus", "Status")}
              value={f.status}
              options={[
                { value: "APPROVED", label: t("mobile.admin.placesStatusApproved", "Approved (live)") },
                { value: "PENDING", label: t("mobile.admin.placesStatusPending", "Pending review") },
                { value: "REJECTED", label: t("mobile.admin.placesFilterRejected", "Rejected") },
                { value: "CLOSED", label: t("mobile.admin.placesFilterClosed", "Closed") },
              ]}
              onChange={(v) => set("status", v)}
              hint={
                p && p.status !== "APPROVED" && f.status === "APPROVED"
                  ? t("mobile.admin.placesUseApproveHint", "Use Approve above instead: it notifies the member and opens the place's chat room.")
                  : undefined
              }
            />
          </View>
        </View>
        <Checkbox checked={f.isDonor} onChange={(c) => set("isDonor", c)} label={t("mobile.admin.placesDonorCheckbox", "🎁 This business donates (shown first, with a donor badge)")} />
        <TextField
          label={t("mobile.admin.placesAbout", "About")}
          value={f.about}
          onChangeText={(v) => set("about", v)}
          multiline
          placeholder={t("mobile.admin.placesAboutPlaceholder", "Longer description (Markdown)")} maxLength={20000} style={{ minHeight: 140, textAlignVertical: "top", paddingVertical: spacing.md }} />
        <TextField
          label={t("mobile.admin.placesNeeds", "What they need")}
          value={f.needs}
          onChangeText={(v) => set("needs", v)}
          maxLength={4000}
          multiline
          placeholder={t("mobile.admin.placesNeedsPlaceholder", "Volunteers, tinned food, blankets…")}
        />
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.placesSectionWhere", "Where")} color={a.strong}>
        <TextField label={t("mobile.admin.placesAddress", "Address")} value={f.addressLine} onChangeText={(v) => set("addressLine", v)} maxLength={300} leading={<Icon name="place" size={20} />} />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 2, minWidth: 180 }}>
            <TextField label={t("mobile.admin.placesCity", "City")} value={f.city} onChangeText={(v) => set("city", v)} maxLength={120} />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label={t("mobile.admin.placesPostcode", "Postcode")} value={f.postcode} onChangeText={(v) => set("postcode", v)} autoCapitalize="characters" maxLength={30} />
          </View>
        </View>
        <SelectField
          label={t("mobile.admin.placesCountry", "Country")}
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
          clearLabel={t("mobile.admin.placesNotSet", "Not set")}
          placeholder={t("mobile.admin.placesNotSet", "Not set")}
          searchable
        />
        {states.data?.items.length ? (
          <SelectField
            label={t("mobile.admin.placesState", "State / region")}
            value={f.stateId}
            options={states.data.items.map((s) => ({ value: s.id, label: s.name }))}
            onChange={(v) => set("stateId", v)}
            onClear={() => set("stateId", "")}
            clearLabel={t("mobile.admin.placesNotSet", "Not set")}
            placeholder={t("mobile.admin.placesNotSet", "Not set")}
            searchable
          />
        ) : null}
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField
              label={t("mobile.admin.placesLatitude", "Latitude")}
              value={f.latitude}
              onChangeText={(v) => set("latitude", v)}
              keyboardType="numbers-and-punctuation"
              placeholder={t("mobile.admin.placesAuto", "Auto")}
            />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <TextField
              label={t("mobile.admin.placesLongitude", "Longitude")}
              value={f.longitude}
              onChangeText={(v) => set("longitude", v)}
              keyboardType="numbers-and-punctuation"
              placeholder={t("mobile.admin.placesAuto", "Auto")}
            />
          </View>
        </View>
        {lat !== null && lng !== null && !Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? (
          <PlaceMiniMap
            latitude={lat}
            longitude={lng}
            name={f.name || t("mobile.admin.placesThisPlace", "This place")}
            color={a.strong}
            onPress={() => void openInMaps({ latitude: lat, longitude: lng, name: f.name, addressLine: f.addressLine, city: f.city, postcode: f.postcode })}
          />
        ) : null}
        {p ? (
          <View style={{ gap: spacing.xs }}>
            <AppText variant="caption" tone={p.geocodeError ? "danger" : "muted"}>
              {p.geocodeError
                ? t("mobile.admin.placesGeocodeError", "Map lookup failed: {error}", { error: p.geocodeError })
                : p.geocodedAt
                  ? t("mobile.admin.placesGeocodedAt", "Placed on the map {date}", { date: readableDateTime(p.geocodedAt) })
                  : t("mobile.admin.placesNotGeocoded", "Not looked up on the map yet.")}
            </AppText>
            <Button
              title={t("mobile.admin.placesFindOnMap", "Find on map again")}
              icon="my-location" variant="tonal" size="sm" color={a.color} textColor={a.text} loading={geocode.isPending} onPress={() => void regeocode()} style={{ alignSelf: "flex-start" }} />
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.placesCoordsHint", "Leave coordinates empty and the server looks the address up.")}
          </AppText>
        )}
      </FormSection>

      <FormSection step={3} title={t("mobile.admin.placesSectionContact", "Contact")} color={a.strong}>
        <TextField label={t("mobile.admin.placesPhone", "Phone")} value={f.phone} onChangeText={(v) => set("phone", v)} keyboardType="phone-pad" maxLength={40} leading={<Icon name="phone" size={20} />} />
        <TextField
          label={t("mobile.admin.placesEmail", "Email")}
          value={f.email} onChangeText={(v) => set("email", v)} keyboardType="email-address" autoCapitalize="none" maxLength={200} leading={<Icon name="mail-outline" size={20} />} />
        <TextField
          label={t("mobile.admin.placesWebsite", "Website")}
          value={f.website} onChangeText={(v) => set("website", v)} keyboardType="url" autoCapitalize="none" maxLength={500} placeholder="https://…" leading={<Icon name="language" size={20} />} />
      </FormSection>

      <FormSection step={4} title={t("mobile.admin.placesSectionHours", "Opening hours")} color={a.strong}>
        <HoursField value={f.hours} onChange={(h) => set("hours", h)} color={a.color} />
      </FormSection>

      <FormSection step={5} title={t("mobile.admin.placesSectionPhotos", "Photos")} color={a.strong}>
        <ImageField label={t("mobile.admin.placesCoverPhoto", "Cover photo")} value={f.coverUrl} onChange={(u) => set("coverUrl", u)} category="places" color={a.color} />
        <GalleryField value={f.photos} onChange={(x) => set("photos", x)} category="places" color={a.color} max={10} />
      </FormSection>

      {!isNew && canDelete ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">{t("mobile.admin.placesDangerZone", "Danger zone ⚠️")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.placesDeleteOwnerOnly", "Only an owner or admin can delete places.")}
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.admin.placesDeletePlace", "Delete place")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
