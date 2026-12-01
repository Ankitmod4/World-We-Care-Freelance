import { useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { adminKey, isoDateOnly, reflectionsAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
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

function monthLabel(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
}

export default function ReflectionsCalendar() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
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
      const m = monthLabel(r.date);
      if (m !== current) {
        current = m;
        out.push({ type: "month", label: m, count: rows.filter((x) => monthLabel(x.date) === m).length });
      }
      out.push({ type: "row", row: r });
    }
    return out;
  }, [rows]);

  const save = useAdminMutation(
    (e: Editing) => {
      const body = { kind: e.kind, body: e.body.trim(), displayDate: e.date, isActive: e.isActive, ...(e.kind === "quote" && e.attribution.trim() ? { attribution: e.attribution.trim() } : {}) };
      return e.id ? reflectionsAdmin.update({ ...body, id: e.id }) : reflectionsAdmin.create(body);
    },
    { success: "Saved to the calendar ✨", invalidate: [key], onSuccess: () => setEditing(null) },
  );
  const toggle = useAdminMutation(
    (r: Row) => reflectionsAdmin.update({ kind: r.kind, id: r.id, body: r.body, displayDate: r.date, isActive: !r.isActive, ...(r.attribution ? { attribution: r.attribution } : {}) }),
    { success: "Updated.", invalidate: [key] },
  );
  const remove = useAdminMutation((r: Row) => reflectionsAdmin.remove({ kind: r.kind, id: r.id }), { success: "Deleted.", invalidate: [key] });

  const del = async (r: Row) => {
    const ok = await confirmAction({
      title: `Delete this ${r.kind}?`,
      message: r.kind === "question" && r.answers ? `${r.answers} members answered it. Their answers stay in their journals, without the question.` : "It disappears from that day.",
      confirmText: "Delete",
      destructive: true,
    });
    if (ok) remove.mutate(r);
  };

  const max = editing?.kind === "quote" ? 500 : 800;
  const taken = editing ? rows.some((r) => r.date === editing.date && r.id !== editing.id) && editing.kind === kind : false;
  const blocker = editing
    ? !editing.body.trim()
      ? "Write the text."
      : editing.body.trim().length > max
        ? `Keep it under ${max} characters.`
        : !DATE_RE.test(editing.date)
          ? "Use the date format YYYY-MM-DD."
          : taken
            ? `That day already has a ${editing.kind}.`
            : null
    : null;

  const today = todayUtc();

  return (
    <>
      <PageList<ListItem>
        area="journal"
        title="Daily reflections 🌤️"
        subtitle="One quote and one question per day (UTC). Latest 60 of each."
        action={{ label: "Add", icon: "add", onPress: () => setEditing({ kind, id: null, body: "", attribution: "", date: today, isActive: true }) }}
        controls={
          <SegmentedControl<Kind>
            options={[
              { value: "question", label: "❓ Questions", count: list.data?.questions.length },
              { value: "quote", label: "💬 Quotes", count: list.data?.quotes.length },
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
                      {new Date(`${item.row.date}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", timeZone: "UTC" })}
                    </AppText>
                  </View>
                  <AppText style={{ fontSize: 20, lineHeight: 26, fontWeight: "700" }}>{Number(item.row.date.slice(8, 10))}</AppText>
                  <AppText variant="micro" tone="muted" style={{ textTransform: "uppercase", letterSpacing: 0 }}>
                    {new Date(`${item.row.date}T00:00:00Z`).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" })}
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
                    {item.row.date === today ? <StatusPill label="Today" color={statusColors.success} /> : null}
                    {!item.row.isActive ? <StatusPill label="Off" color={statusColors.neutral} /> : null}
                    {item.row.answers !== undefined ? <StatusPill label={`${item.row.answers} answers`} color={a.color} /> : null}
                  </View>
                </View>
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
                <Button
                  title="Edit"
                  icon="edit"
                  variant="tonal"
                  size="sm"
                  color={a.color}
                  textColor={a.text}
                  onPress={() => setEditing({ kind: item.row.kind, id: item.row.id, body: item.row.body, attribution: item.row.attribution ?? "", date: item.row.date, isActive: item.row.isActive })}
                />
                <Button title={item.row.isActive ? "Turn off" : "Turn on"} icon={item.row.isActive ? "toggle-off" : "toggle-on"} variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={toggle.isPending} onPress={() => toggle.mutate(item.row)} />
                <Button title="Delete" icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={remove.isPending} onPress={() => void del(item.row)} />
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
              title={`No ${kind}s scheduled`}
              message="Members see today's quote and question on their profile and journal."
              color={a.color}
              actionLabel={`Add a ${kind}`}
              onAction={() => setEditing({ kind, id: null, body: "", attribution: "", date: today, isActive: true })}
            />
          )
        }
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }} onPress={() => setEditing(null)}>
          <Pressable onPress={() => undefined} style={{ width: "100%", maxWidth: 560, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {editing ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {editing.id ? "Edit" : "New"} {editing.kind}
                  </AppText>
                  <Pressable onPress={() => setEditing(null)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                {!editing.id ? (
                  <SegmentedControl<Kind>
                    options={[
                      { value: "question", label: "❓ Question" },
                      { value: "quote", label: "💬 Quote" },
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
                  label={editing.kind === "quote" ? "Quote" : "Question"}
                  value={editing.body}
                  onChangeText={(t) => setEditing({ ...editing, body: t })}
                  multiline
                  maxLength={max}
                  hint={`${editing.body.trim().length}/${max}`}
                  style={{ minHeight: 100, textAlignVertical: "top", paddingVertical: spacing.md }}
                />
                {editing.kind === "quote" ? <TextField label="Attribution (optional)" value={editing.attribution} onChangeText={(t) => setEditing({ ...editing, attribution: t })} placeholder="Maya Angelou" /> : null}
                <TextField label="Day (UTC)" value={editing.date} onChangeText={(t) => setEditing({ ...editing, date: t })} placeholder="YYYY-MM-DD" maxLength={10} keyboardType="numbers-and-punctuation" leading={<Icon name="event" size={20} />} />
                <Checkbox checked={editing.isActive} onChange={(c) => setEditing({ ...editing, isActive: c })} label="Show it on that day" />
                {blocker ? (
                  <AppText variant="caption" tone="danger">
                    {blocker}
                  </AppText>
                ) : null}
                <GradientButton title="Save" loadingTitle="Saving…" loading={save.isPending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => save.mutate(editing)} />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
