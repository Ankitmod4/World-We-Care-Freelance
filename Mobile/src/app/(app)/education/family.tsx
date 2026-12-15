/**
 * Your family: GET / POST /api/user/education/students,
 * PATCH / DELETE /api/user/education/students/[id] → { children }.
 *
 * Accounts are 18+, so children learn through their parent's account: a
 * child is a first name and a birth year (ages 3 to 17, up to 10). Top to
 * bottom: how it works, the children (change, remove: their enrolments end)
 * and the add form. Enrol a child from a course page ("Who is this for?").
 *
 * "Plans and reports": for each child, a homeschooling plan (goals, subjects,
 * hours a week, notes) and their report: courses with progress, hours of
 * class this week against the plan, next classes, attendance and work.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { CavalryNotice } from "@/features/cavalry";
import { ChildReportCard, FAMILY_LIMITS, childBirthYears, eduRoutes, useAddChild, useChildren, useRemoveChild, useUpdateChild } from "@/features/education";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, ErrorView, GroupHeading, Icon, LoadingView, Page, SelectField, TextField, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

export default function FamilyScreen() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useChildren();
  // null = no form; "new" = adding; otherwise the id of the child being changed.
  const [form, setForm] = useState<string | null>(null);
  const children = q.data;

  const header = {
    area: "library" as const,
    title: t("mobile.edu.family.title", "Your children"),
    subtitle: t("mobile.edu.family.subtitle", "Enrol them in courses for young people"),
    back: true,
  };

  if (!children) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {q.isError ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : <LoadingView />}
      </Page>
    );
  }

  const full = children.length >= FAMILY_LIMITS.maxChildren;
  const editing = form && form !== "new" ? children.find((c) => c.id === form) : undefined;

  return (
    <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <CavalryNotice tone="neutral" icon="info-outline" title={t("mobile.edu.family.howTitle", "How it works")}>
        {t(
          "mobile.edu.family.howBody",
          "Children learn through your account. Teachers only ever contact you, never your child. We only keep your child's first name and birth year.",
        )}
      </CavalryNotice>

      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <GroupHeading label={t("mobile.edu.family.children", "Children")} count={children.length || undefined} />
          </View>
          {form === null && !full && children.length ? (
            <Button title={t("mobile.edu.family.add", "Add a child")} icon="add" variant="ghost" size="sm" onPress={() => setForm("new")} />
          ) : null}
        </View>

        {form === "new" || (!children.length && form === null) ? (
          <ChildForm onDone={() => setForm(null)} first={!children.length} />
        ) : null}
        {editing ? <ChildForm key={editing.id} editing={editing} onDone={() => setForm(null)} /> : null}

        {children.length ? (
          <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
            {children.map((c, i) => (
              <ChildRow key={c.id} child={c} divider={i < children.length - 1} busy={form !== null} onEdit={() => setForm(c.id)} />
            ))}
          </View>
        ) : null}

        {full ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.edu.family.full", "You've added {count} children, the most one account can have.", { count: t.number(FAMILY_LIMITS.maxChildren) })}
          </AppText>
        ) : null}
      </View>

      {children.length ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={t("mobile.edu.report.heading", "Plans and reports")} />
          {children.map((c) => (
            <ChildReportCard key={c.id} child={c} startOpen={children.length === 1} />
          ))}
        </View>
      ) : null}

      {children.length ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.edu.family.enrolHint", "To enrol a child, open a course for teenagers, children or all ages and choose them under “Who is this for?”.")}
        </AppText>
      ) : null}
      {children.length ? <Button title={t("mobile.edu.browse", "Browse courses")} icon="search" variant="secondary" onPress={() => eduRoutes.courses()} /> : null}
    </Page>
  );
}

/** "Age 7–8 · born 2018 · in 2 courses" */
function useChildLine() {
  const t = useT();
  return (c: Ed.ChildProfile) =>
    [
      c.ageMin === c.ageMax ? t("mobile.edu.family.age", "Age {age}", { age: t.number(c.ageMax) }) : t("mobile.edu.family.ageRange", "Age {min}–{max}", { min: t.number(c.ageMin), max: t.number(c.ageMax) }),
      t("mobile.edu.family.born", "born {year}", { year: String(c.birthYear) }),
      c.activeEnrollments ? t.plural("mobile.edu.family.inCourses", c.activeEnrollments, { one: "in {count} course", other: "in {count} courses" }) : null,
    ]
      .filter(Boolean)
      .join(" · ");
}

function ChildRow({ child, divider, busy, onEdit }: { child: Ed.ChildProfile; divider: boolean; busy: boolean; onEdit: () => void }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const line = useChildLine();
  const remove = useRemoveChild();

  const drop = async () => {
    const ok = await confirmAction({
      title: t("mobile.edu.family.removeTitle", "Remove {name}?", { name: child.name }),
      message: child.activeEnrollments
        ? t.plural(
            "mobile.edu.family.removeEnrolled",
            child.activeEnrollments,
            {
              one: "Their profile is deleted and their place on {count} course ends. Their teacher is no longer able to see them.",
              other: "Their profile is deleted and their places on {count} courses end. Their teachers are no longer able to see them.",
            },
          )
        : t("mobile.edu.family.removeMessage", "Their profile is deleted. You can add them again later."),
      confirmText: t("mobile.edu.family.remove", "Remove"),
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(child.id, {
      onSuccess: () => toast(t("mobile.edu.family.removed", "{name} was removed.", { name: child.name }), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.md - 2,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
      <Avatar name={child.name} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }} numberOfLines={1}>
          {child.name}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }} numberOfLines={2}>
          {line(child)}
        </AppText>
      </View>
      <View style={{ flexDirection: "row", gap: spacing.xs }}>
        <RowAction icon="edit" label={t("mobile.edu.family.editA11y", "Change {name}", { name: child.name })} disabled={busy} onPress={onEdit} />
        <RowAction icon="delete-outline" label={t("mobile.edu.family.removeA11y", "Remove {name}", { name: child.name })} disabled={remove.isPending} onPress={() => void drop()} />
      </View>
    </View>
  );
}

function RowAction({ icon, label, onPress, disabled }: { icon: "edit" | "delete-outline"; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      style={({ pressed }) => ({ padding: 6, opacity: disabled ? 0.4 : pressed ? 0.6 : 1 })}
    >
      <Icon name={icon} size={19} color={colors.textMuted} />
    </Pressable>
  );
}

/** Add a child, or change one (only what changed is sent). */
function ChildForm({ editing, onDone, first }: { editing?: Ed.ChildProfile; onDone: () => void; first?: boolean }) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const add = useAddChild();
  const update = useUpdateChild();
  const [name, setName] = useState(editing?.name ?? "");
  const [year, setYear] = useState(editing ? String(editing.birthYear) : "");
  const [error, setError] = useState<string | null>(null);
  const busy = add.isPending || update.isPending;

  const years = childBirthYears();
  // Keep a saved year that has since aged out, so the field still shows it.
  if (editing && !years.includes(editing.birthYear)) years.push(editing.birthYear);
  const thisYear = new Date().getUTCFullYear();
  const options = years.map((y) => ({
    value: String(y),
    label: String(y),
    hint: t("mobile.edu.family.yearHint", "Age {min}–{max} this year", { min: t.number(thisYear - y - 1), max: t.number(thisYear - y) }),
  }));

  const clean = name.trim();
  const canSave = !!clean && !!year && (!editing || clean !== editing.name || Number(year) !== editing.birthYear);

  const save = () => {
    if (!canSave || busy) return;
    setError(null);
    const birthYear = Number(year);
    const onError = (err: unknown) => setError(errorMessage(err));
    if (editing) {
      const body: Partial<Ed.ChildInput> = {};
      if (clean !== editing.name) body.name = clean;
      if (birthYear !== editing.birthYear) body.birthYear = birthYear;
      update.mutate(
        { id: editing.id, body },
        {
          onSuccess: () => {
            toast(t("mobile.edu.family.saved", "Saved."), "success");
            onDone();
          },
          onError,
        },
      );
    } else {
      add.mutate(
        { name: clean, birthYear },
        {
          onSuccess: () => {
            toast(t("mobile.edu.family.added", "{name} was added. You can enrol them from a course page.", { name: clean }), "success");
            setName("");
            setYear("");
            onDone();
          },
          onError,
        },
      );
    }
  };

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <AppText variant="cardTitle" accessibilityRole="header">
        {editing
          ? t("mobile.edu.family.editTitle", "Change {name}", { name: editing.name })
          : first
            ? t("mobile.edu.family.addFirstTitle", "Add your child")
            : t("mobile.edu.family.addTitle", "Add a child")}
      </AppText>
      <TextField
        label={t("mobile.edu.family.name", "First name or nickname")}
        value={name}
        onChangeText={(v) => setName(v.slice(0, FAMILY_LIMITS.nameMax))}
        maxLength={FAMILY_LIMITS.nameMax}
        autoCapitalize="words"
        autoComplete="off"
        placeholder={t("mobile.edu.family.namePlaceholder", "e.g. Mia")}
        hint={t("mobile.edu.family.nameHint", "Just a first name. No surname needed.")}
      />
      <SelectField
        label={t("mobile.edu.family.birthYear", "Birth year")}
        value={year}
        options={options}
        onChange={setYear}
        placeholder={t("mobile.edu.family.birthYearPlaceholder", "Choose a year")}
        hint={t("mobile.edu.family.birthYearHint", "For ages {min} to {max}. Adults learn on their own account.", {
          min: t.number(FAMILY_LIMITS.minAge),
          max: t.number(FAMILY_LIMITS.maxAge),
        })}
      />
      {error ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.danger }} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button
          title={editing ? t("mobile.edu.family.save", "Save") : t("mobile.edu.family.addButton", "Add child")}
          icon={editing ? "check" : "add"}
          size="sm"
          loading={busy}
          disabled={!canSave}
          onPress={save}
        />
        {first && !editing ? null : <Button title={t("mobile.edu.family.cancel", "Cancel")} variant="secondary" size="sm" disabled={busy} onPress={onDone} />}
      </View>
    </View>
  );
}
