import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, chatAdmin, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, LoadingView, PageList, promptText, SearchField, SegmentedControl, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Tab = "rooms" | "categories";
type Tier = "all" | AdminCore.AdminChatTier;
const TIER_LABEL: Record<AdminCore.AdminChatTier, string> = { PUBLIC: "Public", SUPPORT: "Support", CRISIS: "Crisis", CAVALRY: "Cavalry" };

export default function AdminChat() {
  const { colors, spacing } = useTheme();
  const a = useArea("search");
  const [tab, setTab] = useState<Tab>("rooms");
  const [q, setQ] = useState("");
  const [tier, setTier] = useState<Tier>("all");
  const [status, setStatus] = useState<"all" | "active" | "archived">("active");
  const rooms = useAdminQuery(adminKey("chat-rooms", q.trim(), tier, status), () => chatAdmin.rooms({ q: q.trim() || undefined, tier, status }), tab === "rooms");
  const catKey = adminKey("chat-categories");
  const cats = useAdminQuery(catKey, chatAdmin.categories);

  const createCat = useAdminMutation(chatAdmin.createCategory, { success: "Category added.", invalidate: [catKey] });
  const updateCat = useAdminMutation(({ id, b }: { id: string; b: AdminCore.AdminChatCategoryUpdateRequest }) => chatAdmin.updateCategory(id, b), { success: "Saved.", invalidate: [catKey] });
  const removeCat = useAdminMutation(chatAdmin.removeCategory, { success: "Category deleted.", invalidate: [catKey, ["admin", "chat-rooms"]] });

  const addCategory = async () => {
    const name = await promptText({ title: "New category", placeholder: "e.g. Recovery", confirmText: "Add", required: true, multiline: false });
    if (name) createCat.mutate({ name, sortOrder: ((cats.data?.categories.length ?? 0) + 1) * 10 });
  };
  const rename = async (c: AdminCore.AdminChatCategory) => {
    const name = await promptText({ title: "Rename category", initial: c.name, confirmText: "Save", required: true, multiline: false });
    if (name && name !== c.name) updateCat.mutate({ id: c.id, b: { name } });
  };

  const header = (
    <SegmentedControl<Tab>
      options={[
        { value: "rooms", label: "💬 Rooms", count: tab === "rooms" ? rooms.data?.rooms.length : undefined },
        { value: "categories", label: "🗂️ Categories", count: cats.data?.categories.length },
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
        title="Chat rooms 💬"
        subtitle="Categories group rooms in the app"
        action={{ label: "Category", icon: "add", onPress: () => void addCategory() }}
        controls={header}
        data={list}
        keyExtractor={(c) => c.id}
        renderItem={({ item: c, index }) => (
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle">{c.name}</AppText>
                <AppText variant="caption" tone="muted">
                  {c.roomCount} rooms · order {c.sortOrder} · /{c.slug}
                </AppText>
              </View>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              <Button title="Rename" icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => void rename(c)} />
              <Button title="Up" icon="arrow-upward" variant="ghost" size="sm" color={a.text} disabled={index === 0} onPress={() => updateCat.mutate({ id: c.id, b: { sortOrder: (list[index - 1]?.sortOrder ?? c.sortOrder) - 1 } })} />
              <Button title="Down" icon="arrow-downward" variant="ghost" size="sm" color={a.text} disabled={index === list.length - 1} onPress={() => updateCat.mutate({ id: c.id, b: { sortOrder: (list[index + 1]?.sortOrder ?? c.sortOrder) + 1 } })} />
              <Button
                title="Delete"
                icon="delete-outline"
                variant="ghost"
                size="sm"
                color={colors.danger}
                onPress={async () => {
                  if (await confirmAction({ title: `Delete “${c.name}”?`, message: c.roomCount ? `${c.roomCount} rooms become uncategorised.` : undefined, confirmText: "Delete", destructive: true })) removeCat.mutate(c.id);
                }}
              />
            </View>
          </Card>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={cats.isPending ? <LoadingView /> : <EmptyState emoji="🗂️" title="No categories" message="Group rooms so members can find them." color={a.color} actionLabel="Add one" onAction={() => void addCategory()} />}
      />
    );
  }

  return (
    <PageList
      area="search"
      title="Chat rooms 💬"
      subtitle="Rooms, members and messages"
      action={{ label: "Room", icon: "add", onPress: () => router.push({ pathname: "/admin/chat/[id]", params: { id: "new" } }) }}
      controls={
        <View style={{ gap: spacing.sm }}>
          {header}
          <SearchField value={q} onChangeText={setQ} label="Search rooms" placeholder="Search rooms" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["all", "PUBLIC", "SUPPORT", "CRISIS", "CAVALRY"] as const).map((t) => (
              <Chip key={t} label={t === "all" ? "All tiers" : TIER_LABEL[t]} color={t === "CRISIS" ? statusColors.danger : a.color} activeColor={t === "CRISIS" ? statusColors.danger : a.strong} textColor={t === "CRISIS" ? statusColors.danger : a.text} active={tier === t} onPress={() => setTier(t)} />
            ))}
          </View>
          <SegmentedControl
            options={[
              { value: "active", label: "Active" },
              { value: "archived", label: "Archived" },
              { value: "all", label: "All" },
            ]}
            value={status}
            onChange={setStatus}
            color={a.strong}
          />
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
              <StatusPill label={TIER_LABEL[r.tier]} color={r.tier === "CRISIS" ? statusColors.danger : a.color} />
              {r.status === "ARCHIVED" ? <StatusPill label="Archived" color={statusColors.neutral} /> : null}
              {r.isFeatured ? <StatusPill label="★ Featured" color={a.second} /> : null}
              {r.categoryName ? <StatusPill label={r.categoryName} color={a.second} /> : null}
            </>
          }
          meta={`${r.memberCount} members · ${r.messageCount} messages${r.allowAnonymous ? " · anonymous allowed" : ""}`}
          emoji={r.emoji ?? "💬"}
          gradient={[r.color && /^#[0-9a-fA-F]{6}$/.test(r.color) ? r.color : a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/chat/[id]", params: { id: r.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={rooms.isPending ? <LoadingView /> : rooms.isError ? <ErrorView error={rooms.error} onRetry={() => rooms.refetch()} /> : <EmptyState emoji="💬" title="No rooms here" message="Create a room for members to talk in." color={a.color} />}
      refreshing={rooms.isRefetching}
      onRefresh={() => void rooms.refetch()}
    />
  );
}
