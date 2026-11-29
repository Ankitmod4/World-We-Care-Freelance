import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, ImageField, type GalleryImage } from "@/features/admin";
import { CountryPicker, useSession } from "@/features/auth";
import { contentKeys, eventsApi, useEventCategories } from "@/features/content";
import { deviceTimeZone, isValidTimeZone, zonedInputToIso, zonedReadable } from "@/features/content/components/EventZone";
import { errorMessage, isApiError } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  FormSection,
  GradientButton,
  Icon,
  LedeInput,
  Page,
  SegmentedControl,
  SelectField,
  StickyBar,
  TextField,
  TitleInput,
} from "@/ui";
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

const orNull = (s: string) => (s.trim() ? s.trim() : null);

/** Client rules — the server's (content.md "Submit an event") plus a few stricter ones. */
function validate(f: Form, startsIso: string | null, endsIso: string | null): string | null {
  const online = f.mode === "online";
  const cap = f.capacity.trim() ? Number(f.capacity) : null;
  if (!f.title.trim()) return "Give your event a title.";
  if (f.title.trim().length > TITLE_MAX) return `Keep the title under ${TITLE_MAX} characters.`;
  if (f.summary.trim().length > SUMMARY_MAX) return `Keep the summary under ${SUMMARY_MAX} characters.`;
  if (!f.categoryId) return "Choose what kind of event this is.";
  if (!isValidTimeZone(f.timezone)) return "Timezone: use a name like Europe/London.";
  if (!f.startsAt.trim()) return "Add when it starts.";
  if (!startsIso) return "Start: use YYYY-MM-DD HH:mm.";
  if (new Date(startsIso).getTime() <= Date.now()) return "The start time has to be in the future.";
  if (f.endsAt.trim() && !endsIso) return "End: use YYYY-MM-DD HH:mm.";
  if (endsIso && endsIso <= startsIso) return "It has to end after it starts.";
  if (online && !f.joinUrl.trim()) return "Online events need a join link.";
  if (online && !/^https?:\/\/\S+\.\S+/i.test(f.joinUrl.trim())) return "The join link should start with https://";
  if (!online && !f.venueName.trim() && !f.addressLine.trim()) return "Add a venue or address, or mark the event as online.";
  if (cap !== null && (!Number.isInteger(cap) || cap <= 0)) return "Capacity must be a whole number above 0 (or leave it empty).";
  if (!f.description.trim()) return "Describe the event — what happens, who it's for.";
  return null;
}

function VerifyCard() {
  const { spacing } = useTheme();
  return (
    <Card color={statusColors.warning} tinted padding={spacing.lg}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name="mark-email-unread" size={24} color={statusColors.warning} />
        <AppText variant="cardTitle" style={{ flex: 1 }}>
          Verify your email first ✉️
        </AppText>
      </View>
      <AppText tone="muted">To keep the calendar safe, only members with a confirmed email can host events. It takes a minute — then come back and send it in.</AppText>
      <View style={{ flexDirection: "row" }}>
        <Button title="Verify my email" icon="mark-email-read" color={statusColors.warning} onPress={() => router.push("/verify-email")} accessibilityLabel="Verify my email" />
      </View>
    </Card>
  );
}

function Success({ title }: { title: string }) {
  const { spacing, radius } = useTheme();
  const a = useArea("events");
  return (
    <Page area="events" title="Sent for review 🎉" subtitle="Thanks for bringing people together." back onBack={() => router.back()}>
      <View
        style={{
          alignItems: "center",
          gap: spacing.md,
          paddingVertical: spacing.xxl,
          paddingHorizontal: spacing.xl,
          borderRadius: radius.xl,
          borderWidth: 1,
          borderColor: alpha(a.color, "55"),
          backgroundColor: alpha(a.color, "14"),
        }}
      >
        <AppText style={{ fontSize: 56, lineHeight: 66 }} accessibilityElementsHidden importantForAccessibility="no">
          🎉
        </AppText>
        <AppText variant="heading" align="center" accessibilityRole="header">
          “{title}” is with our moderators
        </AppText>
        <AppText tone="muted" align="center">
          We'll notify you as soon as it's approved — then it appears on the calendar with its own chat room. You can follow its status in My events.
        </AppText>
      </View>
      <View style={{ gap: spacing.sm }}>
        <GradientButton title="Go to My events" icon="confirmation-number" gradient={[a.strong, a.deep]} onPress={() => router.replace("/events/mine")} />
        <Button title="Back to events" variant="secondary" color={a.color} onPress={() => (router.canGoBack() ? router.back() : router.replace("/events"))} />
      </View>
    </Page>
  );
}

export default function SubmitEvent() {
  const { spacing } = useTheme();
  const a = useArea("events");
  const qc = useQueryClient();
  const cats = useEventCategories();
  const unverified = useSession((s) => s.status === "unverified" || (!!s.user && !s.user.emailVerifiedAt));
  const [f, setF] = useState<Form>(EMPTY);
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
  const startsIso = tzOk ? zonedInputToIso(f.startsAt, f.timezone) : null;
  const endsIso = tzOk && f.endsAt.trim() ? zonedInputToIso(f.endsAt, f.timezone) : null;
  const online = f.mode === "online";
  const blocker = validate(f, startsIso, endsIso);
  const showVerify = unverified || needsVerify;

  const submit = useMutation({
    mutationFn: (b: Content.CreateEventRequest) => eventsApi.create(b),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: contentKeys.events.mine });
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
    if (!touched || (await confirmAction({ title: "Discard your changes?", message: "Your event hasn't been sent yet.", confirmText: "Discard", destructive: true }))) {
      if (router.canGoBack()) router.back();
      else router.replace("/events");
    }
  };

  if (done) return <Success title={done} />;

  const status = showVerify ? "Verify your email to send events." : serverError ? serverError : touched ? (blocker ?? "Ready to send ✨") : "Fill in the steps — it goes to a moderator first.";
  const tone = serverError || (showVerify && touched) ? "danger" : !blocker ? "success" : touched ? "danger" : "muted";

  return (
    <Page
      area="events"
      title="Host an event 🎪"
      subtitle="A moderator reviews every event before it goes on the calendar."
      back
      onBack={() => void leave()}
      refreshing={cats.isRefetching}
      onRefresh={() => void cats.refetch()}
      footer={
        <StickyBar status={status} statusTone={tone}>
          <GradientButton title="Send for review" loadingTitle="Sending…" icon="send" loading={submit.isPending} disabled={!!blocker || showVerify} gradient={[a.strong, a.deep]} onPress={send} />
        </StickyBar>
      }
    >
      {showVerify ? <VerifyCard /> : null}
      {serverError ? (
        <Card color={statusColors.danger} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="error-outline" size={20} color={statusColors.danger} />
            <AppText style={{ flex: 1, color: statusColors.danger, fontWeight: "600" }}>{serverError}</AppText>
          </View>
        </Card>
      ) : null}

      <FormSection step={1} title="The basics" color={a.strong}>
        <TitleInput label="Title" placeholder="Beach clean-up at Juhu" value={f.title} onChangeText={(t) => set("title", t)} maxLength={TITLE_MAX} color={a.color} />
        <LedeInput label="Summary" placeholder="One line for the calendar card (optional)" value={f.summary} onChangeText={(t) => set("summary", t)} maxLength={SUMMARY_MAX} color={a.color} />
        <SelectField
          label="Category"
          value={f.categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={(v) => set("categoryId", v)}
          placeholder={cats.isPending ? "Loading…" : "What kind of event is it?"}
          error={cats.isError ? "Couldn't load categories — pull down to retry." : undefined}
        />
      </FormSection>

      <FormSection step={2} title="When" hint="Enter the local time where the event happens." color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField
              label="Starts"
              value={f.startsAt}
              onChangeText={(t) => set("startsAt", t)}
              placeholder="YYYY-MM-DD HH:mm"
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              hint={startsIso ? zonedReadable(startsIso, f.timezone) : "e.g. 2026-12-14 18:30"}
              error={f.startsAt.trim().length >= 16 && !startsIso && tzOk ? "Use YYYY-MM-DD HH:mm" : undefined}
            />
          </View>
          <View style={{ flex: 1, minWidth: 200 }}>
            <TextField
              label="Ends (optional)"
              value={f.endsAt}
              onChangeText={(t) => set("endsAt", t)}
              placeholder="YYYY-MM-DD HH:mm"
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              hint={endsIso ? zonedReadable(endsIso, f.timezone) : undefined}
              error={endsIso && startsIso && endsIso <= startsIso ? "It has to end after it starts." : undefined}
            />
          </View>
        </View>
        <TextField
          label="Timezone"
          value={f.timezone}
          onChangeText={(t) => set("timezone", t)}
          placeholder="Europe/London"
          autoCapitalize="none"
          autoCorrect={false}
          hint={`Members see times in this zone. This device is ${deviceTimeZone}.`}
          error={f.timezone.trim() && !tzOk ? "Unknown timezone — try a name like Asia/Kolkata." : undefined}
        />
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
          accessibilityLabel="Where the event happens"
        />
        {online ? (
          <TextField label="Join link" value={f.joinUrl} onChangeText={(t) => set("joinUrl", t)} placeholder="https://meet.example.com/abc" autoCapitalize="none" autoCorrect={false} keyboardType="url" hint="Only members who RSVP see this link." />
        ) : (
          <>
            <TextField label="Venue" value={f.venueName} onChangeText={(t) => set("venueName", t)} placeholder="Community hall" hint="A venue or an address is needed." />
            <TextField label="Address" value={f.addressLine} onChangeText={(t) => set("addressLine", t)} placeholder="12 High Street, near gate 2" />
          </>
        )}
        <TextField label="City (optional)" value={f.city} onChangeText={(t) => set("city", t)} placeholder="Mumbai" />
        <CountryPicker value={f.countryId} onChange={(id) => set("countryId", id)} />
        {f.countryId ? (
          <View style={{ flexDirection: "row" }}>
            <Button title="Clear country" variant="ghost" size="sm" color={a.color} textColor={a.text} onPress={() => set("countryId", "")} accessibilityLabel="Clear the country" />
          </View>
        ) : null}
      </FormSection>

      <FormSection step={4} title="Details" color={a.strong}>
        <TextField
          label="Description"
          value={f.description}
          onChangeText={(t) => set("description", t)}
          multiline
          placeholder="What happens, who it's for, what to bring… (Markdown works: **bold**, - lists)"
          style={{ minHeight: 160, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
        <TextField
          label="Capacity (optional)"
          value={f.capacity}
          onChangeText={(t) => set("capacity", t.replace(/[^\d]/g, ""))}
          keyboardType="number-pad"
          placeholder="No limit"
          hint="RSVPs close when it's full."
        />
        <ImageField label="Cover photo" value={f.coverUrl} onChange={(u) => set("coverUrl", u)} color={a.color} hint="Optional — otherwise it gets a 🎉 card." />
        <GalleryField value={f.photos} onChange={(p) => set("photos", p)} color={a.color} max={PHOTOS_MAX} />
      </FormSection>
    </Page>
  );
}
