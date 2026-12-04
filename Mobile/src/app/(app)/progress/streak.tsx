import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { STREAK_KINDS, streakText, todayUtc, useProgress, useStartStreak, useUpdateStreak } from "@/features/progress";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, Emoji, Card, Checkbox, Chip, DateTimeField, GradientButton, Icon, Page, StickyBar, TextField, dateToWallDay, toast, wallInputToDate, useTileMinWidth } from "@/ui";
import type { Account } from "@/types/api-types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
}

export default function StreakFormScreen() {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const tileMin = useTileMinWidth(116);
  const a = useArea("progress");
  const t = useT();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const progress = useProgress();
  const existing = id ? progress.data?.streaks.find((s) => s.id === id) : undefined;
  const start = useStartStreak();
  const update = useUpdateStreak();

  const [picked, setKind] = useState<Account.AccountStreakKind | null>(existing?.kind ?? null);
  const [startedOn, setStartedOn] = useState(existing?.startedOn ?? todayUtc());
  const [label, setLabel] = useState(existing?.label ?? "");
  const [isPublic, setIsPublic] = useState(existing?.isPublic ?? true);

  const editing = !!id;
  const taken = new Set(progress.data?.streaks.filter((s) => !s.archived && s.kind !== "CUSTOM").map((s) => s.kind));

  // Nothing picked yet: start on the first kind they aren't tracking already.
  const kind = picked ?? STREAK_KINDS.find((k) => !taken.has(k.kind))?.kind ?? "CUSTOM";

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
  const busy = start.isPending || update.isPending;

  const submit = () => {
    if (blocker) return;
    const done = (msg: string) => {
      toast(msg, "success");
      router.back();
    };
    const fail = (e: unknown) => toast(errorMessage(e), "error");
    if (editing && id) {
      update.mutate(
        { id, body: { startedOn, label: label.trim(), isPublic } },
        { onSuccess: () => done(t("mobile.progress.updated", "Streak updated")), onError: fail },
      );
    } else {
      start.mutate(
        { kind, startedOn, label: kind === "CUSTOM" ? label.trim().slice(0, 80) : label.trim() || null, isPublic },
        { onSuccess: () => done(t("mobile.progress.started", "Streak started")), onError: fail },
      );
    }
  };

  const chosen = STREAK_KINDS.find((k) => k.kind === kind);

  return (
    <Page
      area="progress"
      title={editing ? t("mobile.progress.editTitle", "Edit streak") : t("mobile.progress.newTitle", "Start a streak")}
      subtitle={editing ? (existing ? streakText(existing, t).name : undefined) : t("mobile.progress.newSubtitle", "Count the days. Every one of them matters.")}
      back
      footer={
        <StickyBar status={blocker ?? (changed ? t("mobile.progress.ready", "Ready") : t("mobile.progress.noChanges", "No changes yet"))} statusTone={blocker ? "danger" : changed ? "success" : "muted"}>
          <GradientButton
            title={editing ? t("mobile.progress.saveChanges", "Save changes") : t("mobile.progress.startCounting", "Start counting")}
            loadingTitle={t("mobile.progress.saving", "Saving…")}
            loading={busy}
            disabled={!!blocker || !changed}
            gradient={[a.strong, a.deep]}
            onPress={submit}
          />
        </StickyBar>
      }
    >
      {!editing ? (
        <Card padding={spacing.lg}>
          <AppText variant="cardTitle">{t("mobile.progress.stepWhat", "1  What are you tracking?")}</AppText>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {STREAK_KINDS.map((k) => {
              const active = kind === k.kind;
              const disabled = taken.has(k.kind);
              return (
                <Pressable
                  key={k.kind}
                  disabled={disabled}
                  onPress={() => setKind(k.kind)}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: active, disabled }}
                  accessibilityLabel={disabled ? t("mobile.progress.kindTakenA11y", "{label}, already tracking", { label: t.msg(k.label) }) : t.msg(k.label)}
                  style={{
                    flexBasis: "30%",
                    minWidth: tileMin,
                    flexGrow: 1,
                    minHeight: 84,
                    padding: spacing.md,
                    gap: spacing.xs,
                    borderRadius: radius.lg,
                    borderWidth: active ? 2 : 1,
                    borderColor: active ? a.color : colors.border,
                    backgroundColor: active ? tinted(a.color, "14") : colors.surface,
                    opacity: disabled ? 0.45 : 1,
                  }}
                >
                  <Emoji size={24}>{k.emoji}</Emoji>
                  <AppText variant="label">{t.msg(k.label)}</AppText>
                  {disabled ? (
                    <AppText variant="caption" tone="muted">
                      {t("mobile.progress.alreadyTracking", "Already tracking")}
                    </AppText>
                  ) : null}
                  {active ? (
                    <View style={{ position: "absolute", top: spacing.sm, right: spacing.sm }}>
                      <Icon name="check-circle" size={20} color={a.color} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        </Card>
      ) : null}

      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">{editing ? t("mobile.progress.whenStarted", "When did it start?") : t("mobile.progress.stepWhen", "2  When did it start?")}</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {[
            { key: "today", label: t("mobile.progress.today", "Today"), value: daysAgo(0) },
            { key: "yesterday", label: t("mobile.progress.yesterday", "Yesterday"), value: daysAgo(1) },
            { key: "week", label: t("mobile.progress.weekAgo", "A week ago"), value: daysAgo(7) },
            { key: "month", label: t("mobile.progress.thirtyDaysAgo", "30 days ago"), value: daysAgo(30) },
          ].map((o) => (
            <Chip key={o.key} label={o.label} color={a.color} activeColor={a.strong} textColor={a.text} active={startedOn === o.value} onPress={() => setStartedOn(o.value)} />
          ))}
        </View>
        <DateTimeField
          label={t("mobile.progress.startDate", "Start date")}
          mode="date"
          timeZone="UTC"
          value={wallInputToDate(startedOn, "UTC")}
          onChange={(d) => d && setStartedOn(dateToWallDay(d, "UTC"))}
          maximumDate={new Date()}
          color={a.strong}
          hint={t("mobile.progress.startDateHint", "The first day counts as day 1.")}
        />
      </Card>

      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">{editing ? t("mobile.progress.details", "Details") : t("mobile.progress.stepDetails", "3  Details")}</AppText>
        <TextField
          label={kind === "CUSTOM" ? t("mobile.progress.name", "Name") : t("mobile.progress.nameOptional", "Name (optional)")}
          value={label}
          onChangeText={setLabel}
          placeholder={kind === "CUSTOM" ? t("mobile.progress.namePlaceholder", "e.g. No social media") : chosen ? t.msg(chosen.label) : ""}
          maxLength={80}
          hint={`${label.trim().length}/80`}
        />
        <Checkbox
          checked={isPublic}
          onChange={setIsPublic}
          label={t("mobile.progress.showPublic", "Show this streak on my public profile")}
        />
      </Card>
    </Page>
  );
}
