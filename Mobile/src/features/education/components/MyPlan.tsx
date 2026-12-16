/**
 * My learning plan (adults), on My learning:
 * GET/PUT /api/user/education/learning/plan.
 * Goals, subjects, hours a week and notes, private until the member turns
 * on "Let my teachers see it"; then the teachers of their courses see it
 * next to their progress. The switch saves on its own.
 */
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, SkeletonRow, TextField, Toggle, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useMyPlan, useSaveMyPlan } from "../learner-api";

const PLAN = { goalsMax: 3000, subjectsMax: 300, notesMax: 3000, hoursMin: 1, hoursMax: 60 } as const;

export function MyPlanCard() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useMyPlan();
  const save = useSaveMyPlan();
  const [editing, setEditing] = useState(false);
  const plan = q.data?.plan;
  const hasPlan = !!plan && !!(plan.goals || plan.subjects || plan.hoursPerWeek || plan.notes);

  const flip = (shared: boolean) =>
    save.mutate(
      { shared },
      {
        onSuccess: () =>
          toast(shared ? t("mobile.edu.myPlan.sharedOn", "Your teachers can now see your plan.") : t("mobile.edu.myPlan.sharedOff", "Your plan is private again."), "success"),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
        {t("mobile.edu.myPlan.title", "My learning plan")}
      </AppText>
      {!plan ? (
        q.isError ? (
          <View style={{ gap: spacing.sm }}>
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
              {errorMessage(q.error)}
            </AppText>
            <View style={{ flexDirection: "row" }}>
              <Button title={t("mobile.edu.work.retry", "Try again")} variant="secondary" size="xs" onPress={() => void q.refetch()} />
            </View>
          </View>
        ) : (
          <View style={{ gap: spacing.sm }} accessible accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
            <SkeletonRow />
          </View>
        )
      ) : editing ? (
        <PlanForm plan={plan} onDone={() => setEditing(false)} />
      ) : (
        <>
          {hasPlan ? (
            <View style={{ gap: spacing.sm }}>
              <Line label={t("mobile.edu.report.goals", "Goals")} value={plan.goals} />
              <Line label={t("mobile.edu.report.subjects", "Subjects")} value={plan.subjects} />
              <Line label={t("mobile.edu.sp.hours", "Hours a week")} value={plan.hoursPerWeek ? t.number(plan.hoursPerWeek) : null} />
              <Line label={t("mobile.edu.report.notes", "Notes")} value={plan.notes} />
            </View>
          ) : (
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
              {t("mobile.edu.myPlan.none", "Write down what you want to learn, which subjects, and how many hours a week to aim for.")}
            </AppText>
          )}
          <View style={{ flexDirection: "row" }}>
            <Button
              title={hasPlan ? t("mobile.edu.report.editPlan", "Change the plan") : t("mobile.edu.report.writePlan", "Write a plan")}
              icon="edit-note"
              variant="secondary"
              size="xs"
              onPress={() => setEditing(true)}
            />
          </View>
          <ShareRow
            value={plan.shared}
            disabled={save.isPending}
            onChange={flip}
            label={t("mobile.edu.myPlan.share", "Let my teachers see it")}
            hint={plan.shared ? t("mobile.edu.myPlan.sharedNote", "Your teachers can see this plan.") : t("mobile.edu.myPlan.privateNote", "Only you see this plan.")}
          />
        </>
      )}
    </View>
  );
}

/** A switch with its label, for "Let … see the plan". Also used on a child's plan. */
export function ShareRow({ value, onChange, label, hint, disabled }: { value: boolean; onChange: (v: boolean) => void; label: string; hint?: string; disabled?: boolean }) {
  const { spacing } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{label}</AppText>
        {hint ? (
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
            {hint}
          </AppText>
        ) : null}
      </View>
      <Toggle value={value} onValueChange={onChange} disabled={disabled} accessibilityLabel={label} />
    </View>
  );
}

function Line({ label, value }: { label: string; value: string | null }) {
  if (!value) return null;
  return (
    <View style={{ gap: 2 }}>
      <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.4, textTransform: "uppercase" }}>
        {label}
      </AppText>
      <AppText selectable style={{ fontSize: 14.5, lineHeight: 21 }}>
        {value}
      </AppText>
    </View>
  );
}

function PlanForm({ plan, onDone }: { plan: Ed.MyPlan; onDone: () => void }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const save = useSaveMyPlan();
  const [goals, setGoals] = useState(plan.goals ?? "");
  const [subjects, setSubjects] = useState(plan.subjects ?? "");
  const [hours, setHours] = useState(plan.hoursPerWeek ? String(plan.hoursPerWeek) : "");
  const [notes, setNotes] = useState(plan.notes ?? "");
  const [shared, setShared] = useState(plan.shared);
  const [error, setError] = useState<string | null>(null);
  const hoursNum = hours.trim() ? Number(hours.trim()) : null;
  const badHours = hoursNum !== null && (!Number.isInteger(hoursNum) || hoursNum < PLAN.hoursMin || hoursNum > PLAN.hoursMax);
  const busy = save.isPending;

  const submit = () => {
    if (badHours || busy) return;
    setError(null);
    save.mutate(
      { goals: goals.trim() || null, subjects: subjects.trim() || null, hoursPerWeek: hoursNum, notes: notes.trim() || null, shared },
      {
        onSuccess: () => {
          toast(t("mobile.edu.report.planSaved", "Plan saved."), "success");
          onDone();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <View style={{ gap: spacing.md }}>
      <TextField
        label={t("mobile.edu.report.goalsLabel", "Goals (optional)")}
        value={goals}
        onChangeText={(v) => setGoals(v.slice(0, PLAN.goalsMax))}
        multiline
        editable={!busy}
        placeholder={t("mobile.edu.myPlan.goalsPlaceholder", "e.g. Hold a conversation in Spanish by summer")}
        style={{ minHeight: 72 }}
      />
      <TextField
        label={t("mobile.edu.report.subjectsLabel", "Subjects (optional)")}
        value={subjects}
        onChangeText={(v) => setSubjects(v.slice(0, PLAN.subjectsMax))}
        editable={!busy}
        placeholder={t("mobile.edu.myPlan.subjectsPlaceholder", "e.g. Spanish, guitar, first aid")}
      />
      <TextField
        label={t("mobile.edu.report.hoursLabel", "Hours a week (optional)")}
        value={hours}
        onChangeText={(v) => setHours(v.replace(/[^0-9]/g, "").slice(0, 2))}
        keyboardType="number-pad"
        editable={!busy}
        placeholder={t("mobile.edu.report.hoursPlaceholder", "e.g. 10")}
        error={badHours ? t("mobile.edu.report.hoursRange", "From {min} to {max} hours.", { min: t.number(PLAN.hoursMin), max: t.number(PLAN.hoursMax) }) : undefined}
      />
      <TextField
        label={t("mobile.edu.report.notesLabel", "Notes (optional)")}
        value={notes}
        onChangeText={(v) => setNotes(v.slice(0, PLAN.notesMax))}
        multiline
        editable={!busy}
        placeholder={t("mobile.edu.report.notesPlaceholder", "Anything to keep in mind")}
        style={{ minHeight: 72 }}
      />
      <ShareRow
        value={shared}
        onChange={setShared}
        disabled={busy}
        label={t("mobile.edu.myPlan.share", "Let my teachers see it")}
        hint={t("mobile.edu.myPlan.shareHint", "The teachers of courses you're on see it next to your progress.")}
      />
      {error ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.danger }} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title={t("mobile.edu.materials.save", "Save")} icon="check" size="sm" loading={busy} disabled={badHours} onPress={submit} />
        <Button title={t("mobile.edu.cancel", "Cancel")} variant="secondary" size="sm" disabled={busy} onPress={onDone} />
      </View>
    </View>
  );
}
