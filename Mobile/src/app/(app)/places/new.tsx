import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, HoursField, ImageField, type GalleryImage } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { isValidTime, placesApi, placesKeys, tidyTime, usePlaceTypeInfo, useStates } from "@/features/places";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, Card, FormSection, GradientButton, Page, SelectField, StickyBar, TextField, toast } from "@/ui";
import type { AdminContent, PlacesMoney as PM } from "@/types/api-types";

/** Server cut-offs (places-admin.ts normalise) — the form stops at the same lengths. */
const MAX = { name: 200, summary: 400, about: 20000, address: 300, city: 120, postcode: 30, phone: 40, email: 200, website: 500, needs: 4000 } as const;
/** The web allows 6 photos: the first is the cover, the rest the gallery. */
const PHOTOS_MAX = 6;

const DAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const orNull = (s: string) => s.trim() || null;

/** HoursField rows → API rows; returns the first problem, if any (a row that isn't closed needs both times). */
function checkHours(rows: AdminContent.AdminPlaceHour[]): { hours: PM.PlaceOpeningHour[]; error: string | null } {
  const hours: PM.PlaceOpeningHour[] = [];
  for (const r of rows) {
    if (r.closed) {
      hours.push({ day: r.day, closed: true });
      continue;
    }
    if (!isValidTime(r.opens) || !isValidTime(r.closes)) return { hours, error: `${DAY[r.day] ?? "A day"}: add both times as HH:MM, or tick “Closed all day”.` };
    hours.push({ day: r.day, opens: tidyTime(r.opens), closes: tidyTime(r.closes) });
  }
  return { hours, error: null };
}

function Success({ name, onAnother }: { name: string; onAnother: () => void }) {
  const { spacing } = useTheme();
  const a = useArea("places");
  return (
    <Page area="places" title="Sent for review 🎉" subtitle="Thank you for helping people find support." back onBack={() => router.replace("/places")}>
      <Card color={a.color} tinted padding={spacing.xl}>
        <AppText style={{ fontSize: 48, lineHeight: 58, textAlign: "center" }} accessibilityElementsHidden importantForAccessibility="no">
          📍💚
        </AppText>
        <AppText variant="section" align="center">
          Thanks for adding {name}!
        </AppText>
        <AppText tone="muted" align="center">
          A moderator will check the details and put it on the directory. We'll send you a notification when it's live.
        </AppText>
      </Card>
      <GradientButton title="Back to places" icon="place" gradient={[a.strong, a.deep]} onPress={() => router.replace("/places")} />
      <Button title="Add another place" icon="add-location-alt" variant="tonal" color={a.color} textColor={a.text} onPress={onAnother} />
    </Page>
  );
}

export default function AddPlaceScreen() {
  const { spacing } = useTheme();
  const a = useArea("places");
  const qc = useQueryClient();
  const info = usePlaceTypeInfo("");

  const [type, setType] = useState<PM.PlaceType | "">("");
  const [name, setName] = useState("");
  const [summary, setSummary] = useState("");
  const [about, setAbout] = useState("");
  const [addressLine, setAddressLine] = useState("");
  const [city, setCity] = useState("");
  const [postcode, setPostcode] = useState("");
  const [countryId, setCountryId] = useState("");
  const [stateId, setStateId] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [website, setWebsite] = useState("");
  const [needs, setNeeds] = useState("");
  const [hours, setHours] = useState<AdminContent.AdminPlaceHour[]>([]);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [photos, setPhotos] = useState<GalleryImage[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);

  const states = useStates(countryId);
  const stateOptions = states.data ?? [];

  const dirty = !!(type || name || summary || about || addressLine || city || postcode || countryId || phone || email || website || needs || hours.length || coverUrl || photos.length);
  const web = website.trim();
  const websiteError = web && !/^https?:\/\//i.test(web) ? "The website must start with http:// or https://" : undefined;
  const emailError = email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ? "That doesn't look like an email address." : undefined;
  const hoursCheck = checkHours(hours);

  const blocker = !type
    ? "Choose what kind of place it is."
    : !name.trim()
      ? "Name is required"
      : websiteError
        ? websiteError
        : emailError
          ? `Email: ${emailError}`
          : hoursCheck.error
            ? `Hours — ${hoursCheck.error}`
            : null;

  const submit = useMutation({
    mutationFn: (b: PM.SubmitPlaceRequest) => placesApi.submit(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: placesKeys.all });
      toast("Sent for review 🎉", "success");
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
    if (dirty && !(await confirmAction({ title: "Discard this place?", message: "What you've filled in will be lost.", confirmText: "Discard", destructive: true }))) return;
    if (router.canGoBack()) router.back();
    else router.replace("/places");
  };

  if (sent) return <Success name={sent} onAnother={reset} />;

  return (
    <Page
      area="places"
      title="Add a place 📍"
      subtitle="Know somewhere that helps? Share it. A moderator checks every listing before it goes on the map."
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={serverError ?? blocker ?? "Ready to send for review ✨"} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton title="Send for review" icon="send" loading={submit.isPending} loadingTitle="Sending… (finding it on the map)" disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={send} />
        </StickyBar>
      }
    >
      <FormSection step={1} title="The basics" color={a.strong}>
        <SelectField
          label="What kind of place?"
          value={type}
          options={info.tiles.map((t) => ({ value: t.value, label: t.label, emoji: t.emoji, hint: t.blurb }))}
          onChange={setType}
          placeholder="Choose a type"
        />
        <TextField label="Name" value={name} onChangeText={setName} maxLength={MAX.name} placeholder="e.g. St Anne's Food Bank" autoCapitalize="words" />
        <TextField label="Short summary (optional)" value={summary} onChangeText={setSummary} maxLength={MAX.summary} placeholder="e.g. Food parcels on Tuesdays and Thursdays" hint={`${summary.length}/${MAX.summary}`} />
        <TextField
          label="About (optional)"
          value={about}
          onChangeText={setAbout}
          maxLength={MAX.about}
          multiline
          placeholder="Who it's for, how to get help, what to bring…"
          hint="Markdown works: **bold**, lists, links."
          style={{ minHeight: 120, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={2} title="Where is it?" hint="We use the address to put a pin on the map." color={a.strong}>
        <TextField label="Address" value={addressLine} onChangeText={setAddressLine} maxLength={MAX.address} placeholder="12 Main Street" autoComplete="street-address" />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 2, minWidth: 160 }}>
            <TextField label="Town or city" value={city} onChangeText={setCity} maxLength={MAX.city} placeholder="Cork" autoCapitalize="words" />
          </View>
          <View style={{ flex: 1, minWidth: 120 }}>
            <TextField label="Postcode" value={postcode} onChangeText={setPostcode} maxLength={MAX.postcode} placeholder="T12 X1Y2" autoCapitalize="characters" autoComplete="postal-code" />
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
          <SelectField label="Region (optional)" value={stateId} options={stateOptions.map((s) => ({ value: s.id, label: s.name }))} onChange={setStateId} onClear={() => setStateId("")} clearLabel="No region" placeholder="Choose a region" searchable={stateOptions.length > 12} />
        ) : null}
      </FormSection>

      <FormSection step={3} title="How to reach them" hint="All optional — add what you know." color={a.strong}>
        <TextField label="Phone" value={phone} onChangeText={setPhone} maxLength={MAX.phone} keyboardType="phone-pad" placeholder="+353 21 000 0000" autoComplete="tel" />
        <TextField label="Email" value={email} onChangeText={setEmail} maxLength={MAX.email} keyboardType="email-address" autoCapitalize="none" placeholder="hello@example.org" error={emailError} />
        <TextField label="Website" value={website} onChangeText={setWebsite} maxLength={MAX.website} keyboardType="url" autoCapitalize="none" placeholder="https://example.org" error={websiteError} />
        <TextField
          label="What they need (optional)"
          value={needs}
          onChangeText={setNeeds}
          maxLength={MAX.needs}
          multiline
          placeholder="e.g. Tinned fish, nappies, volunteers on Saturdays"
          style={{ minHeight: 88, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={4} title="Opening hours" hint="Add the days you know. Use 24-hour time, e.g. 09:00 and 17:30." color={a.strong}>
        <HoursField value={hours} onChange={setHours} color={a.color} />
        {hoursCheck.error ? (
          <AppText variant="caption" tone="danger">
            {hoursCheck.error}
          </AppText>
        ) : null}
      </FormSection>

      <FormSection step={5} title="Photos" hint={`Up to ${PHOTOS_MAX}. The first is the cover.`} color={a.strong}>
        <ImageField label="Cover photo" value={coverUrl} onChange={setCoverUrl} color={a.color} hint="A photo of the front door helps people find it." />
        <GalleryField value={photos} onChange={setPhotos} color={a.color} max={PHOTOS_MAX - 1} />
      </FormSection>
    </Page>
  );
}
