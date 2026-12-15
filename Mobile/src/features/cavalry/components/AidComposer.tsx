/**
 * Ask for help (Rescue) or report an incident (First Responders):
 * POST /api/user/cavalry/requests. With `editing`, change your own:
 * PATCH /api/user/cavalry/requests/[id], sending only what changed.
 *
 *  - First Responders: the emergency card comes first. We are not an emergency service.
 *  - Kind, title (5–160), description (20–5000), urgency, country and town.
 *  - Optional approximate location, rounded to about 1 km on the phone (and again on the server).
 *  - Volunteers / responders needed (0–500). Rescue: any member can offer when > 0.
 *    Incidents: only verified first responders can respond.
 *  - Optional photo (POST /api/user/upload) that needs the consent tick.
 *  - "Content warning" switch (may show injury, violence or death). A moderator's one stays on.
 *  - A banned word holds it for a moderator: the item comes back PENDING and we say so.
 *
 * `volunteerCall` (Rescue's "Post a volunteer opportunity") is the same request
 * underneath, worded for someone organising help rather than needing it:
 * "How many volunteers?" moves up under the description and can't go below 1.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, usePreventRemove, type Href } from "expo-router";
import { ImageField } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, Checkbox, Chip, ContentWarningField, GroupHeading, Icon, IconButton, Page, SegmentedControl, TextField, toast, useCardLook } from "@/ui";
import type { Cavalry as Cv, MessagingLive as L } from "@/types/api-types";
import { FALLBACK_EMERGENCY, useCavalryHub, useCreateAidRequest, useUpdateAidRequest } from "../api";
import { AID_LIMITS, kindsFor, REQUEST_SECTION, URGENCIES, type AidKind } from "../labels";
import { approximateLocation, openAppSettings } from "../location";
import { EmergencyCard } from "./EmergencyCard";
import { Tinted } from "./Notices";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/cavalry/requests" as Href));

/** Opens the composer to change your own request. */
export const editAidRequest = (id: string) => router.push({ pathname: "/cavalry/requests/new", params: { id } } as Href);

type Coords = { lat: number; lng: number } | null;

export function AidComposer({
  section: initialSection,
  editing,
  initialKind,
  volunteerCall = false,
}: {
  section: L.CavalrySection;
  editing?: Cv.AidRequestDetail;
  /** A new one's kind, picked already (ignored unless it belongs to the section). */
  initialKind?: string;
  /** "Post a volunteer opportunity": starts out asking for 3 volunteers. */
  volunteerCall?: boolean;
}) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const hub = useCavalryHub();
  const section = editing?.section ?? initialSection;
  const words = REQUEST_SECTION[section];
  const kinds = kindsFor(section);
  const rescue = section === "RESCUE";
  /** A new volunteer opportunity (an edit is a request like any other). */
  const opportunity = volunteerCall && rescue && !editing;
  const minNeeded = opportunity ? 1 : 0;

  const [kind, setKind] = useState<AidKind | "">(
    editing?.kind ?? (initialKind && kindsFor(initialSection).some((k) => k.value === initialKind) ? (initialKind as AidKind) : ""),
  );
  const [title, setTitle] = useState(editing?.title ?? "");
  const [body, setBody] = useState(editing?.body ?? "");
  const [urgency, setUrgency] = useState<Cv.AidUrgency>(editing?.urgency ?? "MEDIUM");
  const [countryId, setCountryId] = useState(editing?.country?.id ?? "");
  const [city, setCity] = useState(editing?.city ?? "");
  const initialCoords: Coords = editing && editing.lat !== null && editing.lng !== null ? { lat: editing.lat, lng: editing.lng } : null;
  const [coords, setCoords] = useState<Coords>(initialCoords);
  const [locating, setLocating] = useState(false);
  const [locationNote, setLocationNote] = useState<{ text: string; settings: boolean } | null>(null);
  const [needed, setNeeded] = useState(editing?.volunteersNeeded ?? (volunteerCall ? 3 : 1));
  const [photoUrl, setPhotoUrl] = useState<string | null>(editing?.photoUrl ?? null);
  const [consent, setConsent] = useState(!!editing?.photoUrl && editing.photoConsent);
  const [sensitive, setSensitive] = useState(editing?.sensitive ?? false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const create = useCreateAidRequest();
  const update = useUpdateAidRequest(editing?.id ?? "");
  const busy = create.isPending || update.isPending;

  const tTitle = title.trim();
  const tBody = body.trim();
  const tCity = city.trim();
  const coordsChanged = (coords?.lat ?? null) !== (initialCoords?.lat ?? null) || (coords?.lng ?? null) !== (initialCoords?.lng ?? null);
  const photoChanged = photoUrl !== (editing?.photoUrl ?? null);
  const dirty = editing
    ? kind !== editing.kind ||
      title !== editing.title ||
      body !== editing.body ||
      urgency !== editing.urgency ||
      countryId !== (editing.country?.id ?? "") ||
      city !== (editing.city ?? "") ||
      coordsChanged ||
      needed !== editing.volunteersNeeded ||
      photoChanged ||
      sensitive !== editing.sensitive
    : !!(kind || title || body || city || countryId || coords || photoUrl);

  const blocker = !kind
    ? t("mobile.cavalry.req.needKind", "Choose what kind of help this is.")
    : tTitle.length < AID_LIMITS.titleMin
      ? t("mobile.cavalry.req.needTitle", "Give it a short title (at least {min} characters).", { min: t.number(AID_LIMITS.titleMin) })
      : tBody.length < AID_LIMITS.bodyMin
        ? t("mobile.cavalry.req.needBody", "Describe it in at least {min} characters.", { min: t.number(AID_LIMITS.bodyMin) })
        : photoUrl && !consent
          ? t("mobile.cavalry.req.needConsent", "Tick the consent box, or remove the photo.")
          : locating
            ? t("mobile.cavalry.req.waitLocation", "Finding your location…")
            : editing && !dirty
              ? t("mobile.cavalry.req.noChanges", "Nothing has changed yet.")
              : null;

  // Swipe-back, the Android back button and the header back all ask first.
  const disablePrevention = usePreventRemove(dirty && !done, ({ repeat }) => {
    void confirmAction({
      title: editing ? t("mobile.cavalry.req.discardEditTitle", "Discard your changes?") : t("mobile.cavalry.req.discardTitle", "Discard this?"),
      message: t("mobile.cavalry.req.discardMessage", "What you've written will be lost."),
      confirmText: t("mobile.cavalry.req.discard", "Discard"),
      destructive: true,
    }).then((ok) => {
      if (ok) repeat();
    });
  });

  const finish = (item: Cv.AidRequestDetail, message: string) => {
    setDone(true);
    disablePrevention();
    toast(message, "success");
    if (editing) leave();
    else router.replace({ pathname: "/cavalry/requests/[id]", params: { id: item.id } } as Href);
  };

  const locate = async () => {
    setLocating(true);
    setLocationNote(null);
    try {
      const r = await approximateLocation();
      if (r.ok) setCoords({ lat: r.lat, lng: r.lng });
      else if (r.message) setLocationNote({ text: r.message, settings: !!r.settings });
    } finally {
      setLocating(false);
    }
  };

  const submit = () => {
    if (blocker || busy) return;
    setServerError(null);
    const tt = getT();
    const onError = (err: unknown) => setServerError(errorMessage(err));
    if (editing) {
      const patch: Partial<Omit<Cv.AidRequestInput, "section">> = {
        ...(kind !== editing.kind ? { kind: kind as AidKind } : {}),
        ...(tTitle !== editing.title.trim() ? { title: tTitle } : {}),
        ...(tBody !== editing.body.trim() ? { body: tBody } : {}),
        ...(urgency !== editing.urgency ? { urgency } : {}),
        ...(countryId !== (editing.country?.id ?? "") ? { countryId: countryId || null } : {}),
        ...(tCity !== (editing.city ?? "") ? { city: tCity || null } : {}),
        ...(coordsChanged ? { lat: coords?.lat ?? null, lng: coords?.lng ?? null } : {}),
        ...(needed !== editing.volunteersNeeded ? { volunteersNeeded: needed } : {}),
        ...(photoChanged ? { photoUrl, photoConsent: photoUrl ? consent : false } : {}),
        ...(sensitive !== editing.sensitive ? { sensitive } : {}),
      };
      update.mutate(patch, {
        onSuccess: ({ item }) =>
          finish(
            item,
            item.status === "PENDING" && editing.status !== "PENDING"
              ? tt("mobile.cavalry.req.savedHeld", "Saved. It's hidden until a moderator has had a quick look.")
              : tt("mobile.cavalry.req.saved", "Changes saved."),
          ),
        onError,
      });
      return;
    }
    create.mutate(
      {
        section,
        kind: kind as AidKind,
        title: tTitle,
        body: tBody,
        urgency,
        ...(countryId ? { countryId } : {}),
        ...(tCity ? { city: tCity } : {}),
        ...(coords ? { lat: coords.lat, lng: coords.lng } : {}),
        ...(photoUrl ? { photoUrl, photoConsent: consent } : {}),
        volunteersNeeded: needed,
        ...(sensitive ? { sensitive: true } : {}),
      },
      {
        onSuccess: ({ item }) =>
          finish(
            item,
            item.status === "PENDING"
              ? tt("mobile.cavalry.req.postedPending", "Sent. It's waiting for a quick check by a moderator. Only you can see it until then.")
              : opportunity
                ? tt("mobile.cavalry.req.postedOpportunity", "Your opportunity is up. We'll tell you when someone offers to help.")
                : rescue
                ? tt("mobile.cavalry.req.postedRescue", "Your request is up. We'll tell you when someone offers to help.")
                : tt("mobile.cavalry.req.postedIncident", "Your report is up. Verified first responders can now see it."),
          ),
        onError,
      },
    );
  };

  const titleText = editing
    ? t.msg(words.editTitle)
    : opportunity
      ? t("mobile.cavalry.req.oppTitle", "Post a volunteer opportunity")
      : t.msg(words.newTitle);
  const neededLabel = opportunity ? t("mobile.cavalry.req.oppNeeded", "How many volunteers?") : t.msg(words.neededLabel);

  const neededBlock = (
      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={neededLabel} />
        <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm + 2, paddingHorizontal: spacing.lg - 2 }]}>
          <IconButton icon="remove" label={t("mobile.cavalry.req.fewer", "Fewer")} tone="glass" disabled={needed <= minNeeded} onPress={() => setNeeded((n) => Math.max(minNeeded, n - 1))} />
          <AppText
            align="center"
            style={{ flex: 1, fontSize: 22, lineHeight: 28, fontWeight: "700", fontVariant: ["tabular-nums"] }}
            accessibilityLabel={t("mobile.cavalry.req.neededA11y", "{label}: {count}", { label: neededLabel, count: t.number(needed) })}
          >
            {t.number(needed)}
          </AppText>
          <IconButton
            icon="add"
            label={t("mobile.cavalry.req.more", "More")}
            tone="glass"
            disabled={needed >= AID_LIMITS.volunteersNeededMax}
            onPress={() => setNeeded((n) => Math.min(AID_LIMITS.volunteersNeededMax, n + 1))}
          />
        </View>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {opportunity ? t("mobile.cavalry.req.oppNeededHint", "Members can offer until this many are accepted. You choose who comes.") : t.msg(words.neededHint)}
        </AppText>
      </View>
  );

  return (
    <Page area="live" title={titleText} back close onBack={leave}>
      {rescue ? null : <EmergencyCard emergency={editing?.emergency ?? hub.data?.emergency ?? FALLBACK_EMERGENCY} />}

      {rescue ? (
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19, marginTop: -spacing.xs }}>
          {opportunity
            ? t(
                "mobile.cavalry.req.oppIntro",
                "Organising help? Ask members to join you: a food drive, a shift at a shelter, an animal rescue, a clean-up. Any member can offer, and you choose who comes.",
              )
            : t("mobile.cavalry.req.rescueIntro", "Tell people nearby what you need. Any member can offer to help, and you choose whose offer to accept.")}
        </AppText>
      ) : (
        <Tinted tone="neutral" icon="info-outline" title={t("mobile.cavalry.req.incidentRuleTitle", "Who can respond")}>
          {t("mobile.cavalry.req.incidentRule", "Anyone can report an incident. Only verified first responders can respond to it.")}
        </Tinted>
      )}

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading
          label={
            opportunity
              ? t("mobile.cavalry.req.oppPickKind", "What will volunteers help with?")
              : rescue
                ? t("mobile.cavalry.req.pickKindRescue", "What do you need?")
                : t("mobile.cavalry.req.pickKindIncident", "What happened?")
          }
        />
        <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.cavalry.req.kind", "Kind")} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {kinds.map((k) => (
            <Chip key={k.value} label={t.msg(k.label)} emoji={k.emoji} active={kind === k.value} onPress={() => setKind(k.value)} />
          ))}
        </View>
      </View>

      <TextField
        label={t("mobile.cavalry.req.titleLabel", "Title")}
        value={title}
        onChangeText={(v) => setTitle(v.slice(0, AID_LIMITS.titleMax))}
        placeholder={
          opportunity
            ? t("mobile.cavalry.req.oppTitlePlaceholder", "e.g. Volunteers to serve at the soup kitchen on Saturday")
            : rescue
              ? t("mobile.cavalry.req.titlePlaceholderRescue", "e.g. Family of four needs food this week")
              : t("mobile.cavalry.req.titlePlaceholderIncident", "e.g. Flooding on the main road")
        }
        maxLength={AID_LIMITS.titleMax}
        returnKeyType="next"
      />
      <TextField
        label={t("mobile.cavalry.req.bodyLabel", "Description")}
        value={body}
        onChangeText={(v) => setBody(v.slice(0, AID_LIMITS.bodyMax))}
        multiline
        placeholder={
          opportunity
            ? t("mobile.cavalry.req.oppBodyPlaceholder", "What volunteers will do, the day and time, roughly where to meet, how long it takes, and anything to bring.")
            : rescue
            ? t("mobile.cavalry.req.bodyPlaceholderRescue", "What's needed, for whom, and by when. Helpers read this first.")
            : t("mobile.cavalry.req.bodyPlaceholderIncident", "What happened, when, and whether anyone is hurt or in danger.")
        }
        hint={`${t.number(body.length)} / ${t.number(AID_LIMITS.bodyMax)}`}
        style={{ minHeight: 120 }}
      />

      {opportunity ? neededBlock : null}

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.cavalry.req.urgencyLabel", "How urgent is it?")} />
        <SegmentedControl<Cv.AidUrgency>
          options={URGENCIES.map((u) => ({ value: u.value, label: t.msg(u.label) }))}
          value={urgency}
          onChange={setUrgency}
          color={URGENCIES.find((u) => u.value === urgency)?.color ?? gold}
          accessibilityLabel={t("mobile.cavalry.req.urgencyLabel", "How urgent is it?")}
        />
      </View>

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.cavalry.req.whereLabel", "Where")} />
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
          <Icon name="privacy-tip" size={18} color={colors.textMuted} />
          <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
            {t("mobile.cavalry.req.noAddress", "Don't give an exact address. A town or neighbourhood is enough; helpers can ask for details in a private message.")}
          </AppText>
        </View>
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? null : (
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.xs }}>
            {t("mobile.cavalry.req.countryDefault", "Leave it empty to use the country on your profile.")}
          </AppText>
        )}
        <TextField
          label={t("mobile.cavalry.req.cityLabel", "Town or area (optional)")}
          value={city}
          onChangeText={(v) => setCity(v.slice(0, AID_LIMITS.cityMax))}
          maxLength={AID_LIMITS.cityMax}
          placeholder={t("mobile.cavalry.req.cityPlaceholder", "e.g. Ikeja, Lagos")}
        />
        {coords ? (
          <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg - 2 }]}>
            <Icon name="my-location" size={20} color={gold} />
            <View style={{ flex: 1, gap: 2 }}>
              <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{t("mobile.cavalry.req.locationAdded", "Approximate location added")}</AppText>
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                {t("mobile.cavalry.req.locationRounded", "Rounded to about 1 km, so nobody can see your exact spot.")}
              </AppText>
            </View>
            <Button title={t("mobile.cavalry.req.remove", "Remove")} variant="ghost" size="sm" onPress={() => setCoords(null)} />
          </View>
        ) : (
          <Pressable
            onPress={() => void locate()}
            disabled={locating}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.cavalry.req.addLocationA11y", "Add my approximate location, optional")}
            style={({ pressed }) => [card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg - 2, opacity: pressed || locating ? 0.8 : 1 }]}
          >
            <Icon name="near-me" size={22} color={gold} />
            <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "600" }}>
              {locating ? t("mobile.cavalry.req.locating", "Finding your location…") : t("mobile.cavalry.req.addLocation", "Add my approximate location")}
            </AppText>
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {t("mobile.cavalry.req.optional", "Optional")}
            </AppText>
          </Pressable>
        )}
        {locationNote ? (
          <View style={{ gap: spacing.xs }}>
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }} accessibilityLiveRegion="polite">
              {locationNote.text}
            </AppText>
            {locationNote.settings ? (
              <Button title={t("mobile.cavalry.req.openSettings", "Open Settings")} variant="ghost" size="sm" onPress={openAppSettings} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} />
            ) : null}
          </View>
        ) : null}
      </View>

      {opportunity ? null : neededBlock}

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.cavalry.req.photoOptional", "Photo · optional")} />
        <ImageField
          label={t("mobile.cavalry.req.photo", "Photo")}
          value={photoUrl}
          onChange={(url) => {
            setPhotoUrl(url);
            if (!url) setConsent(false);
          }}
          color={gold}
          aspect={[4, 3]}
          hint={t("mobile.cavalry.req.photoHint", "JPEG, PNG, WebP or GIF up to 8 MB. Never show anyone who didn't agree to it.")}
        />
        {photoUrl ? (
          <Checkbox
            checked={consent}
            onChange={setConsent}
            label={t("mobile.cavalry.req.consent", "Everyone recognisable in this photo agreed to it being shared.")}
            error={!consent ? t("mobile.cavalry.req.consentNeeded", "Needed to share the photo.") : undefined}
          />
        ) : null}
      </View>

      <ContentWarningField value={sensitive} onChange={setSensitive} locked={editing?.sensitiveLocked} />

      <Button
        title={editing ? t("mobile.cavalry.req.save", "Save changes") : opportunity ? t("mobile.cavalry.req.oppPost", "Post opportunity") : rescue ? t("mobile.cavalry.req.postRescue", "Post help request") : t("mobile.cavalry.req.postIncident", "Report incident")}
        loading={busy}
        loadingTitle={editing ? t("mobile.cavalry.req.saving", "Saving…") : t("mobile.cavalry.req.posting", "Posting…")}
        disabled={!!blocker}
        onPress={submit}
      />
      <AppText
        align="center"
        style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.sm, color: serverError ? colors.danger : colors.textMuted }}
        accessibilityLiveRegion="polite"
      >
        {serverError ?? (blocker && dirty ? blocker : null) ?? t("mobile.cavalry.req.kindHint", "Be honest and specific. Reports go to our moderators.")}
      </AppText>
    </Page>
  );
}
