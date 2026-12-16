/**
 * Group categories (community.groups): what a group is about. Members pick
 * one when they create a group and browse groups by them.
 *
 * Shaped like the other category editors (admin/categories/[kind]). The
 * thing to get right is delete: the server refuses it while any group, of
 * any status, is filed under the category, so the row says how many there
 * are, and Retire sits beside it doing what is usually wanted: stop
 * offering it, and keep it on the groups that have it.
 */
import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { adminKey, groupsAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, Emoji, EmptyState, ErrorView, GradientButton, Icon, LoadingView, PageList, StatusPill, TextField } from "@/ui";
import type { AdminContent as AC } from "@/types/api-types";

const HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const NAME_MAX = 80;
const DESC_MAX = 300;

interface Draft {
  name: string;
  description: string | null;
  emoji: string | null;
  color: string | null;
  sortOrder: number;
  isActive: boolean;
}

const EMPTY: Draft = { name: "", description: null, emoji: null, color: null, sortOrder: 0, isActive: true };

function toDraft(c: AC.AdminGroupCategory): Draft {
  return { name: c.name, description: c.description, emoji: c.emoji, color: c.color, sortOrder: c.sortOrder, isActive: c.isActive };
}

function toBody(v: Draft): AC.AdminGroupCategoryInput {
  return {
    name: v.name.trim(),
    description: v.description?.trim() || null,
    emoji: v.emoji?.trim() || null,
    color: v.color?.trim() || null,
    sortOrder: v.sortOrder,
    isActive: v.isActive,
  };
}

export default function GroupCategories() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const a = useArea("admin");
  const key = adminKey("group-categories");
  const list = useAdminQuery(key, () => groupsAdmin.categories().then((r) => r.categories));
  const [editing, setEditing] = useState<{ id: string | null; v: Draft } | null>(null);

  // The review queue shows category names, so refresh it too.
  const refresh = [key, ["admin", "groups"], ["admin", "group-row"]];
  const save = useAdminMutation(
    ({ id, v }: { id: string | null; v: Draft }) => (id ? groupsAdmin.updateCategory(id, toBody(v)) : groupsAdmin.createCategory(toBody(v))),
    { success: t("mobile.admin.groups.catSaved", "Category saved"), invalidate: refresh, onSuccess: () => setEditing(null) },
  );
  const toggle = useAdminMutation((c: AC.AdminGroupCategory) => groupsAdmin.updateCategory(c.id, { isActive: !c.isActive }).then(() => c), {
    success: (c) =>
      c.isActive
        ? t("mobile.admin.groups.catRetiredToast", "Retired. Groups filed under it keep it.")
        : t("mobile.admin.groups.catRestoredToast", "Offered again."),
    invalidate: refresh,
  });
  const remove = useAdminMutation((id: string) => groupsAdmin.removeCategory(id), {
    success: t("mobile.admin.groups.catDeleted", "Category deleted."),
    invalidate: refresh,
  });

  const del = async (c: AC.AdminGroupCategory) => {
    const ok = await confirmAction({
      title: t("mobile.admin.groups.catDeleteTitle", "Delete “{name}”?", { name: c.name }),
      message: t("mobile.admin.groups.catDeleteMessage", "No group uses it. This can't be undone."),
      confirmText: t("mobile.admin.groups.catDelete", "Delete"),
      destructive: true,
    });
    if (ok) remove.mutate(c.id);
  };

  const cats = list.data ?? [];
  const noneActive = !!list.data && !cats.some((c) => c.isActive);
  const v = editing?.v;
  const errors = v
    ? {
        name: !v.name.trim()
          ? t("mobile.admin.groups.catNameRequired", "Give the category a name.")
          : v.name.trim().length > NAME_MAX
            ? t("mobile.admin.groups.catNameTooLong", "Keep the name under {max} characters.", { max: t.number(NAME_MAX) })
            : undefined,
        description:
          (v.description ?? "").trim().length > DESC_MAX
            ? t("mobile.admin.groups.catDescriptionTooLong", "Keep the description under {max} characters.", { max: t.number(DESC_MAX) })
            : undefined,
        color: v.color && !HEX_RE.test(v.color) ? t("mobile.admin.groups.catBadColour", "Write the colour as a hex code, like #0ea5e9.") : undefined,
      }
    : {};
  const invalid = !!errors.name || !!errors.description || !!errors.color;
  const patch = (p: Partial<Draft>) => setEditing((e) => (e ? { ...e, v: { ...e.v, ...p } } : e));
  const startNew = () => setEditing({ id: null, v: { ...EMPTY, sortOrder: cats.length * 10 } });

  return (
    <>
      <PageList
        area="admin"
        title={t("mobile.admin.groups.catTitle", "Group categories")}
        subtitle={
          list.data
            ? t.plural("mobile.admin.groups.catSubtitle", cats.length, { one: "{count} category · sorted by order, then name", other: "{count} categories · sorted by order, then name" })
            : t("mobile.admin.groups.catSubtitleLoading", "What a group is about")
        }
        action={{ label: t("mobile.admin.groups.catNew", "New"), icon: "add", onPress: startNew }}
        intro={
          noneActive ? (
            <Card color={statusColors.warning} tinted>
              <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
                <Icon name="warning-amber" size={18} color={statusColors.warning} />
                <AppText style={{ flex: 1 }}>
                  {t("mobile.admin.groups.catNoneActive", "No active categories. Members can't create a group until there is at least one.")}
                </AppText>
              </View>
            </Card>
          ) : undefined
        }
        data={cats}
        keyExtractor={(c) => c.id}
        renderItem={({ item: c }) => {
          const tint = c.color && /^#[0-9a-fA-F]{6}$/.test(c.color) ? c.color : a.color;
          return (
            <Card color={tint}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: c.isActive ? 1 : 0.7 }}>
                <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(tint, "26") }}>
                  <Emoji size={22} color={tint}>
                    {c.emoji ?? "👥"}
                  </Emoji>
                </View>
                <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                  <AppText variant="cardTitle">{c.name}</AppText>
                  {c.description ? (
                    <AppText variant="caption" tone="muted">
                      {c.description}
                    </AppText>
                  ) : null}
                  <AppText variant="caption" style={{ color: colors.textSubtle }}>
                    {[
                      t("mobile.admin.groups.catLive", "{count} live", { count: t.number(c.liveGroups) }),
                      t.plural("mobile.admin.groups.catTotal", c.totalGroups, { one: "{count} group in all", other: "{count} groups in all" }),
                      t("mobile.admin.groups.catOrder", "order {n}", { n: c.sortOrder }),
                      `/${c.slug}`,
                    ].join(" · ")}
                  </AppText>
                </View>
                {!c.isActive ? <StatusPill label={t("mobile.admin.groups.catRetired", "Retired")} color={statusColors.neutral} /> : null}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
                <Button
                  title={t("mobile.admin.groups.catEdit", "Edit")}
                  icon="edit"
                  variant="tonal"
                  size="sm"
                  color={a.color}
                  textColor={a.text}
                  onPress={() => setEditing({ id: c.id, v: toDraft(c) })}
                />
                <Button
                  title={c.isActive ? t("mobile.admin.groups.catRetire", "Retire") : t("mobile.admin.groups.catRestore", "Offer again")}
                  icon={c.isActive ? "visibility-off" : "visibility"}
                  variant="tonal"
                  size="sm"
                  color={a.color}
                  textColor={a.text}
                  disabled={toggle.isPending}
                  loading={toggle.isPending && toggle.variables?.id === c.id}
                  onPress={() => toggle.mutate(c)}
                />
                <Button
                  title={t("mobile.admin.groups.catDelete", "Delete")}
                  icon="delete-outline"
                  variant="ghost"
                  size="sm"
                  color={colors.danger}
                  disabled={remove.isPending || c.totalGroups > 0}
                  onPress={() => void del(c)}
                />
              </View>
              {c.totalGroups > 0 ? (
                <AppText variant="caption" tone="muted">
                  {t.plural("mobile.admin.groups.catInUse", c.totalGroups, {
                    one: "{count} group uses it, so it can't be deleted. Retire it instead.",
                    other: "{count} groups use it, so it can't be deleted. Retire it instead.",
                  })}
                </AppText>
              ) : null}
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
            <EmptyState
              emoji="👥"
              title={t("mobile.admin.groups.catEmptyTitle", "No categories yet")}
              message={t("mobile.admin.groups.catEmptyMessage", "The first one you add appears in the new-group form in the app.")}
              color={a.color}
              actionLabel={t("mobile.admin.groups.catNewCategory", "New category")}
              onAction={startNew}
            />
          )
        }
        ListFooterComponent={
          cats.length ? (
            <AppText variant="caption" tone="muted" style={{ marginTop: spacing.lg }}>
              {t(
                "mobile.admin.groups.catFootnote",
                "Retire stops a category being offered when a group is created and in the browse tiles, while every group already filed under it keeps it. Delete is only possible while no group uses it.",
              )}
            </AppText>
          ) : undefined
        }
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!editing} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
          onPress={() => setEditing(null)}
          accessible={false}
        >
          <Pressable
            onPress={() => undefined}
            accessible={false}
            style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}
          >
            {v ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {editing?.id ? t("mobile.admin.groups.catEditCategory", "Edit category") : t("mobile.admin.groups.catNewCategory", "New category")}
                  </AppText>
                  <Pressable
                    onPress={() => setEditing(null)}
                    accessibilityRole="button"
                    accessibilityLabel={t("mobile.admin.groups.catClose", "Close")}
                    hitSlop={spacing.md}
                  >
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row", gap: spacing.sm }}>
                  <View style={{ width: 96 }}>
                    <TextField
                      label={t("mobile.admin.groups.catEmoji", "Emoji")}
                      value={v.emoji ?? ""}
                      onChangeText={(x) => patch({ emoji: x.trim() ? x : null })}
                      maxLength={8}
                    />
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <TextField
                      label={t("mobile.admin.groups.catName", "Name")}
                      value={v.name}
                      onChangeText={(x) => patch({ name: x })}
                      maxLength={NAME_MAX}
                      error={errors.name}
                      placeholder={t("mobile.admin.groups.catNamePlaceholder", "Animals, Recovery, Neighbourhood…")}
                      hint={editing?.id ? t("mobile.admin.groups.catRenameHint", "Renaming changes the URL slug.") : undefined}
                    />
                  </View>
                </View>
                <TextField
                  label={t("mobile.admin.groups.catDescription", "Description, shown under the tile")}
                  value={v.description ?? ""}
                  onChangeText={(x) => patch({ description: x.trim() ? x : null })}
                  maxLength={DESC_MAX}
                  error={errors.description}
                  multiline
                  placeholder={t("mobile.admin.groups.catDescriptionPlaceholder", "Shelters, rescues and the people who foster.")}
                />
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                  <View style={{ flexGrow: 1, flexBasis: 160 }}>
                    <TextField
                      label={t("mobile.admin.groups.catColour", "Colour")}
                      value={v.color ?? ""}
                      onChangeText={(x) => patch({ color: x.trim() ? x.trim() : null })}
                      placeholder="#0ea5e9"
                      autoCapitalize="none"
                      maxLength={7}
                      error={errors.color}
                      leading={<View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: v.color && HEX_RE.test(v.color) ? v.color : colors.border }} />}
                    />
                  </View>
                  <View style={{ width: 120 }}>
                    <TextField
                      label={t("mobile.admin.groups.catOrderLabel", "Order")}
                      value={String(v.sortOrder)}
                      onChangeText={(x) => patch({ sortOrder: Number(x.replace(/[^\d-]/g, "")) || 0 })}
                      keyboardType="number-pad"
                    />
                  </View>
                </View>
                <Checkbox
                  checked={v.isActive}
                  onChange={(c) => patch({ isActive: c })}
                  label={t("mobile.admin.groups.catOffer", "Offer it when a group is created")}
                />
                <GradientButton
                  title={editing?.id ? t("mobile.admin.groups.catSave", "Save category") : t("mobile.admin.groups.catCreate", "Create category")}
                  loadingTitle={t("mobile.admin.groups.catSaving", "Saving…")}
                  loading={save.isPending}
                  disabled={invalid}
                  gradient={[a.strong, a.deep]}
                  onPress={() => editing && save.mutate({ id: editing.id, v })}
                />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
