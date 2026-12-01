import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { useLocalSearchParams } from "expo-router";
import {
  adminKey,
  CATEGORY_FEATURES,
  categoriesAdmin,
  type AdminCategoryInput,
  type AdminCategoryRow,
  type CategoryKind,
  useAdminMutation,
  useAdminQuery,
} from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme, type AreaName } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorView,
  GradientButton,
  Icon,
  LoadingView,
  PageList,
  StatusPill,
  TextField,
} from "@/ui";

const KINDS: Record<CategoryKind, { title: string; noun: string; area: AreaName; emoji: string }> = {
  article: { title: "Article categories 🗂️", noun: "articles", area: "journal", emoji: "📄" },
  event: { title: "Event categories 🏷️", noun: "events", area: "events", emoji: "📅" },
  gratitude: { title: "Gratitude categories 💛", noun: "entries", area: "notifications", emoji: "💛" },
  hero: { title: "Hero categories ⭐", noun: "heroes", area: "social", emoji: "⭐" },
  live: { title: "Live categories 🎥", noun: "streams", area: "live", emoji: "🎥" },
  campaign: { title: "Campaign categories 📣", noun: "campaigns", area: "campaigns", emoji: "📣" },
  petition: { title: "Petition categories 📜", noun: "petitions", area: "petitions", emoji: "📜" },
};

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const EMPTY: AdminCategoryInput = { name: "", description: null, emoji: null, color: null, sortOrder: 0, isActive: true };

function isKind(v: string | undefined): v is CategoryKind {
  return v === "article" || v === "event" || v === "gratitude" || v === "hero" || v === "live" || v === "campaign" || v === "petition";
}

export default function CategoriesScreen() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ kind: string }>();
  const kind: CategoryKind = isKind(params.kind) ? params.kind : "article";
  const meta = KINDS[kind];
  const features = CATEGORY_FEATURES[kind];
  const a = useArea(meta.area);
  const key = adminKey("categories", kind);
  const list = useAdminQuery(key, () => categoriesAdmin.list(kind));

  const [editing, setEditing] = useState<{ id: string | null; v: AdminCategoryInput } | null>(null);

  const save = useAdminMutation(
    ({ id, v }: { id: string | null; v: AdminCategoryInput }) => (id ? categoriesAdmin.update(kind, id, v) : categoriesAdmin.create(kind, v)),
    { success: "Category saved ✨", invalidate: [key], onSuccess: () => setEditing(null) },
  );
  const toggle = useAdminMutation((c: AdminCategoryRow) => categoriesAdmin.update(kind, c.id, { ...toInput(c), isActive: !c.isActive }), {
    success: "Updated.",
    invalidate: [key],
  });
  const remove = useAdminMutation((id: string) => categoriesAdmin.remove(kind, id), {
    success: (r) => (r.orphaned ? `Deleted. ${r.orphaned} entr${r.orphaned === 1 ? "y is" : "ies are"} now uncategorised.` : "Category deleted."),
    invalidate: [key],
  });

  function toInput(c: AdminCategoryRow): AdminCategoryInput {
    return {
      name: c.name,
      description: c.description,
      emoji: c.emoji,
      color: c.color ?? null,
      sortOrder: c.sortOrder,
      isActive: c.isActive ?? true,
    };
  }

  const del = async (c: AdminCategoryRow) => {
    const ok = await confirmAction({
      title: `Delete “${c.name}”?`,
      message: c.count ? `${c.count} ${meta.noun} use it. They are kept but lose this category.` : "Nothing uses it yet.",
      confirmText: "Delete",
      destructive: true,
    });
    if (ok) remove.mutate(c.id);
  };

  const v = editing?.v;
  const errors = v
    ? {
        name: !v.name.trim() ? "Name is required." : undefined,
        color: features.color && v.color && !HEX_RE.test(v.color) ? "Use a hex colour like #14B8A6." : undefined,
      }
    : {};
  const invalid = !!errors.name || !!errors.color;
  const patch = (p: Partial<AdminCategoryInput>) => setEditing((e) => (e ? { ...e, v: { ...e.v, ...p } } : e));

  return (
    <>
      <PageList
        area={meta.area}
        title={meta.title}
        subtitle={list.data ? `${list.data.length} categor${list.data.length === 1 ? "y" : "ies"} · sorted by order, then name` : undefined}
        action={{ label: "New", icon: "add", onPress: () => setEditing({ id: null, v: { ...EMPTY, sortOrder: (list.data?.length ?? 0) * 10 } }) }}
        data={list.data ?? []}
        keyExtractor={(c) => c.id}
        renderItem={({ item: c }) => {
          const tint = c.color && HEX_RE.test(c.color) && c.color.length === 7 ? c.color : a.color;
          return (
            <Card color={tint}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(tint, "26") }}>
                  <AppText style={{ fontSize: 22, lineHeight: 28 }}>{c.emoji ?? meta.emoji}</AppText>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="cardTitle">{c.name}</AppText>
                  {c.description ? (
                    <AppText variant="caption" tone="muted" numberOfLines={2}>
                      {c.description}
                    </AppText>
                  ) : null}
                  <AppText variant="caption" style={{ color: colors.textSubtle }}>
                    {c.count} {meta.noun}
                    {c.secondary ? ` · ${c.secondary.value} ${c.secondary.label}` : ""} · order {c.sortOrder} · /{c.slug}
                  </AppText>
                </View>
                {c.isActive === false ? <StatusPill label="Hidden" color={statusColors.neutral} /> : null}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
                <Button title="Edit" icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => setEditing({ id: c.id, v: toInput(c) })} />
                {features.active ? (
                  <Button
                    title={c.isActive === false ? "Show in pickers" : "Hide from pickers"}
                    icon={c.isActive === false ? "visibility" : "visibility-off"}
                    variant="tonal"
                    size="sm"
                    color={a.color}
                    textColor={a.text}
                    disabled={toggle.isPending}
                    onPress={() => toggle.mutate(c)}
                  />
                ) : null}
                <Button title="Delete" icon="delete-outline" variant="ghost" size="sm" color={colors.danger} disabled={remove.isPending} onPress={() => void del(c)} />
              </View>
            </Card>
          );
        }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingView />
          ) : list.isError ? (
            <ErrorView error={list.error} onRetry={() => list.refetch()} />
          ) : (
            <EmptyState emoji={meta.emoji} title="No categories yet" message={`Create one so members can file their ${meta.noun}.`} color={a.color} actionLabel="New category" onAction={() => setEditing({ id: null, v: EMPTY })} />
          )
        }
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }} onPress={() => setEditing(null)}>
          <Pressable
            onPress={() => undefined}
            style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}
          >
            {v ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {editing?.id ? "Edit category" : "New category"}
                  </AppText>
                  <Pressable onPress={() => setEditing(null)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  <View style={{ width: 96 }}>
                    <TextField label="Emoji" value={v.emoji ?? ""} onChangeText={(t) => patch({ emoji: t.trim() ? t : null })} placeholder="🙂" maxLength={8} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <TextField label="Name" value={v.name} onChangeText={(t) => patch({ name: t })} error={errors.name} hint={editing?.id ? "Renaming changes the URL slug." : undefined} />
                  </View>
                </View>
                <TextField label="Description" value={v.description ?? ""} onChangeText={(t) => patch({ description: t.trim() ? t : null })} multiline placeholder="Optional" />
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  {features.color ? (
                    <View style={{ flex: 1 }}>
                      <TextField
                        label="Colour"
                        value={v.color ?? ""}
                        onChangeText={(t) => patch({ color: t.trim() ? t.trim() : null })}
                        placeholder="#14B8A6"
                        autoCapitalize="none"
                        error={errors.color}
                        leading={<View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: v.color && HEX_RE.test(v.color) ? v.color : colors.border }} />}
                      />
                    </View>
                  ) : null}
                  <View style={{ width: 120 }}>
                    <TextField label="Order" value={String(v.sortOrder)} onChangeText={(t) => patch({ sortOrder: Number(t.replace(/[^\d-]/g, "")) || 0 })} keyboardType="number-pad" />
                  </View>
                </View>
                {features.active ? <Checkbox checked={v.isActive} onChange={(c) => patch({ isActive: c })} label="Show in members' pickers" /> : null}
                {features.active && !editing?.id && (kind === "gratitude" || kind === "hero") ? (
                  <AppText variant="caption" tone="muted">
                    New categories start visible; you can hide them after saving.
                  </AppText>
                ) : null}
                <GradientButton
                  title={editing?.id ? "Save category" : "Create category"}
                  loadingTitle="Saving…"
                  loading={save.isPending}
                  disabled={invalid}
                  gradient={[a.strong, a.deep]}
                  onPress={() => editing && save.mutate({ id: editing.id, v: { ...v, name: v.name.trim() } })}
                />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
