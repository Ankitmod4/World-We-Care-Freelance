/**
 * Add a class (POST /courses/[id]/sessions) or change one
 * (PATCH /courses/[id]/sessions/[sessionId], only what changed). Drawn
 * inline on the manage page, so the date-time sheet never opens over another
 * sheet. The time is picked on the course's clock (`course.timezone`), and
 * the hint repeats it in the device's time when that differs.
 */
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, DateTimeField, GroupHeading, IconButton, TextField, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useAddSession, useUpdateSession } from "../api";
import { classDay, differentZone, durationLabel, zoneCity } from "../format";
import { COURSE_LIMITS, DURATIONS } from "../labels";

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

export function SessionForm({ course, editing, onDone }: SessionFormProps) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [title, setTitle] = useState(editing?.title ?? "");
  const [description, setDescription] = useState(editing?.description ?? "");
  const [startsAt, setStartsAt] = useState<Date | null>(editing ? new Date(editing.startsAt) : suggestedStart());
  const [minutes, setMinutes] = useState(editing?.durationMin ?? 60);
  const [serverError, setServerError] = useState<string | null>(null);
  // When the form opened: the earliest time offered (the server re-checks on save).
  const [openedAt] = useState(() => Date.now());
  const add = useAddSession(course.id);
  const update = useUpdateSession(course.id);
  const busy = add.isPending || update.isPending;
  const tz = course.timezone;

  const tTitle = title.trim();
  const tDesc = description.trim();
  const blocker =
    tTitle.length < COURSE_LIMITS.sessionTitleMin
      ? t("mobile.edu.classNeedTitle", "Give the class a title.")
      : !startsAt
        ? t("mobile.edu.classNeedTime", "Pick a date and time.")
        : startsAt.getTime() < openedAt
          ? t("mobile.edu.classFuture", "The class has to start in the future.")
          : null;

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
      { title: tTitle, ...(tDesc ? { description: tDesc } : {}), startsAt: iso, durationMin: minutes },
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
