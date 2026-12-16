/**
 * Book a one-to-one class: GET/POST /api/user/education/courses/[id]/bookings.
 *
 * For learners enrolled in a bookable course (a parent books for a child).
 * Top to bottom: who it's for (when several of the family are enrolled),
 * the days with free times in the next four weeks, the times on the chosen
 * day, then the picked time with a note and "Ask for this time", and the
 * requests already made (withdraw or cancel). Times are in the device's
 * zone; the teacher's zone is named when it differs.
 */
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { CavalryNotice } from "@/features/cavalry";
import { BookingItem, clock, dayLabel, deviceTimeZone, differentZone, durationLabel, useCourseBookings, useRequestBooking, zoneCity } from "@/features/education";
import { errorMessage, isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, GroupHeading, Page, SkeletonRow, TextField, dateToWallDay, toast, useCardLook } from "@/ui";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/education/learning" as Href));

export default function BookScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useCourseBookings(slug);
  const request = useRequestBooking(slug);
  const [learner, setLearner] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [note, setNote] = useState("");

  const data = q.data;
  const days = useMemo(() => {
    const out: { key: string; first: string; slots: Array<{ startsAt: string; endsAt: string }> }[] = [];
    for (const s of data?.slots ?? []) {
      const k = dateToWallDay(new Date(s.startsAt));
      const last = out[out.length - 1];
      if (last?.key === k) last.slots.push(s);
      else out.push({ key: k, first: s.startsAt, slots: [s] });
    }
    return out;
  }, [data]);

  const title = t("mobile.edu.book.screenTitle", "Book a one-to-one class");

  if (!data) {
    const denied = isApiError(q.error) && (q.error.status === 403 || q.error.status === 404);
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {denied ? (
          <EmptyState emoji="🔒" title={t("mobile.edu.book.deniedTitle", "Only for enrolled students")} message={errorMessage(q.error)} actionLabel={t("mobile.edu.back", "Go back")} onAction={goBack} />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <View style={{ gap: spacing.sm }} accessible accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        )}
      </Page>
    );
  }

  const who = data.learners.length === 1 ? data.learners[0] : (data.learners.find((l) => l.key === learner) ?? null);
  const full = !!who && who.pending >= data.limits.pendingPerEnrollment;
  const shown = days.find((d) => d.key === day) ?? days[0] ?? null;
  const pickedSlot = shown?.slots.find((s) => s.startsAt === picked) ?? data.slots.find((s) => s.startsAt === picked) ?? null;

  const send = () => {
    if (!pickedSlot || !who || full || request.isPending) return;
    const tt = getT();
    request.mutate(
      { learner: who.key, startsAt: pickedSlot.startsAt, ...(note.trim() ? { note: note.trim() } : {}) },
      {
        onSuccess: () => {
          setPicked(null);
          setNote("");
          toast(tt("mobile.edu.book.requested", "Request sent. You'll be told when the teacher answers."), "success");
        },
        onError: (err) => {
          toast(errorMessage(err), "error");
          if (isApiError(err) && err.status === 409) void q.refetch();
        },
      },
    );
  };

  return (
    <Page area="library" title={title} subtitle={data.course.title} back onBack={goBack} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
        {t("mobile.edu.book.intro", "Pick a time for a {length} class. Times are in your time zone ({zone}).", {
          length: durationLabel(t, data.durationMin),
          zone: zoneCity(deviceTimeZone),
        })}
        {differentZone(data.teacherTimezone) ? " " + t("mobile.edu.book.teacherZone", "The teacher is in {zone}.", { zone: zoneCity(data.teacherTimezone) }) : ""}
      </AppText>

      {data.learners.length > 1 ? (
        <View style={{ gap: spacing.sm + 2 }}>
          <GroupHeading label={t("mobile.edu.book.whoFor", "Who is it for?")} />
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {data.learners.map((l) => (
              <Chip key={l.key} label={l.name} active={who?.key === l.key} onPress={() => setLearner(l.key)} />
            ))}
          </View>
        </View>
      ) : null}

      {!data.open ? (
        <CavalryNotice tone="neutral" icon="info-outline" title={t("mobile.edu.book.closedTitle", "Booking isn't open")}>
          {data.closedReason ?? t("mobile.edu.book.closed", "The teacher isn't taking one-to-one requests right now.")}
        </CavalryNotice>
      ) : days.length === 0 ? (
        <CavalryNotice tone="neutral" icon="info-outline" title={t("mobile.edu.book.noSlotsTitle", "No free times")}>
          {t("mobile.edu.book.noSlots", "Nothing free in the next four weeks. Check back later, or message the teacher.")}
        </CavalryNotice>
      ) : (
        <View style={{ gap: spacing.sm + 2 }}>
          <GroupHeading label={t("mobile.edu.book.pickDay", "Pick a day")} />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm, paddingVertical: 2 }}>
            {days.map((d) => (
              <Chip
                key={d.key}
                label={dayLabel(t, d.first)}
                count={d.slots.length}
                active={shown?.key === d.key}
                onPress={() => {
                  setDay(d.key);
                  setPicked(null);
                }}
              />
            ))}
          </ScrollView>
          {shown ? (
            <>
              <GroupHeading label={t("mobile.edu.book.pickTime", "Pick a time")} />
              <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {shown.slots.map((s) => (
                  <Chip key={s.startsAt} label={clock(t, s.startsAt)} active={picked === s.startsAt} onPress={() => setPicked(s.startsAt)} />
                ))}
              </View>
            </>
          ) : null}
        </View>
      )}

      {pickedSlot && data.open ? (
        <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
          <AppText style={{ fontSize: 16, lineHeight: 22, fontWeight: "700" }}>
            {`${dayLabel(t, pickedSlot.startsAt)} · ${clock(t, pickedSlot.startsAt)} – ${clock(t, pickedSlot.endsAt)}`}
          </AppText>
          {who && data.learners.length > 1 ? (
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
              {t("mobile.edu.book.forName", "For {name}", { name: who.name })}
            </AppText>
          ) : null}
          <TextField
            label={t("mobile.edu.book.noteLabel", "Note to the teacher (optional)")}
            value={note}
            onChangeText={(v) => setNote(v.slice(0, data.limits.noteMax))}
            multiline
            placeholder={t("mobile.edu.book.notePlaceholder", "What would you like to work on?")}
            hint={`${t.number(note.length)} / ${t.number(data.limits.noteMax)}`}
          />
          {!who ? (
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {t("mobile.edu.book.pickWho", "Choose who the class is for.")}
            </AppText>
          ) : full ? (
            <AppText tone="danger" style={{ fontSize: 13, lineHeight: 18 }}>
              {t("mobile.edu.book.tooMany", "{n} requests are already waiting for the teacher. Wait for an answer, or withdraw one.", { n: t.number(data.limits.pendingPerEnrollment) })}
            </AppText>
          ) : null}
          <Button
            title={t("mobile.edu.book.request", "Ask for this time")}
            icon="send"
            loading={request.isPending}
            loadingTitle={t("mobile.edu.book.sending", "Sending…")}
            disabled={!who || full}
            onPress={send}
          />
        </View>
      ) : null}

      {data.requests.length ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={t("mobile.edu.book.yourRequests", "Your requests")} count={data.requests.length} />
          {data.requests.map((b) => (
            <BookingItem key={b.id} b={b} teacherView={false} showLearner={data.learners.length > 1} />
          ))}
        </View>
      ) : null}
    </Page>
  );
}
