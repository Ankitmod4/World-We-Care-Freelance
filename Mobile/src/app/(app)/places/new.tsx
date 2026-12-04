import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, HoursField, ImageField, type GalleryImage } from "@/features/admin";
import { CountryPicker, useCountries } from "@/features/auth";
import {
  canOpenSettings,
  DAY_NAMES,
  isValidTime,
  LocationNotice,
  openLocationSettings,
  placesApi,
  placesKeys,
  reverseGeocode,
  tidyTime,
  useDeviceLocation,
  usePlaceTypeInfo,
  useStates,
} from "@/features/places";
import { EditGate, useChanged, type Editing } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { IconBadge, AppText, Button, Card, FormSection, GradientButton, Page, SelectField, StickyBar, TextField, toast } from "@/ui";
import type { AdminContent, PlacesMoney as PM } from "@/types/api-types";

/** Server cut-offs (places-admin.ts normalise) — the form stops at the same lengths. */
const MAX = { name: 200, summary: 400, about: 20000, address: 300, city: 120, postcode: 30, phone: 40, email: 200, website: 500, needs: 4000 } as const;
/** The web allows 6 photos: the first is the cover, the rest the gallery. */
const PHOTOS_MAX = 6;

const orNull = (s: string) => s.trim() || null;

/** HoursField rows → API rows; returns the first problem, if any (a row that isn't closed needs both times). */
function checkHours(rows: AdminContent.AdminPlaceHour[], t: TFunction): { hours: PM.PlaceOpeningHour[]; error: string | null } {
  const hours: PM.PlaceOpeningHour[] = [];
  for (const r of rows) {
    if (r.closed) {
      hours.push({ day: r.day, closed: true });
      continue;
    }
    if (!isValidTime(r.opens) || !isValidTime(r.closes)) {
      const day = DAY_NAMES[r.day];
      return {
        hours,
        error: t("mobile.places.hoursRowError", "{day}: add both times as HH:MM, or tick “Closed all day”.", { day: day ? t.msg(day) : t("mobile.places.aDay", "A day") }),
      };
    }
    hours.push({ day: r.day, opens: tidyTime(r.opens), closes: tidyTime(r.closes) });
  }
  return { hours, error: null };
}

function Success({ name, onAnother }: { name: string; onAnother: () => void }) {
  const { spacing } = useTheme();
  const a = useArea("places");
  const t = useT();
  return (
    <Page
      area="places"
      title={t("mobile.places.sentTitle", "Sent for review")}
      subtitle={t("mobile.places.sentSubtitle", "Thank you for helping people find support.")}
      back
      onBack={() => router.replace("/places")}
    >
      <Card color={a.color} tinted padding={spacing.xl}>
        <View style={{ alignItems: "center" }}>
          <IconBadge emoji="📍" color={a.color} size={88} />
        </View>
        <AppText variant="section" align="center">
          {t("mobile.places.sentThanks", "Thanks for adding {name}!", { name })}
        </AppText>
        <AppText tone="muted" align="center">
          {t("mobile.places.sentMessage", "A moderator will check the details and put it on the directory. We'll send you a notification when it's live.")}
        </AppText>
      </Card>
      <GradientButton title={t("mobile.places.backToPlaces", "Back to places")} icon="place" gradient={[a.strong, a.deep]} onPress={() => router.replace("/places")} />
      <Button title={t("mobile.places.addAnother", "Add another place")} icon="add-location-alt" variant="tonal" color={a.color} textColor={a.text} onPress={onAnother} />
    </Page>
  );
}

function PlaceForm({ edit }: { edit: Editing<PM.SubmitPlaceRequest> | null }) {
  const was = edit?.values;
  const { spacing } = useTheme();
  const a = useArea("places");
  const t = useT();
  const qc = useQueryClient();
  const info = usePlaceTypeInfo("");

  const [type, setType] = useState<PM.PlaceType | "">(was?.type ?? "");
  const [name, setName] = useState(was?.name ?? "");
  const [summary, setSummary] = useState(was?.summary ?? "");
  const [about, setAbout] = useState(was?.about ?? "");
  const [addressLine, setAddressLine] = useState(was?.addressLine ?? "");
  const [city, setCity] = useState(was?.city ?? "");
  const [postcode, setPostcode] = useState(was?.postcode ?? "");
  const [countryId, setCountryId] = useState(was?.countryId ?? "");
  const [stateId, setStateId] = useState(was?.stateId ?? "");
  const [phone, setPhone] = useState(was?.phone ?? "");
  const [email, setEmail] = useState(was?.email ?? "");
  const [website, setWebsite] = useState(was?.website ?? "");
  const [needs, setNeeds] = useState(was?.needs ?? "");
  const [hours, setHours] = useState<AdminContent.AdminPlaceHour[]>(was?.hours ?? []);
  const [coverUrl, setCoverUrl] = useState<string | null>(was?.coverUrl ?? null);
  const [photos, setPhotos] = useState<GalleryImage[]>(was?.photos ?? []);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const states = useStates(countryId);
  const stateOptions = states.data ?? [];
  const countries = useCountries();
  const loc = useDeviceLocation();
  const [filling, setFilling] = useState(false);
  /** Region name from the reverse geocoder, matched once that country's regions load. */
  const [pendingRegion, setPendingRegion] = useState("");

  useEffect(() => {
    if (!pendingRegion || !states.data) return;
    const r = pendingRegion.toLowerCase();
    const hit = states.data.find((x) => x.name.toLowerCase() === r || (x.code ?? "").toLowerCase() === r);
    if (hit) setStateId(hit.id);
    setPendingRegion("");
  }, [pendingRegion, states.data]);

  /**
   * "Use my current location": fills the address fields from where the member
   * is standing. Members can't send coordinates (the server ignores them and
   * geocodes the address), so the address is what carries the location.
   */
  const fillFromLocation = async () => {
    if (filling) return;
    setFilling(true);
    try {
      const pos = await loc.locate(true);
      if (!pos) return; // refused / no fix: the notice below explains
      const found = await reverseGeocode(pos);
      if (!found || !(found.addressLine || found.city || found.postcode)) {
        toast(t("mobile.places.noAddressHere", "We couldn't find an address here — please type it in."), "error");
        return;
      }
      if (found.addressLine) setAddressLine(found.addressLine.slice(0, MAX.address));
      if (found.city) setCity(found.city.slice(0, MAX.city));
      if (found.postcode) setPostcode(found.postcode.slice(0, MAX.postcode));
      const country = found.countryCode ? countries.data?.find((c) => c.code.toUpperCase() === found.countryCode) : undefined;
      if (country) {
        if (country.id !== countryId) {
          setCountryId(country.id);
          setStateId("");
        }
        setPendingRegion(found.region);
      }
      toast(t("mobile.places.addressFilled", "Address filled in from your location — please check it"), "success");
    } finally {
      setFilling(false);
    }
  };

  const dirty = useChanged([type, name, summary, about, addressLine, city, postcode, countryId, phone, email, website, needs, hours, coverUrl, photos]);
  const web = website.trim();
  const websiteError = web && !/^https?:\/\//i.test(web) ? t("mobile.places.websiteInvalid", "The website must start with http:// or https://") : undefined;
  const emailError = email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? t("mobile.places.emailInvalid", "That doesn't look like an email address.") : undefined;
  const hoursCheck = checkHours(hours, t);

  const blocker = !type
    ? t("mobile.places.chooseType", "Choose what kind of place it is.")
    : !name.trim()
      ? t("mobile.places.nameRequired", "Name is required")
      : websiteError
        ? websiteError
        : emailError
          ? t("mobile.places.emailBlocker", "Email: {error}", { error: emailError })
          : hoursCheck.error
            ? t("mobile.places.hoursBlocker", "Hours — {error}", { error: hoursCheck.error })
            : null;

  const submit = useMutation({
    mutationFn: (b: PM.SubmitPlaceRequest) => placesApi.submit(b),
    onSuccess: (r) => {
      if (edit) return edit.saved();
      void qc.invalidateQueries({ queryKey: placesKeys.all });
      toast(t("mobile.places.sentTitle", "Sent for review"), "success");
      // Pending places aren't on the directory yet, so don't open its page (spec).
      setSent(r.name);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const send = () => {
    if (blocker) return;
    setServerError(null);
    const gallery = photos.filter((p) => p.url).map((p) => ({ url: p.url, alt: p.alt?.trim() || null }));
    submit.mutate({
      editId: edit?.id,
      name: name.trim().slice(0, MAX.name),
      type: type || "OTHER",
      summary: orNull(summary),
      about: orNull(about),
      addressLine: orNull(addressLine),
      city: orNull(city),
      postcode: orNull(postcode),
      countryId: countryId || null,
      stateId: stateId || null,
      phone: orNull(phone),
      email: orNull(email),
      website: web || null,
      hours: hoursCheck.hours.length ? hoursCheck.hours : null,
      needs: orNull(needs),
      coverUrl,
      photos: gallery.length ? gallery : null,
    });
  };

  const reset = () => {
    setType("");
    setName("");
    setSummary("");
    setAbout("");
    setAddressLine("");
    setCity("");
    setPostcode("");
    setCountryId("");
    setStateId("");
    setPhone("");
    setEmail("");
    setWebsite("");
    setNeeds("");
    setHours([]);
    setCoverUrl(null);
    setPhotos([]);
    setServerError(null);
    setSent(null);
    submit.reset();
  };

  const leave = async () => {
    if (
      dirty &&
      !(await confirmAction({
        title: t("mobile.places.discardTitle", "Discard this place?"),
        message: t("mobile.places.discardMessage", "What you've filled in will be lost."),
        confirmText: t("mobile.places.discard", "Discard"),
        destructive: true,
      }))
    )
      return;
    if (router.canGoBack()) router.back();
    else router.replace("/places");
  };

  if (sent) return <Success name={sent} onAnother={reset} />;

  return (
    <Page
      area="places"
      title={edit?.title ?? t("mobile.places.addTitle", "Add a place")}
      subtitle={edit?.subtitle ?? t("mobile.places.addSubtitle", "Know somewhere that helps? Share it. A moderator checks every listing before it goes on the map.")}
      back
      onBack={() => void leave()}
      footer={
        <StickyBar
          status={serverError ?? blocker ?? t("mobile.places.readyToSend", "Ready to send for review")}
          statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}
        >
          <GradientButton
            title={edit?.button ?? t("mobile.places.sendForReview", "Send for review")}
            icon="send"
            loading={submit.isPending}
            loadingTitle={t("mobile.places.sendingGeocoding", "Sending… (finding it on the map)")}
            disabled={!!blocker}
            gradient={[a.strong, a.deep]}
            onPress={send}
          />
        </StickyBar>
      }
    >
      <FormSection step={1} title={t("mobile.places.stepBasics", "The basics")} color={a.strong}>
        <SelectField
          label={t("mobile.places.typeLabel", "What kind of place?")}
          value={type}
          options={info.tiles.map((x) => ({ value: x.value, label: x.label, emoji: x.emoji, hint: x.blurb }))}
          onChange={setType}
          placeholder={t("mobile.places.typePlaceholder", "Choose a type")}
        />
        <TextField label={t("mobile.places.nameLabel", "Name")} value={name} onChangeText={setName} maxLength={MAX.name} placeholder={t("mobile.places.namePlaceholder", "e.g. St Anne's Food Bank")} autoCapitalize="words" />
        <TextField
          label={t("mobile.places.summaryLabel", "Short summary (optional)")}
          value={summary}
          onChangeText={setSummary}
          maxLength={MAX.summary}
          placeholder={t("mobile.places.summaryPlaceholder", "e.g. Food parcels on Tuesdays")}
          hint={t("mobile.places.charCount", "{used}/{max}", { used: t.number(summary.length), max: t.number(MAX.summary) })}
        />
        <TextField
          label={t("mobile.places.aboutLabel", "About (optional)")}
          value={about}
          onChangeText={setAbout}
          maxLength={MAX.about}
          multiline
          placeholder={t("mobile.places.aboutPlaceholder", "Who it's for, how to get help, what to bring…")}
          hint={t("mobile.places.aboutHint", "Markdown works: **bold**, lists, links.")}
          style={{ minHeight: 120, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={2} title={t("mobile.places.stepWhere", "Where is it?")} hint={t("mobile.places.stepWhereHint", "We use the address to put a pin on the map.")} color={a.strong}>
        <Button
          title={filling ? t("mobile.places.findingAddress", "Finding your address…") : t("mobile.places.useCurrentLocation", "Use my current location")}
          icon="my-location"
          variant="tonal"
          color={a.color}
          textColor={a.text}
          loading={filling}
          loadingTitle={t("mobile.places.findingAddress", "Finding your address…")}
          onPress={() => void fillFromLocation()}
          accessibilityLabel={t("mobile.places.useCurrentLocationA11y", "Use my current location to fill in the address")}
        />
        <AppText variant="caption" tone="muted">
          {t("mobile.places.useCurrentLocationHint", "Standing at the place? We'll fill in the address for you to check. Only the address is sent.")}
        </AppText>
        {loc.message && !filling ? (
          <LocationNotice message={loc.message} settings={!loc.canAskAgain && canOpenSettings} onSettings={openLocationSettings} onRetry={() => void fillFromLocation()} onDismiss={loc.dismiss} />
        ) : null}
        <TextField label={t("mobile.places.addressLabel", "Address")} value={addressLine} onChangeText={setAddressLine} maxLength={MAX.address} placeholder={t("mobile.places.addressPlaceholder", "12 Main Street")} autoComplete="street-address" />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 2, minWidth: 160 }}>
            <TextField label={t("mobile.places.townLabel", "Town or city")} value={city} onChangeText={setCity} maxLength={MAX.city} placeholder={t("mobile.places.townExample", "Cork")} autoCapitalize="words" />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label={t("mobile.places.postcodeLabel", "Postcode")} value={postcode} onChangeText={setPostcode} maxLength={MAX.postcode} placeholder="T12 X1Y2" autoCapitalize="characters" autoComplete="postal-code" />
          </View>
        </View>
        <CountryPicker
          value={countryId}
          onChange={(id) => {
            setCountryId(id);
            setStateId("");
          }}
        />
        {countryId && stateOptions.length ? (
          <SelectField
            label={t("mobile.places.regionOptional", "Region (optional)")}
            value={stateId}
            options={stateOptions.map((s) => ({ value: s.id, label: s.name }))}
            onChange={setStateId}
            onClear={() => setStateId("")}
            clearLabel={t("mobile.places.noRegion", "No region")}
            placeholder={t("mobile.places.chooseRegion", "Choose a region")}
            searchable={stateOptions.length > 12}
          />
        ) : null}
      </FormSection>

      <FormSection step={3} title={t("mobile.places.stepContact", "How to reach them")} hint={t("mobile.places.stepContactHint", "All optional — add what you know.")} color={a.strong}>
        <TextField label={t("mobile.places.phoneLabel", "Phone")} value={phone} onChangeText={setPhone} maxLength={MAX.phone} keyboardType="phone-pad" placeholder="+353 21 000 0000" autoComplete="tel" />
        <TextField label={t("mobile.places.email", "Email")} value={email} onChangeText={setEmail} maxLength={MAX.email} keyboardType="email-address" autoCapitalize="none" placeholder="hello@example.org" error={emailError} />
        <TextField label={t("mobile.places.website", "Website")} value={website} onChangeText={setWebsite} maxLength={MAX.website} keyboardType="url" autoCapitalize="none" placeholder="https://example.org" error={websiteError} />
        <TextField
          label={t("mobile.places.needsFieldLabel", "What they need (optional)")}
          value={needs}
          onChangeText={setNeeds}
          maxLength={MAX.needs}
          multiline
          placeholder={t("mobile.places.needsPlaceholder", "e.g. Tinned fish, nappies, volunteers on Saturdays")}
          style={{ minHeight: 88, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection
        step={4}
        title={t("mobile.places.stepHours", "Opening hours")}
        hint={t("mobile.places.stepHoursHint", "Add the days you know. Use 24-hour time, e.g. 09:00 and 17:30.")}
        color={a.strong}
      >
        <HoursField value={hours} onChange={setHours} color={a.color} />
        {hoursCheck.error ? (
          <AppText variant="caption" tone="danger">
            {hoursCheck.error}
          </AppText>
        ) : null}
      </FormSection>

      <FormSection
        step={5}
        title={t("mobile.places.stepPhotos", "Photos")}
        hint={t("mobile.places.stepPhotosHint", "Up to {max}. The first is the cover.", { max: t.number(PHOTOS_MAX) })}
        color={a.strong}
      >
        <ImageField
          label={t("mobile.places.coverPhoto", "Cover photo")}
          value={coverUrl}
          onChange={setCoverUrl}
          color={a.color}
          hint={t("mobile.places.coverPhotoHint", "A photo of the front door helps people find it.")}
        />
        <GalleryField value={photos} onChange={setPhotos} color={a.color} max={PHOTOS_MAX - 1} />
      </FormSection>
    </Page>
  );
}

export default function PlaceScreen() {
  return <EditGate<PM.SubmitPlaceRequest> kind="place" area="places">{(edit) => <PlaceForm edit={edit} />}</EditGate>;
}
