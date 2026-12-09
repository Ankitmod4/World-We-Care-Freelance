/**
 * Start a streak (p35) or open one: what you're counting, its name, the day it
 * started, whether it shows on your profile. An open streak can also start
 * again, be archived or be deleted.
 */
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { STREAK_KINDS, streakText, todayUtc, useProgress, useRemoveStreak, useStartStreak, useUpdateStreak } from "@/features/progress";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, DateTimeField, Page, TextField, Toggle, dateToWallDay, toast, useCardLook, wallInputToDate } from "@/ui";
import type { Account } from "@/types/api-types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Days counted the server's way: the start day is day 1 (UTC). */
function daysSince(startedOn: string): number {
  const start = Date.parse(`${startedOn}T00:00:00Z`);
  const today = Date.parse(`${todayUtc()}T00:00:00Z`);
  return Math.floor((today - start) / 86_400_000) + 1;
}

export default function StreakFormScreen() {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const progress = useProgress();
  const existing = id ? progress.data?.streaks.find((s) => s.id === id) : undefined;
  const start = useStartStreak();
  const update = useUpdateStreak();
  const remove = useRemoveStreak();

  const [picked, setKind] = useState<Account.AccountStreakKind | null>(existing?.kind ?? null);
  const [startedOn, setStartedOn] = useState(existing?.startedOn ?? todayUtc());
  const [label, setLabel] = useState(existing?.label ?? "");
  const [isPublic, setIsPublic] = useState(existing?.isPublic ?? true);

  const editing = !!id;
  const archived = !!existing?.archived;
  const taken = new Set(progress.data?.streaks.filter((s) => !s.archived && s.kind !== "CUSTOM").map((s) => s.kind));

  // Nothing picked yet: start on the first kind they aren't tracking already.
  const kind = picked ?? STREAK_KINDS.find((k) => !taken.has(k.kind))?.kind ?? "CUSTOM";
  const chosen = STREAK_KINDS.find((k) => k.kind === kind);

  // Validate on the device first (Design.md §10); the server has the same rules.
  const blocker = !DATE_RE.test(startedOn)
    ? t("mobile.progress.dateFormat", "Use the date format YYYY-MM-DD.")
    : Number.isNaN(Date.parse(`${startedOn}T00:00:00Z`))
      ? t("mobile.progress.dateInvalid", "That isn't a date.")
      : startedOn > todayUtc()
        ? t("mobile.progress.dateFuture", "That's in the future — pick the day it started.")
        : kind === "CUSTOM" && !label.trim()
          ? t("mobile.progress.nameRequired", "Give it a name — whatever you'd call it yourself.")
          : !editing && taken.has(kind)
            ? t("mobile.progress.alreadyTrackingThat", "You're already tracking that one.")
            : null;

  const changed = !editing || startedOn !== existing?.startedOn || label.trim() !== (existing?.label ?? "") || isPublic !== existing?.isPublic;
  const busy = start.isPending || update.isPending || remove.isPending;
  const days = DATE_RE.test(startedOn) && startedOn <= todayUtc() ? daysSince(startedOn) : null;

  const submit = () => {
    if (blocker) return;
    const done = (msg: string) => {
      toast(msg, "success");
      router.back();
    };
    const fail = (e: unknown) => toast(errorMessage(e), "error");
    if (editing && id) {
      update.mutate({ id, body: { startedOn, label: label.trim(), isPublic } }, { onSuccess: () => done(t("mobile.progress.updated", "Streak updated")), onError: fail });
    } else {
      start.mutate(
        { kind, startedOn, label: kind === "CUSTOM" ? label.trim().slice(0, 80) : label.trim() || null, isPublic },
        { onSuccess: () => done(t("mobile.progress.started", "Streak started")), onError: fail },
      );
    }
  };

  const reset = async () => {
    if (!existing) return;
    const ok = await confirmAction({
      title: t("mobile.progress.resetConfirmTitle", "Start again today?"),
      message: t.plural("mobile.progress.resetConfirmMessage", Math.max(existing.bestDays, existing.days), {
        one: "Your best of {count} day is kept. Starting again takes courage.",
        other: "Your best of {count} days is kept. Starting again takes courage.",
      }),
      confirmText: t("mobile.progress.startAgain", "Start again"),
    });
    if (!ok) return;
    update.mutate(
      { id: existing.id, body: { reset: true, startedOn: todayUtc() } },
      {
        onSuccess: () => {
          toast(t("mobile.progress.resetDone", "Day 1 again — you've got this"), "success");
          router.back();
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );
  };

  /** archive=true archives (banks the best run); false deletes for good. */
  const removeStreak = async (archive: boolean) => {
    if (!existing) return;
    const ok = await confirmAction({
      title: archive ? t("mobile.progress.archiveConfirmTitle", "Archive this streak?") : t("mobile.progress.deleteConfirmTitle", "Delete this streak?"),
      message: archive
        ? t("mobile.progress.archiveConfirmMessage", "It stops showing on your profile. Badges you earned are kept.")
        : t("mobile.progress.deleteConfirmMessage", "This permanently deletes the streak and its history."),
      confirmText: archive ? t("mobile.progress.archive", "Archive") : t("mobile.progress.delete", "Delete"),
      destructive: !archive,
    });
    if (!ok) return;
    remove.mutate(
      { id: existing.id, archive },
      {
        onSuccess: () => {
          toast(archive ? t("mobile.progress.archived", "Streak archived.") : t("mobile.progress.deleted", "Streak deleted."), "success");
          router.back();
        },
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );
  };

  const title = editing ? (existing ? streakText(existing, t).name : t("mobile.progress.editTitle", "Edit streak")) : t("mobile.progress.newTitle", "Start a streak");

  return (
    <Page area="progress" title={title} back close>
      <AppText display style={{ fontSize: 27, lineHeight: 33, marginTop: -spacing.xs }}>
        {editing ? t("mobile.progress.editQuestion", "When did it start?") : t("mobile.progress.whatCounting", "What are you counting?")}
      </AppText>

      {!editing ? (
        <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {STREAK_KINDS.map((k) => (
            <Chip key={k.kind} label={t.msg(k.label)} active={kind === k.kind} disabled={taken.has(k.kind)} onPress={() => setKind(k.kind)} />
          ))}
        </View>
      ) : null}
      {!editing && [...taken].length ? (
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17, marginTop: -spacing.sm }}>
          {t("mobile.progress.fadedHint", "Faded ones you're already counting.")}
        </AppText>
      ) : null}

      <TextField
        label={kind === "CUSTOM" ? t("mobile.progress.nameIt", "Name it") : t("mobile.progress.nameItOptional", "Name it (optional)")}
        value={label}
        onChangeText={setLabel}
        placeholder={kind === "CUSTOM" ? t("mobile.progress.namePlaceholder", "e.g. No social media") : chosen ? t.msg(chosen.label) : ""}
        maxLength={80}
      />

      <DateTimeField
        label={t("mobile.progress.whenStarted", "When did it start?")}
        mode="date"
        timeZone="UTC"
        value={wallInputToDate(startedOn, "UTC")}
        onChange={(d) => d && setStartedOn(dateToWallDay(d, "UTC"))}
        maximumDate={new Date()}
      />

      {days !== null ? (
        <View style={[card, { paddingVertical: spacing.lg - 2, paddingHorizontal: spacing.lg - 2, gap: 2 }]} accessibilityLiveRegion="polite">
          <AppText style={{ color: gold, fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
            {days <= 1
              ? t("mobile.progress.dayOneToday", "Today is day one.")
              : t.plural("mobile.progress.alreadyDays", days, { one: "That's {count} day already.", other: "That's {count} days already." })}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
            {t("mobile.progress.everyDayCounts", "Every day counts, including today.")}
          </AppText>
        </View>
      ) : null}

      <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md + 2, paddingHorizontal: spacing.lg - 2 }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{t("mobile.progress.showOnProfile", "Show on my profile")}</AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {isPublic ? t("mobile.progress.publicHint", "Others see it as a public streak.") : t("mobile.progress.privateHint", "Only you can see it.")}
          </AppText>
        </View>
        <Toggle value={isPublic} onValueChange={setIsPublic} accessibilityLabel={t("mobile.progress.showPublic", "Show this streak on my public profile")} />
      </View>

      <Button
        title={editing ? t("mobile.progress.saveChanges", "Save changes") : t("mobile.progress.startStreakButton", "Start streak")}
        loadingTitle={t("mobile.progress.saving", "Saving…")}
        loading={start.isPending || update.isPending}
        disabled={busy || !changed || archived || !!blocker}
        onPress={submit}
      />
      {blocker ? (
        <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.sm }} accessibilityLiveRegion="polite">
          {blocker}
        </AppText>
      ) : null}

      {editing && existing ? (
        <View style={{ gap: spacing.sm, marginTop: spacing.sm }}>
          <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18 }}>
            {t.plural(
              "mobile.progress.bestStarted",
              Math.max(existing.bestDays, existing.days),
              { one: "Best {count} day · started {date}", other: "Best {count} days · started {date}" },
              { date: t.date(`${existing.startedOn}T00:00:00Z`, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) },
            )}
            {existing.resetCount > 0 ? t("mobile.progress.startedAgainCount", " · started again {count}×", { count: t.number(existing.resetCount) }) : ""}
          </AppText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm }}>
            {!archived ? <Button title={t("mobile.progress.startAgain", "Start again")} icon="restart-alt" variant="tonal" size="sm" disabled={busy} onPress={() => void reset()} /> : null}
            {!archived ? <Button title={t("mobile.progress.archive", "Archive")} icon="archive" variant="secondary" size="sm" disabled={busy} onPress={() => void removeStreak(true)} /> : null}
            <Button title={t("mobile.progress.delete", "Delete")} icon="delete-outline" variant="danger" size="sm" disabled={busy} onPress={() => void removeStreak(false)} />
          </View>
        </View>
      ) : null}
    </Page>
  );
}
