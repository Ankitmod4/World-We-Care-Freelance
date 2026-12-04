import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, chatAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, LoadingView, PageList, promptText, SearchField, SegmentedControl, SelectField, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Tab = "rooms" | "categories";
type Tier = "all" | AdminCore.AdminChatTier;
const TIER_LABEL: Record<AdminCore.AdminChatTier, Msg> = {
  PUBLIC: msg("mobile.admin.chat.tierPublic", "Public"),
  SUPPORT: msg("mobile.admin.chat.tierSupport", "Support"),
  CRISIS: msg("mobile.admin.chat.tierCrisis", "Crisis"),
  CAVALRY: msg("mobile.admin.chat.tierCavalry", "Cavalry"),
};

export default function AdminChat() {
  const { colors, spacing } = useTheme();
  const stText = useStatusColors().text;
  const t = useT();
  const a = useArea("search");
  const [tab, setTab] = useState<Tab>("rooms");
  const [q, setQ] = useState("");
  const [tier, setTier] = useState<Tier>("all");
  const [status, setStatus] = useState<"all" | "active" | "archived">("active");
  const [categoryId, setCategoryId] = useState("");
  const rooms = useAdminQuery(adminKey("chat-rooms", q.trim(), tier, status, categoryId), () => chatAdmin.rooms({ q: q.trim() || undefined, tier, status, categoryId: categoryId || undefined }), tab === "rooms");
  const catKey = adminKey("chat-categories");
  const cats = useAdminQuery(catKey, chatAdmin.categories);

  const createCat = useAdminMutation(chatAdmin.createCategory, { success: t("mobile.admin.chat.categoryAdded", "Category added."), invalidate: [catKey] });
  const updateCat = useAdminMutation(({ id, b }: { id: string; b: AdminCore.AdminChatCategoryUpdateRequest }) => chatAdmin.updateCategory(id, b), { success: t("mobile.admin.chat.saved", "Saved."), invalidate: [catKey] });
  const removeCat = useAdminMutation(chatAdmin.removeCategory, { success: t("mobile.admin.chat.categoryDeleted", "Category deleted."), invalidate: [catKey, ["admin", "chat-rooms"]] });

  const addCategory = async () => {
    const name = await promptText({ title: t("mobile.admin.chat.newCategory", "New category"), placeholder: t("mobile.admin.chat.categoryPlaceholder", "e.g. Recovery"), confirmText: t("mobile.admin.chat.add", "Add"), required: true, multiline: false });
    if (name) createCat.mutate({ name, sortOrder: ((cats.data?.categories.length ?? 0) + 1) * 10 });
  };
  const rename = async (c: AdminCore.AdminChatCategory) => {
    const name = await promptText({ title: t("mobile.admin.chat.renameCategory", "Rename category"), initial: c.name, confirmText: t("mobile.admin.chat.save", "Save"), required: true, multiline: false });
    if (name && name !== c.name) updateCat.mutate({ id: c.id, b: { name } });
  };

  const header = (
    <SegmentedControl<Tab>
      options={[
        { value: "rooms", emoji: "💬", label: t("mobile.admin.chat.tabRooms", "Rooms"), count: tab === "rooms" ? rooms.data?.rooms.length : undefined },
        { value: "categories", emoji: "🗂️", label: t("mobile.admin.chat.tabCategories", "Categories"), count: cats.data?.categories.length },
      ]}
      value={tab}
      onChange={setTab}
      color={a.strong}
    />
  );

  if (tab === "categories") {
    const list = cats.data?.categories ?? [];
    return (
      <PageList
        area="search"
        title={t("mobile.admin.chat.title", "Chat rooms")}
        subtitle={t("mobile.admin.chat.categoriesSubtitle", "Categories group rooms in the app")}
        action={{ label: t("mobile.admin.chat.category", "Category"), icon: "add", onPress: () => void addCategory() }}
        controls={header}
        data={list}
        keyExtractor={(c) => c.id}
        renderItem={({ item: c, index }) => (
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle">{c.name}</AppText>
                <AppText variant="caption" tone="muted">
                  {t.plural("mobile.admin.chat.categoryMeta", c.roomCount, { one: "{count} room · order {order} · /{slug}", other: "{count} rooms · order {order} · /{slug}" }, { order: c.sortOrder, slug: c.slug })}
                </AppText>
              </View>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              <Button title={t("mobile.admin.chat.rename", "Rename")} icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => void rename(c)} />
              <Button title={t("mobile.admin.chat.up", "Up")} icon="arrow-upward" variant="ghost" size="sm" color={a.text} disabled={index === 0} onPress={() => updateCat.mutate({ id: c.id, b: { sortOrder: (list[index - 1]?.sortOrder ?? c.sortOrder) - 1 } })} />
              <Button title={t("mobile.admin.chat.down", "Down")} icon="arrow-downward" variant="ghost" size="sm" color={a.text} disabled={index === list.length - 1} onPress={() => updateCat.mutate({ id: c.id, b: { sortOrder: (list[index + 1]?.sortOrder ?? c.sortOrder) + 1 } })} />
              <Button
                title={t("mobile.admin.chat.delete", "Delete")}
                icon="delete-outline"
                variant="ghost"
                size="sm"
                color={colors.danger}
                onPress={async () => {
                  if (await confirmAction({ title: t("mobile.admin.chat.deleteNamed", "Delete “{name}”?", { name: c.name }), message: c.roomCount ? t.plural("mobile.admin.chat.roomsUncategorised", c.roomCount, { one: "{count} room becomes uncategorised.", other: "{count} rooms become uncategorised." }) : undefined, confirmText: t("mobile.admin.chat.delete", "Delete"), destructive: true })) removeCat.mutate(c.id);
                }}
              />
            </View>
          </Card>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={cats.isPending ? <LoadingView /> : cats.isError ? <ErrorView error={cats.error} onRetry={() => cats.refetch()} /> : <EmptyState emoji="🗂️" title={t("mobile.admin.chat.noCategories", "No categories")} message={t("mobile.admin.chat.noCategoriesHint", "Group rooms so members can find them.")} color={a.color} actionLabel={t("mobile.admin.chat.addOne", "Add one")} onAction={() => void addCategory()} />}
      />
    );
  }

  return (
    <PageList
      area="search"
      title={t("mobile.admin.chat.title", "Chat rooms")}
      subtitle={t("mobile.admin.chat.roomsSubtitle", "Rooms, members and messages")}
      action={{ label: t("mobile.admin.chat.room", "Room"), icon: "add", onPress: () => router.push({ pathname: "/admin/chat/[id]", params: { id: "new" } }) }}
      controls={
        <View style={{ gap: spacing.sm }}>
          {header}
          <SearchField value={q} onChangeText={setQ} label={t("mobile.admin.chat.searchRooms", "Search rooms")} placeholder={t("mobile.admin.chat.searchRooms", "Search rooms")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["all", "PUBLIC", "SUPPORT", "CRISIS", "CAVALRY"] as const).map((x) => (
              <Chip key={x} label={x === "all" ? t("mobile.admin.chat.allTiers", "All tiers") : t.msg(TIER_LABEL[x])} color={x === "CRISIS" ? statusColors.danger : a.color} activeColor={x === "CRISIS" ? statusColors.danger : a.strong} textColor={x === "CRISIS" ? stText.danger : a.text} active={tier === x} onPress={() => setTier(x)} />
            ))}
          </View>
          <SegmentedControl
            options={[
              { value: "active", label: t("mobile.admin.chat.filterActive", "Active") },
              { value: "archived", label: t("mobile.admin.chat.filterArchived", "Archived") },
              { value: "all", label: t("mobile.admin.chat.filterAll", "All") },
            ]}
            value={status}
            onChange={setStatus}
            color={a.strong}
          />
          {cats.data?.categories.length ? (
            <SelectField
              label={t("mobile.admin.chat.category", "Category")}
              value={categoryId}
              options={cats.data.categories.map((c) => ({ value: c.id, label: c.name }))}
              onChange={setCategoryId}
              onClear={() => setCategoryId("")}
              clearLabel={t("mobile.admin.chat.allCategories", "All categories")}
              placeholder={t("mobile.admin.chat.allCategories", "All categories")}
            />
          ) : null}
        </View>
      }
      data={rooms.data?.rooms ?? []}
      keyExtractor={(r) => r.id}
      renderItem={({ item: r }) => (
        <AdminRow
          title={r.name}
          subtitle={r.description}
          pills={
            <>
              <StatusPill label={t.msg(TIER_LABEL[r.tier])} color={r.tier === "CRISIS" ? statusColors.danger : a.color} />
              {r.status === "ARCHIVED" ? <StatusPill label={t("mobile.admin.chat.filterArchived", "Archived")} color={statusColors.neutral} /> : null}
              {r.isFeatured ? <StatusPill emoji="★" label={t("mobile.admin.chat.featured", "Featured")} color={a.second} /> : null}
              {r.categoryName ? <StatusPill label={r.categoryName} color={a.second} /> : null}
            </>
          }
          meta={r.allowAnonymous
            ? t("mobile.admin.chat.roomMetaAnon", "{members} members · {messages} messages · anonymous allowed", { members: t.number(r.memberCount), messages: t.number(r.messageCount) })
            : t("mobile.admin.chat.roomMeta", "{members} members · {messages} messages", { members: t.number(r.memberCount), messages: t.number(r.messageCount) })}
          emoji={r.emoji ?? "💬"}
          gradient={[r.color && /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color : a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/chat/[id]", params: { id: r.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={rooms.isPending ? <LoadingView /> : rooms.isError ? <ErrorView error={rooms.error} onRetry={() => rooms.refetch()} /> : <EmptyState emoji="💬" title={t("mobile.admin.chat.noRooms", "No rooms here")} message={t("mobile.admin.chat.noRoomsHint", "Create a room for members to talk in.")} color={a.color} />}
      refreshing={rooms.isRefetching}
      onRefresh={() => void rooms.refetch()}
    />
  );
}
