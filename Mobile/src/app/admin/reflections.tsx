import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { adminKey, isoDateOnly, reflectionsAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT, type TFunction } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  dateToWallDay,
  DateTimeField,
  EmptyState,
  ErrorView,
  GradientButton,
  GroupHeading,
  Icon,
  LoadingView,
  PageList,
  SegmentedControl,
  StatusPill,
  TextField,
} from "@/ui";

type Kind = "quote" | "question";

interface Row {
  kind: Kind;
  id: string;
  body: string;
  attribution: string | null;
  date: string;
  isActive: boolean;
  answers?: number;
}

type ListItem = { type: "month"; label: string; count: number } | { type: "row"; row: Row };

interface Editing {
  kind: Kind;
  id: string | null;
  body: string;
  attribution: string;
  date: string;
  isActive: boolean;
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const todayUtc = () => new Date().toISOString().slice(0, 10);

function monthLabel(date: string, t: TFunction): string {
  return t.date(`${date}T00:00:00Z`, { month: "long", year: "numeric", timeZone: "UTC" });
}

export default function ReflectionsCalendar() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const a = useArea("journal");
  const [kind, setKind] = useState<Kind>("question");
  const [editing, setEditing] = useState<Editing | null>(null);
  const key = adminKey("reflections");
  const list = useAdminQuery(key, reflectionsAdmin.list);

  const rows = useMemo<Row[]>(() => {
    const d = list.data;
    if (!d) return [];
    return kind === "quote"
      ? d.quotes.map((q) => ({ kind, id: q.id, body: q.body, attribution: q.attribution, date: isoDateOnly(q.displayDate), isActive: q.isActive }))
      : d.questions.map((q) => ({ kind, id: q.id, body: q.body, attribution: null, date: isoDateOnly(q.displayDate), isActive: q.isActive, answers: q._count.reflections }));
  }, [list.data, kind]);

  const items = useMemo<ListItem[]>(() => {
    const out: ListItem[] = [];
    let current = "";
    for (const r of rows) {
      const m = monthLabel(r.date, t);
      if (m !== current) {
        current = m;
        out.push({ type: "month", label: m, count: rows.filter((x) => monthLabel(x.date, t) === m).length });
      }
      out.push({ type: "row", row: r });
    }
    return out;
  }, [rows, t]);

  const save = useAdminMutation(
    (e: Editing) => {
      const body = { kind: e.kind, body: e.body.trim(), displayDate: e.date, isActive: e.isActive, ...(e.kind === "quote" && e.attribution.trim() ? { attribution: e.attribution.trim() } : {}) };
      return e.id ? reflectionsAdmin.update({ ...body, id: e.id }) : reflectionsAdmin.create(body);
    },
    { success: t("mobile.admin.reflections.saved", "Saved to the calendar ✨"), invalidate: [key], onSuccess: () => setEditing(null) },
  );
  const toggle = useAdminMutation(
    (r: Row) => reflectionsAdmin.update({ kind: r.kind, id: r.id, body: r.body, displayDate: r.date, isActive: !r.isActive, ...(r.attribution ? { attribution: r.attribution } : {}) }),
    { success: t("mobile.admin.reflections.updated", "Updated."), invalidate: [key] },
  );
  const remove = useAdminMutation((r: Row) => reflectionsAdmin.remove({ kind: r.kind, id: r.id }), { success: t("mobile.admin.reflections.deleted", "Deleted."), invalidate: [key] });

  const del = async (r: Row) => {
    const ok = await confirmAction({
      title: r.kind === "quote" ? t("mobile.admin.reflections.deleteQuoteTitle", "Delete this quote?") : t("mobile.admin.reflections.deleteQuestionTitle", "Delete this question?"),
      message:
        r.kind === "question" && r.answers
          ? t.plural("mobile.admin.reflections.deleteAnswered", r.answers, {
              one: "{count} member answered it. Their answers stay in their journals, without the question.",
              other: "{count} members answered it. Their answers stay in their journals, without the question.",
            })
          : t("mobile.admin.reflections.deleteMessage", "It disappears from that day."),
      confirmText: t("mobile.admin.reflections.delete", "Delete"),
      destructive: true,
    });
    if (ok) remove.mutate(r);
  };

  const max = editing?.kind === "quote" ? 500 : 800;
  const taken = editing ? rows.some((r) => r.date === editing.date && r.id !== editing.id) && editing.kind === kind : false;
  const blocker = editing
    ? !editing.body.trim()
      ? t("mobile.admin.reflections.textRequired", "Write the text.")
      : editing.body.trim().length > max
        ? t("mobile.admin.reflections.tooLong", "Keep it under {max} characters.", { max: t.number(max) })
        : !DATE_RE.test(editing.date)
          ? t("mobile.admin.reflections.dateFormat", "Use the date format YYYY-MM-DD.")
          : taken
            ? editing.kind === "quote"
              ? t("mobile.admin.reflections.dayTakenQuote", "That day already has a quote.")
              : t("mobile.admin.reflections.dayTakenQuestion", "That day already has a question.")
            : null
    : null;

  const today = todayUtc();

  return (
    <>
      <PageList<ListItem>
        area="journal"
        title={t("mobile.admin.reflections.title", "Daily reflections 🌤️")}
        subtitle={t("mobile.admin.reflections.subtitle", "One quote and one question per day (UTC). Latest 60 of each.")}
        action={{ label: t("mobile.admin.reflections.add", "Add"), icon: "add", onPress: () => setEditing({ kind, id: null, body: "", attribution: "", date: today, isActive: true }) }}
        controls={
          <SegmentedControl<Kind>
            options={[
              { value: "question", label: t("mobile.admin.reflections.tabQuestions", "❓ Questions"), count: list.data?.questions.length },
              { value: "quote", label: t("mobile.admin.reflections.tabQuotes", "💬 Quotes"), count: list.data?.quotes.length },
            ]}
            value={kind}
            onChange={setKind}
            color={a.strong}
          />
        }
        data={items}
        keyExtractor={(it) => (it.type === "month" ? `m-${it.label}` : it.row.id)}
        renderItem={({ item }) =>
          item.type === "month" ? (
            <View style={{ paddingTop: spacing.md }}>
              <GroupHeading label={item.label} count={item.count} color={a.text} />
            </View>
          ) : (
            <Card color={a.color} tinted={item.row.date === today}>
              <View style={{ flexDirection: "row", gap: spacing.md }}>
                <View style={{ width: 52, borderRadius: radius.md, overflow: "hidden", borderWidth: 1, borderColor: colors.border, alignItems: "center", backgroundColor: colors.surface }}>
                  <View style={{ alignSelf: "stretch", backgroundColor: a.strong, paddingVertical: 2 }}>
                    <AppText variant="micro" align="center" style={{ color: colors.onHero, textTransform: "uppercase" }}>
                      {t.date(`${item.row.date}T00:00:00Z`, { month: "short", timeZone: "UTC" })}
                    </AppText>
                  </View>
                  <AppText style={{ fontSize: 20, lineHeight: 26, fontWeight: "700" }}>{Number(item.row.date.slice(8, 10))}</AppText>
                  <AppText variant="micro" tone="muted" style={{ textTransform: "uppercase", letterSpacing: 0 }}>
                    {t.date(`${item.row.date}T00:00:00Z`, { weekday: "short", timeZone: "UTC" })}
                  </AppText>
                </View>
                <View style={{ flex: 1, gap: spacing.xs }}>
                  <AppText style={kind === "quote" ? { fontStyle: "italic" } : undefined}>{kind === "quote" ? `“${item.row.body}”` : item.row.body}</AppText>
                  {item.row.attribution ? (
                    <AppText variant="caption" tone="muted">
                      — {item.row.attribution}
                    </AppText>
                  ) : null}
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
                    {item.row.date === today ? <StatusPill label={t("mobile.admin.reflections.today", "Today")} color={statusColors.success} /> : null}
                    {!item.row.isActive ? <StatusPill label={t("mobile.admin.reflections.off", "Off")} color={statusColors.neutral} /> : null}
                    {item.row.answers !== undefined ? <StatusPill label={t.plural("mobile.admin.reflections.answers", item.row.answers, { one: "{count} answer", other: "{count} answers" })} color={a.color} /> : null}
                  </View>
                </View>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
                <Button
                  title={t("mobile.admin.reflections.edit", "Edit")}
                  icon="edit"
                  variant="tonal"
                  size="sm"
                  color={a.color}
                  textColor={a.text}
                  onPress={() => setEditing({ kind: item.row.kind, id: item.row.id, body: item.row.body, attribution: item.row.attribution ?? "", date: item.row.date, isActive: item.row.isActive })}
                />
                <Button title={item.row.isActive ? t("mobile.admin.reflections.turnOff", "Turn off") : t("mobile.admin.reflections.turnOn", "Turn on")} icon={item.row.isActive ? "toggle-off" : "toggle-on"} variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={toggle.isPending} onPress={() => toggle.mutate(item.row)} />
                <Button title={t("mobile.admin.reflections.delete", "Delete")} icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={remove.isPending} onPress={() => void del(item.row)} />
              </View>
            </Card>
          )
        }
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingView />
          ) : list.isError ? (
            <ErrorView error={list.error} onRetry={() => list.refetch()} />
          ) : (
            <EmptyState
              emoji="🌤️"
              title={kind === "quote" ? t("mobile.admin.reflections.emptyQuotes", "No quotes scheduled") : t("mobile.admin.reflections.emptyQuestions", "No questions scheduled")}
              message={t("mobile.admin.reflections.emptyHint", "Members see today's quote and question on their profile and journal.")}
              color={a.color}
              actionLabel={kind === "quote" ? t("mobile.admin.reflections.addQuote", "Add a quote") : t("mobile.admin.reflections.addQuestion", "Add a question")}
              onAction={() => setEditing({ kind, id: null, body: "", attribution: "", date: today, isActive: true })}
            />
          )
        }
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
          onPress={() => setEditing(null)}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.ui.close", "Close")}
        >
          <Pressable onPress={() => undefined} accessible={false} style={{ width: "100%", maxWidth: 560, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {editing ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {editing.kind === "quote"
                      ? editing.id
                        ? t("mobile.admin.reflections.editQuote", "Edit quote")
                        : t("mobile.admin.reflections.newQuote", "New quote")
                      : editing.id
                        ? t("mobile.admin.reflections.editQuestion", "Edit question")
                        : t("mobile.admin.reflections.newQuestion", "New question")}
                  </AppText>
                  <Pressable onPress={() => setEditing(null)} accessibilityRole="button" accessibilityLabel={t("mobile.admin.reflections.close", "Close")} hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                {!editing.id ? (
                  <SegmentedControl<Kind>
                    options={[
                      { value: "question", label: t("mobile.admin.reflections.kindQuestion", "❓ Question") },
                      { value: "quote", label: t("mobile.admin.reflections.kindQuote", "💬 Quote") },
                    ]}
                    value={editing.kind}
                    onChange={(k) => {
                      setKind(k);
                      setEditing({ ...editing, kind: k });
                    }}
                    color={a.strong}
                  />
                ) : null}
                <TextField
                  label={editing.kind === "quote" ? t("mobile.admin.reflections.quote", "Quote") : t("mobile.admin.reflections.question", "Question")}
                  value={editing.body}
                  onChangeText={(v) => setEditing({ ...editing, body: v })}
                  multiline
                  maxLength={max}
                  hint={`${editing.body.trim().length}/${max}`}
                  style={{ minHeight: 100, textAlignVertical: "top", paddingVertical: spacing.md }}
                />
                {editing.kind === "quote" ? <TextField label={t("mobile.admin.reflections.attribution", "Attribution (optional)")} value={editing.attribution} onChangeText={(v) => setEditing({ ...editing, attribution: v })} placeholder="Maya Angelou" /> : null}
                <DateTimeField
                  label={t("mobile.admin.reflections.day", "Day (UTC)")}
                  mode="date"
                  timeZone="UTC"
                  value={DATE_RE.test(editing.date) ? new Date(`${editing.date}T00:00:00Z`) : null}
                  onChange={(d) => setEditing({ ...editing, date: d ? dateToWallDay(d, "UTC") : "" })}
                  color={a.strong}
                />
                <Checkbox checked={editing.isActive} onChange={(c) => setEditing({ ...editing, isActive: c })} label={t("mobile.admin.reflections.showOnDay", "Show it on that day")} />
                {blocker ? (
                  <AppText variant="caption" tone="danger">
                    {blocker}
                  </AppText>
                ) : null}
                <GradientButton title={t("mobile.admin.reflections.save", "Save")} loadingTitle={t("mobile.admin.reflections.saving", "Saving…")} loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => save.mutate(editing)} />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
