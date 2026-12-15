/**
 * Add a class (POST /courses/[id]/sessions) or change one
 * (PATCH /courses/[id]/sessions/[sessionId], only what changed). Drawn
 * inline on the manage page, so the date-time sheet never opens over another
 * sheet. The time is picked on the course's clock (`course.timezone`), and
 * the hint repeats it in the device's time when that differs.
 *
 * How students join (part 4): an https meeting link (Zoom, Meet, Jitsi…)
 * and/or one of the teacher's own broadcasts (`liveStreamSlug`; ended ones
 * can't be linked). "Set up a broadcast for this class" opens Go live with
 * the Classes category preselected; the list refreshes on coming back.
 *
 * "Record this class" (part 9): learners are asked to agree when they join,
 * and the recording is added afterwards as learning material. It can only
 * change before the class starts.
 */
import { useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useFocusEffect, type Href } from "expo-router";
import { useMyStreams } from "@/features/live";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, DateTimeField, GroupHeading, Icon, IconButton, SelectField, TextField, Toggle, toast, useCardLook, type SelectOption } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useAddSession, useUpdateSession } from "../api";
import { classDay, differentZone, durationLabel, zoneCity } from "../format";
import { CLASSES_LIVE_CATEGORY, COURSE_LIMITS, DURATIONS } from "../labels";

export interface SessionFormProps {
  course: Ed.CourseDetail;
  /** The class being changed; omit to add one. */
  editing?: Ed.Session;
  onDone: () => void;
}

/** Next whole hour, tomorrow: a sensible first suggestion. */
function suggestedStart(): Date {
  const d = new Date(Date.now() + 24 * 3600_000);
  d.setMinutes(0, 0, 0);
  return d;
}

/** An https link the server will take ("" = none). */
function isHttpsUrl(v: string): boolean {
  if (!/^https:\/\/\S+$/i.test(v)) return false;
  try {
    return new URL(v).protocol === "https:";
  } catch {
    return false;
  }
}

export function SessionForm({ course, editing, onDone }: SessionFormProps) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [startsAt, setStartsAt] = useState<Date | null>(editing ? new Date(editing.startsAt) : suggestedStart());
  const [minutes, setMinutes] = useState(editing?.durationMin ?? 60);
  const firstMeeting = editing?.classroom?.meetingUrl ?? "";
  const firstStream = editing?.classroom?.liveStream?.slug ?? "";
  const [meetingUrl, setMeetingUrl] = useState(firstMeeting);
  const [streamSlug, setStreamSlug] = useState(firstStream);
  const [recorded, setRecorded] = useState(editing?.recorded ?? false);
  // Learners who already joined agreed to what was said then: no change once it has started.
  const recordLocked = !!editing && new Date(editing.startsAt).getTime() <= Date.now();
  const mine = useMyStreams();
  const refetchMine = mine.refetch;
  // Back from setting up a broadcast: show it in the list.
  useFocusEffect(
    useCallback(() => {
      void refetchMine();
    }, [refetchMine]),
  );
  const [serverError, setServerError] = useState<string | null>(null);
  // When the form opened: the earliest time offered (the server re-checks on save).
  const [openedAt] = useState(() => Date.now());
  const add = useAddSession(course.id);
  const update = useUpdateSession(course.id);
  const busy = add.isPending || update.isPending;
  const tz = course.timezone;

  const tTitle = title.trim();
  const tDesc = description.trim();
  const tMeeting = meetingUrl.trim();
  const blocker =
    tTitle.length < COURSE_LIMITS.sessionTitleMin
      ? t("mobile.edu.classNeedTitle", "Give the class a title.")
      : !startsAt
        ? t("mobile.edu.classNeedTime", "Pick a date and time.")
        : startsAt.getTime() < openedAt
          ? t("mobile.edu.classFuture", "The class has to start in the future.")
          : tMeeting && !isHttpsUrl(tMeeting)
            ? t("mobile.edu.class.meetingHttps", "The meeting link must start with https://.")
            : null;

  // Your broadcasts that can still be linked (not ended), plus the one linked now whatever its state.
  const streams = (mine.data?.streams ?? []).filter((x) => x.status !== "ENDED" || x.slug === firstStream);
  const streamOptions: SelectOption<string>[] = streams.map((x) => ({
    value: x.slug,
    label: x.title,
    emoji: x.category?.emoji ?? null,
    hint: [
      x.category?.name,
      x.status === "LIVE"
        ? t("mobile.edu.class.streamLive", "Live now")
        : x.status === "ENDED"
          ? t("mobile.edu.class.streamEnded", "Ended")
          : t("mobile.edu.class.streamReady", "Not started yet"),
    ]
      .filter(Boolean)
      .join(" · "),
  }));
  const linked = editing?.classroom?.liveStream;
  if (streamSlug && linked && streamSlug === linked.slug && !streamOptions.some((o) => o.value === linked.slug)) {
    streamOptions.unshift({ value: linked.slug, label: linked.title });
  }

  const step = (by: number) => setMinutes((m) => Math.min(COURSE_LIMITS.sessionMaxMinutes, Math.max(COURSE_LIMITS.sessionMinMinutes, m + by)));

  const save = () => {
    if (blocker || busy || !startsAt) return;
    setServerError(null);
    const iso = startsAt.toISOString();
    const onError = (err: unknown) => setServerError(errorMessage(err));
    if (editing) {
      const body: Partial<Ed.SessionInput> = {
        ...(tTitle !== editing.title ? { title: tTitle } : {}),
        ...(tDesc !== (editing.description ?? "") ? { description: tDesc || null } : {}),
        ...(new Date(editing.startsAt).getTime() !== startsAt.getTime() ? { startsAt: iso } : {}),
        ...(minutes !== editing.durationMin ? { durationMin: minutes } : {}),
        ...(tMeeting !== firstMeeting ? { meetingUrl: tMeeting || null } : {}),
        ...(streamSlug !== firstStream ? { liveStreamSlug: streamSlug || null } : {}),
        ...(recorded !== editing.recorded ? { recorded } : {}),
      };
      if (!Object.keys(body).length) {
        onDone();
        return;
      }
      update.mutate(
        { sessionId: editing.id, body },
        {
          onSuccess: () => {
            toast(
              body.startsAt && course.status === "PUBLISHED" && course.enrollmentCount > 0
                ? t("mobile.edu.classMoved", "Class saved. Your students have been told about the new time.")
                : t("mobile.edu.classSaved", "Class saved."),
              "success",
            );
            onDone();
          },
          onError,
        },
      );
      return;
    }
    add.mutate(
      {
        title: tTitle,
        ...(tDesc ? { description: tDesc } : {}),
        startsAt: iso,
        durationMin: minutes,
        ...(tMeeting ? { meetingUrl: tMeeting } : {}),
        ...(streamSlug ? { liveStreamSlug: streamSlug } : {}),
        ...(recorded ? { recorded: true } : {}),
      },
      {
        onSuccess: () => {
          toast(t("mobile.edu.classAdded", "Class added."), "success");
          onDone();
        },
        onError,
      },
    );
  };

  const localHint =
    startsAt && differentZone(tz) ? t("mobile.edu.classLocalHint", "That's {when} on your device.", { when: classDay(t, startsAt.toISOString()) }) : undefined;

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{editing ? t("mobile.edu.editClass", "Change class") : t("mobile.edu.addClass", "Add a class")}</AppText>
      <TextField
        label={t("mobile.edu.classTitle", "Class title")}
        value={title}
        onChangeText={(v) => setTitle(v.slice(0, COURSE_LIMITS.sessionTitleMax))}
        maxLength={COURSE_LIMITS.sessionTitleMax}
        placeholder={t("mobile.edu.classTitlePlaceholder", "e.g. Week 1: Getting started")}
      />
      <DateTimeField
        label={t("mobile.edu.classStarts", "Starts ({city} time)", { city: zoneCity(tz) })}
        mode="datetime"
        value={startsAt}
        onChange={setStartsAt}
        timeZone={tz}
        minimumDate={new Date(openedAt)}
        color={colors.brand}
        hint={localHint}
      />
      <View style={{ gap: spacing.sm }}>
        <GroupHeading label={t("mobile.edu.classLength", "How long")} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="radiogroup">
          {DURATIONS.map((m) => (
            <Chip key={m} label={durationLabel(t, m)} active={minutes === m} onPress={() => setMinutes(m)} />
          ))}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <IconButton icon="remove" label={t("mobile.edu.shorter", "15 minutes shorter")} tone="glass" disabled={minutes <= COURSE_LIMITS.sessionMinMinutes} onPress={() => step(-15)} />
          <AppText align="center" style={{ flex: 1, fontSize: 18, lineHeight: 24, fontWeight: "700", fontVariant: ["tabular-nums"], color: gold }}>
            {durationLabel(t, minutes)}
          </AppText>
          <IconButton icon="add" label={t("mobile.edu.longer", "15 minutes longer")} tone="glass" disabled={minutes >= COURSE_LIMITS.sessionMaxMinutes} onPress={() => step(15)} />
        </View>
      </View>
      <TextField
        label={t("mobile.edu.classDescription", "What you'll cover (optional)")}
        value={description}
        onChangeText={(v) => setDescription(v.slice(0, COURSE_LIMITS.sessionDescriptionMax))}
        multiline
        hint={`${t.number(description.length)} / ${t.number(COURSE_LIMITS.sessionDescriptionMax)}`}
        style={{ minHeight: 80 }}
      />
      <View style={{ gap: spacing.sm }}>
        <GroupHeading label={t("mobile.edu.class.howToJoin", "How students join")} />
        <TextField
          label={t("mobile.edu.class.meetingLink", "Meeting link (https)")}
          value={meetingUrl}
          onChangeText={(v) => setMeetingUrl(v.slice(0, COURSE_LIMITS.meetingUrlMax))}
          maxLength={COURSE_LIMITS.meetingUrlMax}
          placeholder="https://"
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          hint={t("mobile.edu.class.meetingHint", "Zoom, Google Meet, Jitsi or any video call. Students see it only when they're enrolled.")}
        />
        <SelectField
          label={t("mobile.edu.class.linkBroadcast", "Link one of my broadcasts")}
          value={streamSlug}
          options={streamOptions}
          onChange={setStreamSlug}
          onClear={() => setStreamSlug("")}
          clearLabel={t("mobile.edu.class.noBroadcast", "No broadcast")}
          placeholder={t("mobile.edu.class.noBroadcast", "No broadcast")}
          disabled={!streamOptions.length && !streamSlug}
          hint={
            mine.isPending
              ? t("mobile.edu.class.loadingBroadcasts", "Loading your broadcasts…")
              : streamOptions.length
                ? t("mobile.edu.class.broadcastHint", "Students watch it from the class when it's on air.")
                : t("mobile.edu.class.noBroadcasts", "You have no broadcasts to link yet.")
          }
        />
        <Pressable
          onPress={() => router.push({ pathname: "/live/new", params: { category: CLASSES_LIVE_CATEGORY } } as Href)}
          accessibilityRole="link"
          accessibilityHint={t("mobile.edu.class.setUpBroadcastHint", "Opens Go live with the Classes category chosen")}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: spacing.xs, opacity: pressed ? 0.7 : 1 })}
        >
          <Icon name="add-link" size={18} color={gold} />
          <AppText style={{ flex: 1, fontSize: 14, lineHeight: 19, fontWeight: "600", color: gold }}>
            {t("mobile.edu.class.setUpBroadcast", "Set up a broadcast for this class")}
          </AppText>
          <Icon name="chevron-right" size={18} color={colors.textMuted} />
        </Pressable>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Icon name="videocam" size={18} color={recorded ? colors.danger : colors.textMuted} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }}>{t("mobile.edu.rec.recordClass", "Record this class")}</AppText>
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
            {recordLocked
              ? t("mobile.edu.rec.locked", "Recording can only be turned on or off before the class starts.")
              : t("mobile.edu.rec.recordHint", "Students are asked to agree when they join. Add the recording afterwards under Learning material.")}
          </AppText>
        </View>
        <Toggle value={recorded} onValueChange={setRecorded} disabled={recordLocked || busy} accessibilityLabel={t("mobile.edu.rec.recordClass", "Record this class")} />
      </View>
      {serverError || blocker ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: serverError ? colors.danger : colors.textMuted }} accessibilityLiveRegion="polite">
          {serverError ?? blocker}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button
          title={editing ? t("mobile.edu.saveClass", "Save class") : t("mobile.edu.addClassButton", "Add class")}
          icon={editing ? "check" : "add"}
          size="sm"
          loading={busy}
          disabled={!!blocker}
          onPress={save}
        />
        <Button title={t("mobile.edu.cancel", "Cancel")} variant="secondary" size="sm" disabled={busy} onPress={onDone} />
      </View>
    </View>
  );
}
