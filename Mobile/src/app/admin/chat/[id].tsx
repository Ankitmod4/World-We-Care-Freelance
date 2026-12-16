import { useMemo, useState, type ReactElement } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AdminPhotos, adminKey, chatAdmin, humanize, orNull, statusColor, useAdminMutation, useAdminQuery, useEditForm } from "@/features/admin";
import { useCountries } from "@/features/auth";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Button,
  Card,
  Checkbox,
  Chip,
  EmptyState,
  ErrorView,
  FormSection,
  GradientButton,
  LoadingView,
  Page,
  PageList,
  promptText,
  SegmentedControl,
  SelectField,
  StatTile,
  StatusPill,
  StickyBar,
  TextField,
  TitleInput,
  type PageHeaderProps,
} from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Tab = "settings" | "members" | "messages";
type MsgFilter = NonNullable<AdminCore.AdminChatMessagesQuery["status"]>;

interface Form {
  name: string;
  slug: string;
  description: string;
  tier: AdminCore.AdminChatTier;
  status: AdminCore.AdminChatRoomStatus;
  categoryId: string;
  countryId: string;
  emoji: string;
  color: string;
  allowAnonymous: boolean;
  isFeatured: boolean;
  sortOrder: string;
  slowModeSeconds: string;
  rulesText: string;
}
const EMPTY: Form = { name: "", slug: "", description: "", tier: "PUBLIC", status: "ACTIVE", categoryId: "", countryId: "", emoji: "", color: "", allowAnonymous: true, isFeatured: false, sortOrder: "0", slowModeSeconds: "0", rulesText: "" };

const TIERS: readonly { value: AdminCore.AdminChatTier; label: Msg; hint: Msg }[] = [
  { value: "PUBLIC", label: msg("mobile.admin.chat.tierPublic", "Public"), hint: msg("mobile.admin.chat.tierPublicHint", "Anyone can read and post without joining.") },
  { value: "SUPPORT", label: msg("mobile.admin.chat.tierSupport", "Support"), hint: msg("mobile.admin.chat.tierSupportHint", "Members join to read and post.") },
  { value: "CRISIS", label: msg("mobile.admin.chat.tierCrisis", "Crisis"), hint: msg("mobile.admin.chat.tierCrisisHint", "Join to take part; shows the “Get help now” button.") },
  { value: "CAVALRY", label: msg("mobile.admin.chat.tierCavalry", "Cavalry"), hint: msg("mobile.admin.chat.tierCavalryHint", "Join to take part (helpers' room).") },
];

const MSG_FILTER_LABEL: Record<MsgFilter, Msg> = {
  all: msg("mobile.admin.chat.filterAll", "All"),
  reported: msg("mobile.admin.chat.filterReported", "Reported"),
  pending: msg("mobile.admin.chat.filterPending", "Pending"),
  published: msg("mobile.admin.chat.filterPublished", "Published"),
  removed: msg("mobile.admin.chat.filterRemoved", "Removed"),
};

type MemberFilter = NonNullable<AdminCore.AdminChatMembersQuery["status"]>;
const MEMBER_FILTER_LABEL: Record<MemberFilter, Msg> = {
  all: msg("mobile.admin.chat.filterAll", "All"),
  pending: msg("mobile.admin.chat.filterPending", "Pending"),
  active: msg("mobile.admin.chat.filterActive", "Active"),
  banned: msg("mobile.admin.chat.filterBanned", "Banned"),
};

function Gap() {
  const { spacing } = useTheme();
  return <View style={{ height: spacing.sm }} />;
}

/** Members tab: its own list page (FlatList), so long member lists stay smooth. */
function Members({ roomId, header, intro }: { roomId: string; header: PageHeaderProps; intro: ReactElement }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("search");
  const [filter, setFilter] = useState<MemberFilter>("all");
  const key = adminKey("chat-members", roomId, filter);
  const q = useAdminQuery(key, () => chatAdmin.members(roomId, { status: filter }));
  const invalidate = [["admin", "chat-members", roomId], ["admin", "chat-room", roomId]];
  const upd = useAdminMutation(({ mid, b }: { mid: string; b: AdminCore.AdminChatMemberUpdateRequest }) => chatAdmin.updateMember(roomId, mid, b), { success: t("mobile.admin.chat.memberUpdated", "Member updated."), invalidate });
  const rm = useAdminMutation((mid: string) => chatAdmin.removeMember(roomId, mid), { success: t("mobile.admin.chat.memberRemoved", "Removed from the room."), invalidate });
  const members = q.data?.members ?? [];

  const ban = async (m: AdminCore.AdminChatMember) => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.chat.banTitle", "Ban {name} from this room?", { name: m.userName }), message: t("mobile.admin.chat.banMessage", "They can't post here any more. Reason (optional):"), confirmText: t("mobile.admin.chat.ban", "Ban"), destructive: true });
    if (reason !== null) upd.mutate({ mid: m.id, b: { status: "BANNED", reason: reason || undefined } });
  };

  return (
    <PageList<AdminCore.AdminChatMember>
      {...header}
      intro={
        <>
          {intro}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["all", "pending", "active", "banned"] as const).map((f) => (
              <Chip key={f} label={t.msg(MEMBER_FILTER_LABEL[f])} color={a.color} activeColor={a.strong} textColor={a.text} active={filter === f} onPress={() => setFilter(f)} />
            ))}
          </View>
        </>
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
      data={members}
      keyExtractor={(m) => m.id}
      ItemSeparatorComponent={Gap}
      ListEmptyComponent={
        q.isPending ? (
          <LoadingView />
        ) : q.isError && !q.data ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <EmptyState emoji="👥" title={filter === "all" ? t("mobile.admin.chat.noMembers", "No members yet") : t("mobile.admin.chat.noMembersFiltered", "Nobody here")} message={t("mobile.admin.chat.noMembersHint", "People who join or post show up here.")} color={a.color} />
        )
      }
      renderItem={({ item: m }) => (
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar uri={m.userAvatar} name={m.userName} size={40} color={a.color} />
            <View style={{ flex: 1 }}>
              <AppText variant="label">{m.userName}</AppText>
              <AppText variant="caption" tone="muted">
                {m.firstPostApproved
                  ? t("mobile.admin.chat.joined", "Joined {when}", { when: timeAgo(m.joinedAt) })
                  : t("mobile.admin.chat.joinedFirstPostPending", "Joined {when} · first post not approved", { when: timeAgo(m.joinedAt) })}
              </AppText>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              {m.role === "MODERATOR" ? <StatusPill label={t("mobile.admin.chat.moderator", "Moderator")} color={a.color} /> : null}
              <StatusPill label={humanize(m.status)} color={m.status === "ACTIVE" ? statusColors.success : m.status === "BANNED" ? statusColors.danger : statusColors.warning} />
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
            {m.status === "PENDING" ? <Button title={t("mobile.admin.chat.approve", "Approve")} icon="check" size="sm" color={statusColors.success} disabled={upd.isPending} onPress={() => upd.mutate({ mid: m.id, b: { status: "ACTIVE" } })} /> : null}
            {!m.firstPostApproved ? <Button title={t("mobile.admin.chat.approveFirstPost", "Approve first post")} icon="done" variant="tonal" size="sm" color={statusColors.success} disabled={upd.isPending} onPress={() => upd.mutate({ mid: m.id, b: { approveFirstPost: true } })} /> : null}
            <Button
              title={m.role === "MODERATOR" ? t("mobile.admin.chat.makeMember", "Make member") : t("mobile.admin.chat.makeModerator", "Make moderator")}
              icon={m.role === "MODERATOR" ? "remove-moderator" : "add-moderator"}
              variant="tonal"
              size="sm"
              color={a.color}
              textColor={a.text}
              disabled={upd.isPending}
              onPress={() => upd.mutate({ mid: m.id, b: { role: m.role === "MODERATOR" ? "MEMBER" : "MODERATOR" } })}
            />
            {m.status === "BANNED" ? (
              <Button title={t("mobile.admin.chat.unban", "Unban")} icon="lock-open" variant="tonal" size="sm" color={statusColors.success} disabled={upd.isPending} onPress={() => upd.mutate({ mid: m.id, b: { status: "ACTIVE" } })} />
            ) : (
              <Button title={t("mobile.admin.chat.ban", "Ban")} icon="block" variant="danger" size="sm" disabled={upd.isPending} onPress={() => void ban(m)} />
            )}
            <Button
              title={t("mobile.admin.chat.remove", "Remove")}
              icon="person-remove"
              variant="ghost"
              size="sm"
              color={colors.danger}
              disabled={rm.isPending}
              onPress={async () => {
                if (await confirmAction({ title: t("mobile.admin.chat.removeMemberTitle", "Remove {name}?", { name: m.userName }), message: t("mobile.admin.chat.removeMemberMessage", "Removing clears a room ban too — use Ban to keep them out."), confirmText: t("mobile.admin.chat.remove", "Remove"), destructive: true })) rm.mutate(m.id);
              }}
            />
          </View>
        </Card>
      )}
    />
  );
}

/** Messages tab (latest 100): its own list page (FlatList). */
function Messages({ roomId, header, intro }: { roomId: string; header: PageHeaderProps; intro: ReactElement }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("search");
  const [filter, setFilter] = useState<MsgFilter>("all");
  const key = adminKey("chat-messages", roomId, filter);
  const q = useAdminQuery(key, () => chatAdmin.messages(roomId, { status: filter }));
  const act = useAdminMutation(({ mid, b }: { mid: string; b: AdminCore.AdminChatMessageActionRequest }) => chatAdmin.messageAction(roomId, mid, b), { success: t("mobile.admin.chat.messageUpdated", "Message updated."), invalidate: [["admin", "chat-messages", roomId], ["admin", "chat-room", roomId]] });
  const del = useAdminMutation((mid: string) => chatAdmin.removeMessage(roomId, mid), { success: t("mobile.admin.chat.messageDeleted", "Message deleted."), invalidate: [["admin", "chat-messages", roomId]] });
  const messages = q.data?.messages ?? [];

  const remove = async (m: AdminCore.AdminChatMessage) => {
    const reason = await promptText({ maxLength: 2000, title: t("mobile.admin.chat.removeMessageTitle", "Remove this message?"), message: t("mobile.admin.chat.removeMessageMessage", "It's hidden from the room. Reason (optional):"), confirmText: t("mobile.admin.chat.remove", "Remove"), destructive: true });
    if (reason !== null) act.mutate({ mid: m.id, b: { action: "remove", reason: reason || undefined } });
  };

  return (
    <PageList<AdminCore.AdminChatMessage>
      {...header}
      intro={
        <>
          {intro}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {(["all", "reported", "pending", "published", "removed"] as const).map((f) => (
              <Chip key={f} label={t.msg(MSG_FILTER_LABEL[f])} color={a.color} activeColor={a.strong} textColor={a.text} active={filter === f} onPress={() => setFilter(f)} />
            ))}
          </View>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.chat.latest100", "Latest 100 messages.")}
          </AppText>
        </>
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
      data={messages}
      keyExtractor={(m) => m.id}
      ItemSeparatorComponent={Gap}
      ListEmptyComponent={
        q.isPending ? (
          <LoadingView />
        ) : q.isError && !q.data ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <EmptyState emoji="💬" title={t("mobile.admin.chat.noMessages", "No messages here")} message={t("mobile.admin.chat.noMessagesHint", "Try another filter.")} color={a.color} />
        )
      }
      renderItem={({ item: m }) => (
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, flexWrap: "wrap" }}>
              <AppText variant="label">
                {m.isAnonymous ? t("mobile.admin.chat.authorAnonymous", "{name} (anonymous)", { name: m.authorName }) : m.authorName}
              </AppText>
              <AppText variant="caption" tone="muted">
                {timeAgo(m.createdAt)}
              </AppText>
              <StatusPill label={humanize(m.status)} color={statusColor(m.status)} />
              {m.isPinned ? <StatusPill emoji="📌" label={t("mobile.admin.chat.pinned", "Pinned")} color={a.second} /> : null}
              {m.reportCount ? <StatusPill emoji="🚩" label={String(m.reportCount)} color={statusColors.danger} /> : null}
            </View>
            <AppText style={m.status === "REMOVED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>{m.body}</AppText>
            <AdminPhotos urls={m.photos.map((p) => p.url)} dimmed={m.status === "REMOVED"} />
            {m.shared.map((r) => (
              <AppText key={`${r.kind}:${r.id}`} variant="caption" tone="muted">
                {r.title
                  ? r.kind === "petition"
                    ? t("mobile.admin.chat.sharedPetition", "Shared petition: {title}", { title: r.title })
                    : t("mobile.admin.chat.sharedCampaign", "Shared campaign: {title}", { title: r.title })
                  : t("mobile.admin.chat.sharedGone", "Shared something that's no longer there")}
              </AppText>
            ))}
            {m.removedReason ? <AppText variant="caption" tone="muted">{t("mobile.admin.chat.removedReason", "Removed: {reason}", { reason: m.removedReason })}</AppText> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {m.status === "PENDING" ? <Button title={t("mobile.admin.chat.approve", "Approve")} icon="check" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ mid: m.id, b: { action: "approve" } })} /> : null}
              {m.status === "REMOVED" ? (
                <Button title={t("mobile.admin.chat.restore", "Restore")} icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ mid: m.id, b: { action: "restore" } })} />
              ) : (
                <Button title={t("mobile.admin.chat.remove", "Remove")} icon="remove-circle-outline" variant="danger" size="sm" disabled={act.isPending} onPress={() => void remove(m)} />
              )}
              <Button title={m.isPinned ? t("mobile.admin.chat.unpin", "Unpin") : t("mobile.admin.chat.pin", "Pin")} icon="push-pin" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={act.isPending} onPress={() => act.mutate({ mid: m.id, b: { action: m.isPinned ? "unpin" : "pin" } })} />
              <Button
                title={t("mobile.admin.chat.delete", "Delete")}
                icon="delete-forever"
                variant="ghost"
                size="sm"
                color={colors.danger}
                disabled={del.isPending}
                onPress={async () => {
                  if (await confirmAction({ title: t("mobile.admin.chat.deleteMessageTitle", "Delete this message forever?"), message: t("mobile.admin.chat.deleteMessageMessage", "Removing hides it; deleting erases it."), confirmText: t("mobile.admin.chat.delete", "Delete"), destructive: true })) del.mutate(m.id);
                }}
              />
            </View>
          </Card>
      )}
    />
  );
}

export default function ChatRoomAdmin() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("search");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const [tab, setTab] = useState<Tab>("settings");
  const key = adminKey("chat-room", id);
  const q = useAdminQuery(key, () => chatAdmin.room(id), !isNew);
  const cats = useAdminQuery(adminKey("chat-categories"), chatAdmin.categories);
  const countries = useCountries();
  const r = q.data?.room;

  const loaded = useMemo<Form | undefined>(
    () =>
      r
        ? {
            name: r.name,
            slug: r.slug,
            description: r.description ?? "",
            tier: r.tier,
            status: r.status,
            categoryId: r.categoryId ?? "",
            countryId: r.countryId ?? "",
            emoji: r.emoji ?? "",
            color: r.color ?? "",
            allowAnonymous: r.allowAnonymous,
            isFeatured: r.isFeatured,
            sortOrder: String(r.sortOrder),
            slowModeSeconds: String(r.slowModeSeconds),
            rulesText: r.rulesText ?? "",
          }
        : undefined,
    [r],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);

  const invalidate = [key, ["admin", "chat-rooms"]];
  const create = useAdminMutation(chatAdmin.createRoom, {
    success: t("mobile.admin.chat.roomCreated", "Room created"),
    invalidate,
    onSuccess: (res) => {
      markSaved();
      router.replace({ pathname: "/admin/chat/[id]", params: { id: res.id } });
    },
  });
  const update = useAdminMutation((b: AdminCore.AdminChatRoomInput) => chatAdmin.updateRoom(id, b), { success: t("mobile.admin.chat.roomSaved", "Room saved"), invalidate, onSuccess: markSaved });
  const remove = useAdminMutation(() => chatAdmin.removeRoom(id), { success: t("mobile.admin.chat.roomDeleted", "Room deleted."), invalidate: [["admin", "chat-rooms"]], onSuccess: () => router.replace("/admin/chat") });

  if (!isNew && q.isPending) return <LoadingView />;
  if (!isNew && !r) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const slow = Number(f.slowModeSeconds);
  const blocker = !f.name.trim()
    ? t("mobile.admin.chat.nameRequired", "Give the room a name.")
    : f.color && !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(f.color)
      ? t("mobile.admin.chat.colourInvalid", "Colour must be a hex value like #0EA5E9.")
      : !Number.isInteger(slow) || slow < 0
        ? t("mobile.admin.chat.slowModeInvalid", "Slow mode must be 0 or more seconds.")
        : null;

  const slug = f.slug.trim();
  const body: AdminCore.AdminChatRoomInput = {
    name: f.name.trim(),
    // Blank = from the name. Only sent when it changed (the server re-slugifies and keeps it unique).
    ...(slug && slug !== r?.slug ? { slug } : {}),
    description: orNull(f.description),
    tier: f.tier,
    status: f.status,
    categoryId: f.categoryId || null,
    countryId: f.countryId || null,
    emoji: orNull(f.emoji),
    color: orNull(f.color),
    allowAnonymous: f.allowAnonymous,
    isFeatured: f.isFeatured,
    sortOrder: Number(f.sortOrder) || 0,
    slowModeSeconds: slow,
    rulesText: orNull(f.rulesText),
  };

  const del = async () => {
    if (await confirmAction({ title: t("mobile.admin.chat.deleteNamed", "Delete “{name}”?", { name: r?.name ?? "" }), message: t("mobile.admin.chat.deleteRoomMessage", "This deletes the room with every message and membership. Archiving keeps the history."), confirmText: t("mobile.admin.chat.delete", "Delete"), destructive: true })) remove.mutate(undefined);
  };

  const header: PageHeaderProps = {
    area: "search",
    title: isNew ? t("mobile.admin.chat.newRoom", "New room") : f.name || t("mobile.admin.chat.room", "Room"),
    subtitle: r ? t("mobile.admin.chat.roomSubtitle", "/{slug} · {members} members · {messages} messages", { slug: r.slug, members: t.number(r.memberCount), messages: t.number(r.messageCount) }) : t("mobile.admin.chat.newRoomSubtitle", "Rooms are where members talk."),
    back: true,
    onBack: () => void leave(),
  };
  const tabs = r ? (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="⏳" value={r.pendingMessages} label={t("mobile.admin.chat.pendingMessages", "Pending messages")} color={statusColors.warning} onPress={() => setTab("messages")} />
        <StatTile emoji="🙋" value={r.pendingMembers} label={t("mobile.admin.chat.pendingMembers", "Pending members")} color={statusColors.warning} onPress={() => setTab("members")} />
      </View>
      <SegmentedControl<Tab>
        options={[
          { value: "settings", label: t("mobile.admin.chat.tabSettings", "Settings") },
          { value: "members", label: t("mobile.admin.chat.tabMembers", "Members"), count: r.memberCount },
          { value: "messages", label: t("mobile.admin.chat.tabMessages", "Messages") },
        ]}
        value={tab}
        onChange={setTab}
        color={a.strong}
      />
    </>
  ) : null;

  // Members and messages are long server lists: each tab is its own FlatList page.
  if (tab === "members" && r && tabs) return <Members roomId={r.id} header={header} intro={tabs} />;
  if (tab === "messages" && r && tabs) return <Messages roomId={r.id} header={header} intro={tabs} />;

  return (
    <Page
      {...header}
      footer={
        tab === "settings" && (dirty || isNew) ? (
          <StickyBar status={blocker ?? (dirty ? t("mobile.admin.chat.readyToSave", "Ready to save") : t("mobile.admin.chat.noChanges", "No changes yet"))} statusTone={blocker && dirty ? "danger" : dirty ? "success" : "muted"}>
            <GradientButton title={isNew ? t("mobile.admin.chat.createRoom", "Create room") : t("mobile.admin.chat.saveRoom", "Save room")} loadingTitle={t("mobile.admin.chat.saving", "Saving…")} loading={create.isPending || update.isPending} disabled={!!blocker || !dirty} gradient={[a.strong, a.deep]} onPress={() => (isNew ? create.mutate(body) : update.mutate(body))} />
          </StickyBar>
        ) : undefined
      }
    >
      {tabs}

      {tab === "settings" ? (
        <>
          <FormSection step={1} title={t("mobile.admin.chat.sectionRoom", "The room")} color={a.strong}>
            <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
              <View style={{ width: 80 }}>
                <TextField label={t("mobile.admin.chat.emoji", "Emoji")} value={f.emoji} onChangeText={(v) => set("emoji", v)} placeholder="💬" maxLength={8} />
              </View>
              <View style={{ flex: 1 }}>
                <TitleInput label={t("mobile.admin.chat.name", "Name")} placeholder={t("mobile.admin.chat.namePlaceholder", "Room name")} value={f.name} onChangeText={(v) => set("name", v)} color={a.color} />
              </View>
            </View>
            <TextField
              label={t("mobile.admin.chat.slug", "Link name (slug)")}
              value={f.slug}
              onChangeText={(v) => set("slug", v.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
              placeholder={t("mobile.admin.chat.slugPlaceholder", "From the name")}
              autoCapitalize="none"
              autoCorrect={false}
              hint={isNew ? t("mobile.admin.chat.slugHintNew", "Optional. Made from the name when blank.") : t("mobile.admin.chat.slugHint", "Changing it breaks old links to this room.")}
            />
            <TextField label={t("mobile.admin.chat.description", "Description")} value={f.description} onChangeText={(v) => set("description", v)} multiline placeholder={t("mobile.admin.chat.descriptionPlaceholder", "What's this room for?")} />
            <TextField label={t("mobile.admin.chat.rules", "Rules")} value={f.rulesText} onChangeText={(v) => set("rulesText", v)} multiline placeholder={t("mobile.admin.chat.rulesPlaceholder", "Shown at the top of the room")} style={{ minHeight: 100, textAlignVertical: "top", paddingVertical: spacing.md }} />
          </FormSection>

          <FormSection step={2} title={t("mobile.admin.chat.sectionWho", "Who can take part")} color={a.strong}>
            {TIERS.map((x) => (
              <Card key={x.value} onPress={() => set("tier", x.value)} accessibilityLabel={`${t.msg(x.label)}. ${t.msg(x.hint)}`} color={x.value === "CRISIS" ? statusColors.danger : a.color} tinted={f.tier === x.value} padding={spacing.md}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <AppText variant="label" style={{ flex: 1 }}>
                    {t.msg(x.label)}
                  </AppText>
                  {f.tier === x.value ? <StatusPill label={t("mobile.admin.chat.selected", "Selected")} color={x.value === "CRISIS" ? statusColors.danger : a.color} /> : null}
                </View>
                <AppText variant="caption" tone="muted">
                  {t.msg(x.hint)}
                </AppText>
              </Card>
            ))}
            <Checkbox checked={f.allowAnonymous} onChange={(c) => set("allowAnonymous", c)} label={t("mobile.admin.chat.allowAnonymous", "Members can post anonymously")} />
            <TextField label={t("mobile.admin.chat.slowMode", "Slow mode (seconds between posts)")} value={f.slowModeSeconds} onChangeText={(v) => set("slowModeSeconds", v.replace(/[^\d]/g, ""))} keyboardType="number-pad" hint={t("mobile.admin.chat.slowModeHint", "0 = off. Moderators are exempt.")} />
          </FormSection>

          <FormSection step={3} title={t("mobile.admin.chat.sectionListing", "Listing")} color={a.strong}>
            <SelectField
              label={t("mobile.admin.chat.category", "Category")}
              value={f.categoryId}
              options={(cats.data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))}
              onChange={(v) => set("categoryId", v)}
              onClear={() => set("categoryId", "")}
              clearLabel={t("mobile.admin.chat.noCategory", "No category")}
              placeholder={t("mobile.admin.chat.noCategory", "No category")}
            />
            <SelectField
              label={t("mobile.admin.chat.country", "Country")}
              value={f.countryId}
              options={(countries.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emojiFlag }))}
              onChange={(v) => set("countryId", v)}
              onClear={() => set("countryId", "")}
              clearLabel={t("mobile.admin.chat.everywhere", "Everywhere")}
              placeholder={t("mobile.admin.chat.everywhere", "Everywhere")}
              searchable
            />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TextField
                  label={t("mobile.admin.chat.colour", "Colour")}
                  value={f.color}
                  onChangeText={(v) => set("color", v.trim())}
                  placeholder="#0EA5E9"
                  autoCapitalize="none"
                  leading={<View style={{ width: 18, height: 18, borderRadius: radius.pill, backgroundColor: /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(f.color) ? f.color : colors.border }} />}
                />
              </View>
              <View style={{ width: 110 }}>
                <TextField label={t("mobile.admin.chat.order", "Order")} value={f.sortOrder} onChangeText={(v) => set("sortOrder", v.replace(/[^\d-]/g, ""))} keyboardType="number-pad" />
              </View>
            </View>
            <Checkbox checked={f.isFeatured} onChange={(c) => set("isFeatured", c)} label={t("mobile.admin.chat.featureRoom", "Feature at the top of the room list")} />
            <SegmentedControl<AdminCore.AdminChatRoomStatus>
              options={[
                { value: "ACTIVE", label: t("mobile.admin.chat.filterActive", "Active") },
                { value: "ARCHIVED", label: t("mobile.admin.chat.archivedReadOnly", "Archived (read-only)") },
              ]}
              value={f.status}
              onChange={(s) => set("status", s)}
              color={a.strong}
            />
          </FormSection>

          {!isNew ? (
            <Card color={statusColors.danger} tinted>
              <AppText variant="cardTitle">{t("mobile.admin.chat.dangerZone", "Danger zone")}</AppText>
              <View style={{ flexDirection: "row" }}>
                <Button title={t("mobile.admin.chat.deleteRoom", "Delete room")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
              </View>
            </Card>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
