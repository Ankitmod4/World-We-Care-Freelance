import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { STREAK_KINDS, todayUtc, useProgress, useStartStreak, useUpdateStreak } from "@/features/progress";
import { errorMessage } from "@/lib/api";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Card, Checkbox, Chip, GradientButton, Icon, Page, StickyBar, TextField, toast } from "@/ui";
import type { Account } from "@/types/api-types";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);
}

export default function StreakFormScreen() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("progress");
  const { id } = useLocalSearchParams<{ id?: string }>();
  const progress = useProgress();
  const existing = id ? progress.data?.streaks.find((s) => s.id === id) : undefined;
  const start = useStartStreak();
  const update = useUpdateStreak();

  const [kind, setKind] = useState<Account.AccountStreakKind>(existing?.kind ?? "SOBER");
  const [startedOn, setStartedOn] = useState(existing?.startedOn ?? todayUtc());
  const [label, setLabel] = useState(existing?.label ?? "");
  const [isPublic, setIsPublic] = useState(existing?.isPublic ?? true);

  const editing = !!id;
  const taken = new Set(progress.data?.streaks.filter((s) => !s.archived && s.kind !== "CUSTOM").map((s) => s.kind));

  // Validate on the device first (Design.md §10); the server has the same rules.
  const blocker = !DATE_RE.test(startedOn)
    ? "Use the date format YYYY-MM-DD."
    : Number.isNaN(Date.parse(`${startedOn}T00:00:00Z`))
      ? "That isn't a date."
      : startedOn > todayUtc()
        ? "That's in the future — pick the day it started."
        : kind === "CUSTOM" && !label.trim()
          ? "Give it a name — whatever you'd call it yourself."
          : !editing && taken.has(kind)
            ? "You're already tracking that one."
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
        { onSuccess: () => done("Streak updated ✨"), onError: fail },
      );
    } else {
      start.mutate(
        { kind, startedOn, label: kind === "CUSTOM" ? label.trim().slice(0, 80) : label.trim() || null, isPublic },
        { onSuccess: () => done("Streak started 🌱"), onError: fail },
      );
    }
  };

  const chosen = STREAK_KINDS.find((k) => k.kind === kind);

  return (
    <Page
      area="progress"
      title={editing ? "Edit streak ✏️" : "Start a streak 🌱"}
      subtitle={editing ? existing?.name : "Count the days. Every one of them matters."}
      back
      footer={
        <StickyBar status={blocker ?? (changed ? "Ready ✨" : "No changes yet")} statusTone={blocker ? "danger" : changed ? "success" : "muted"}>
          <GradientButton
            title={editing ? "Save changes" : "Start counting"}
            loadingTitle="Saving…"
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
          <AppText variant="cardTitle">1  What are you tracking?</AppText>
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
                  accessibilityLabel={disabled ? `${k.label}, already tracking` : k.label}
                  style={{
                    flexBasis: "30%",
                    flexGrow: 1,
                    minHeight: 84,
                    padding: spacing.md,
                    gap: spacing.xs,
                    borderRadius: radius.lg,
                    borderWidth: active ? 2 : 1,
                    borderColor: active ? a.color : colors.border,
                    backgroundColor: active ? alpha(a.color, "14") : colors.surface,
                    opacity: disabled ? 0.45 : 1,
                  }}
                >
                  <AppText style={{ fontSize: 24, lineHeight: 30 }}>{k.emoji}</AppText>
                  <AppText variant="label">{k.label}</AppText>
                  {disabled ? (
                    <AppText variant="caption" tone="muted">
                      Already tracking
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
        <AppText variant="cardTitle">{editing ? "When did it start?" : "2  When did it start?"}</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {[
            { label: "Today", value: daysAgo(0) },
            { label: "Yesterday", value: daysAgo(1) },
            { label: "A week ago", value: daysAgo(7) },
            { label: "30 days ago", value: daysAgo(30) },
          ].map((o) => (
            <Chip key={o.label} label={o.label} color={a.color} activeColor={a.strong} textColor={a.text} active={startedOn === o.value} onPress={() => setStartedOn(o.value)} />
          ))}
        </View>
        <TextField
          label="Start date"
          value={startedOn}
          onChangeText={setStartedOn}
          placeholder="YYYY-MM-DD"
          hint="The first day counts as day 1."
          leading={<Icon name="event" size={20} />}
          keyboardType="numbers-and-punctuation"
          maxLength={10}
        />
      </Card>

      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">{editing ? "Details" : "3  Details"}</AppText>
        <TextField
          label={kind === "CUSTOM" ? "Name" : "Name (optional)"}
          value={label}
          onChangeText={setLabel}
          placeholder={kind === "CUSTOM" ? "e.g. No social media" : chosen?.label ?? ""}
          maxLength={80}
          hint={`${label.trim().length}/80`}
        />
        <Checkbox
          checked={isPublic}
          onChange={setIsPublic}
          label="Show this streak on my public profile"
        />
      </Card>
    </Page>
  );
}
