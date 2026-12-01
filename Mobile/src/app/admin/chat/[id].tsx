import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, chatAdmin, humanize, orNull, statusColor, useAdminMutation, useAdminQuery, useEditForm } from "@/features/admin";
import { useCountries } from "@/features/auth";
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
  promptText,
  SegmentedControl,
  SelectField,
  StatTile,
  StatusPill,
  StickyBar,
  TextField,
  TitleInput,
} from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Tab = "settings" | "members" | "messages";
type MsgFilter = NonNullable<AdminCore.AdminChatMessagesQuery["status"]>;

interface Form {
  name: string;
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
const EMPTY: Form = { name: "", description: "", tier: "PUBLIC", status: "ACTIVE", categoryId: "", countryId: "", emoji: "", color: "", allowAnonymous: false, isFeatured: false, sortOrder: "0", slowModeSeconds: "0", rulesText: "" };

const TIERS: readonly { value: AdminCore.AdminChatTier; label: string; hint: string }[] = [
  { value: "PUBLIC", label: "Public", hint: "Anyone can read and post without joining." },
  { value: "SUPPORT", label: "Support", hint: "Members join to read and post." },
  { value: "CRISIS", label: "Crisis", hint: "Join to take part; shows the “Get help now” button." },
  { value: "CAVALRY", label: "Cavalry", hint: "Join to take part (helpers' room)." },
];

function Members({ roomId }: { roomId: string }) {
  const { colors, spacing } = useTheme();
  const a = useArea("search");
  const key = adminKey("chat-members", roomId);
  const q = useAdminQuery(key, () => chatAdmin.members(roomId));
  const upd = useAdminMutation(({ mid, b }: { mid: string; b: AdminCore.AdminChatMemberUpdateRequest }) => chatAdmin.updateMember(roomId, mid, b), { success: "Member updated.", invalidate: [key, ["admin", "chat-room", roomId]] });
  const rm = useAdminMutation((mid: string) => chatAdmin.removeMember(roomId, mid), { success: "Removed from the room.", invalidate: [key] });
  const members = q.data?.members ?? [];

  const ban = async (m: AdminCore.AdminChatMember) => {
    const reason = await promptText({ title: `Ban ${m.userName} from this room?`, message: "They can't post here any more. Reason (optional):", confirmText: "Ban", destructive: true });
    if (reason !== null) upd.mutate({ mid: m.id, b: { status: "BANNED", reason: reason || undefined } });
  };

  if (q.isPending) return <LoadingView />;
  if (!members.length) return <EmptyState emoji="👥" title="No members yet" message="People who join or post show up here." color={a.color} />;
  return (
    <View style={{ gap: spacing.sm }}>
      {members.map((m) => (
        <Card key={m.id}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Avatar uri={m.userAvatar} name={m.userName} size={40} color={a.color} />
            <View style={{ flex: 1 }}>
              <AppText variant="label">{m.userName}</AppText>
              <AppText variant="caption" tone="muted">
                Joined {timeAgo(m.joinedAt)}
                {!m.firstPostApproved ? " · first post not approved" : ""}
              </AppText>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              {m.role === "MODERATOR" ? <StatusPill label="Moderator" color={a.strong} /> : null}
              <StatusPill label={humanize(m.status)} color={m.status === "ACTIVE" ? statusColors.success : m.status === "BANNED" ? statusColors.danger : statusColors.warning} />
            </View>
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
            {m.status === "PENDING" ? <Button title="Approve" icon="check" size="sm" color={statusColors.success} disabled={upd.isPending} onPress={() => upd.mutate({ mid: m.id, b: { status: "ACTIVE" } })} /> : null}
            {!m.firstPostApproved ? <Button title="Approve first post" icon="done" variant="tonal" size="sm" color={statusColors.success} disabled={upd.isPending} onPress={() => upd.mutate({ mid: m.id, b: { approveFirstPost: true } })} /> : null}
            <Button
              title={m.role === "MODERATOR" ? "Make member" : "Make moderator"}
              icon={m.role === "MODERATOR" ? "remove-moderator" : "add-moderator"}
              variant="tonal"
              size="sm"
              color={a.color}
              textColor={a.text}
              disabled={upd.isPending}
              onPress={() => upd.mutate({ mid: m.id, b: { role: m.role === "MODERATOR" ? "MEMBER" : "MODERATOR" } })}
            />
            {m.status === "BANNED" ? (
              <Button title="Unban" icon="lock-open" variant="tonal" size="sm" color={statusColors.success} disabled={upd.isPending} onPress={() => upd.mutate({ mid: m.id, b: { status: "ACTIVE" } })} />
            ) : (
              <Button title="Ban" icon="block" variant="danger" size="sm" disabled={upd.isPending} onPress={() => void ban(m)} />
            )}
            <Button
              title="Remove"
              icon="person-remove"
              variant="ghost"
              size="sm"
              color={colors.danger}
              disabled={rm.isPending}
              onPress={async () => {
                if (await confirmAction({ title: `Remove ${m.userName}?`, message: "Removing clears a room ban too — use Ban to keep them out.", confirmText: "Remove", destructive: true })) rm.mutate(m.id);
              }}
            />
          </View>
        </Card>
      ))}
    </View>
  );
}

function Messages({ roomId }: { roomId: string }) {
  const { colors, spacing } = useTheme();
  const a = useArea("search");
  const [filter, setFilter] = useState<MsgFilter>("all");
  const key = adminKey("chat-messages", roomId, filter);
  const q = useAdminQuery(key, () => chatAdmin.messages(roomId, { status: filter }));
  const act = useAdminMutation(({ mid, b }: { mid: string; b: AdminCore.AdminChatMessageActionRequest }) => chatAdmin.messageAction(roomId, mid, b), { success: "Message updated.", invalidate: [["admin", "chat-messages", roomId], ["admin", "chat-room", roomId]] });
  const del = useAdminMutation((mid: string) => chatAdmin.removeMessage(roomId, mid), { success: "Message deleted.", invalidate: [["admin", "chat-messages", roomId]] });
  const messages = q.data?.messages ?? [];

  const remove = async (m: AdminCore.AdminChatMessage) => {
    const reason = await promptText({ title: "Remove this message?", message: "It's hidden from the room. Reason (optional):", confirmText: "Remove", destructive: true });
    if (reason !== null) act.mutate({ mid: m.id, b: { action: "remove", reason: reason || undefined } });
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        {(["all", "reported", "pending", "published", "removed"] as const).map((f) => (
          <Chip key={f} label={humanize(f)} color={a.color} activeColor={a.strong} textColor={a.text} active={filter === f} onPress={() => setFilter(f)} />
        ))}
      </View>
      <AppText variant="caption" tone="muted">
        Latest 100 messages.
      </AppText>
      {q.isPending ? (
        <LoadingView />
      ) : messages.length === 0 ? (
        <EmptyState emoji="💬" title="No messages here" message="Try another filter." color={a.color} />
      ) : (
        messages.map((m) => (
          <Card key={m.id}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, flexWrap: "wrap" }}>
              <AppText variant="label">
                {m.authorName}
                {m.isAnonymous ? " (anonymous)" : ""}
              </AppText>
              <AppText variant="caption" tone="muted">
                {timeAgo(m.createdAt)}
              </AppText>
              <StatusPill label={humanize(m.status)} color={statusColor(m.status)} />
              {m.isPinned ? <StatusPill label="📌 Pinned" color={a.second} /> : null}
              {m.reportCount ? <StatusPill label={`🚩 ${m.reportCount}`} color={statusColors.danger} /> : null}
            </View>
            <AppText style={m.status === "REMOVED" ? { textDecorationLine: "line-through", color: colors.textMuted } : undefined}>{m.body}</AppText>
            {m.removedReason ? <AppText variant="caption" tone="muted">Removed: {m.removedReason}</AppText> : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {m.status === "PENDING" ? <Button title="Approve" icon="check" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ mid: m.id, b: { action: "approve" } })} /> : null}
              {m.status === "REMOVED" ? (
                <Button title="Restore" icon="restore" variant="tonal" size="sm" color={statusColors.success} disabled={act.isPending} onPress={() => act.mutate({ mid: m.id, b: { action: "restore" } })} />
              ) : (
                <Button title="Remove" icon="remove-circle-outline" variant="danger" size="sm" disabled={act.isPending} onPress={() => void remove(m)} />
              )}
              <Button title={m.isPinned ? "Unpin" : "Pin"} icon="push-pin" variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={act.isPending} onPress={() => act.mutate({ mid: m.id, b: { action: m.isPinned ? "unpin" : "pin" } })} />
              <Button
                title="Delete"
                icon="delete-forever"
                variant="ghost"
                size="sm"
                color={colors.danger}
                disabled={del.isPending}
                onPress={async () => {
                  if (await confirmAction({ title: "Delete this message forever?", message: "Removing hides it; deleting erases it.", confirmText: "Delete", destructive: true })) del.mutate(m.id);
                }}
              />
            </View>
          </Card>
        ))
      )}
    </View>
  );
}

export default function ChatRoomAdmin() {
  const { colors, spacing, radius } = useTheme();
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
    success: "Room created ✨",
    invalidate,
    onSuccess: (res) => {
      markSaved();
      router.replace({ pathname: "/admin/chat/[id]", params: { id: res.id } });
    },
  });
  const update = useAdminMutation((b: AdminCore.AdminChatRoomInput) => chatAdmin.updateRoom(id, b), { success: "Room saved ✨", invalidate, onSuccess: markSaved });
  const remove = useAdminMutation(() => chatAdmin.removeRoom(id), { success: "Room deleted.", invalidate: [["admin", "chat-rooms"]], onSuccess: () => router.replace("/admin/chat") });

  if (!isNew && q.isPending) return <LoadingView />;
  if (!isNew && !r) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const slow = Number(f.slowModeSeconds);
  const blocker = !f.name.trim()
    ? "Give the room a name."
    : f.color && !/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(f.color)
      ? "Colour must be a hex value like #0EA5E9."
      : !Number.isInteger(slow) || slow < 0
        ? "Slow mode must be 0 or more seconds."
        : null;

  const body: AdminCore.AdminChatRoomInput = {
    name: f.name.trim(),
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
    if (await confirmAction({ title: `Delete “${r?.name}”?`, message: "This deletes the room with every message and membership. Archiving keeps the history.", confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };

  return (
    <Page
      area="search"
      title={isNew ? "New room 💬" : f.name || "Room"}
      subtitle={r ? `/${r.slug} · ${r.memberCount} members · ${r.messageCount} messages` : "Rooms are where members talk."}
      back
      onBack={() => void leave()}
      footer={
        tab === "settings" && (dirty || isNew) ? (
          <StickyBar status={blocker ?? (dirty ? "Ready to save ✨" : "No changes yet")} statusTone={blocker && dirty ? "danger" : dirty ? "success" : "muted"}>
            <GradientButton title={isNew ? "Create room" : "Save room"} loadingTitle="Saving…" loading={create.isPending || update.isPending} disabled={!!blocker || !dirty} gradient={[a.strong, a.deep]} onPress={() => (isNew ? create.mutate(body) : update.mutate(body))} />
          </StickyBar>
        ) : undefined
      }
    >
      {r ? (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="⏳" value={r.pendingMessages} label="Pending messages" color={statusColors.warning} onPress={() => setTab("messages")} />
            <StatTile emoji="🙋" value={r.pendingMembers} label="Pending members" color={statusColors.warning} onPress={() => setTab("members")} />
          </View>
          <SegmentedControl<Tab>
            options={[
              { value: "settings", label: "Settings" },
              { value: "members", label: "Members", count: r.memberCount },
              { value: "messages", label: "Messages" },
            ]}
            value={tab}
            onChange={setTab}
            color={a.strong}
          />
        </>
      ) : null}

      {tab === "members" && r ? <Members roomId={r.id} /> : null}
      {tab === "messages" && r ? <Messages roomId={r.id} /> : null}

      {tab === "settings" ? (
        <>
          <FormSection step={1} title="The room" color={a.strong}>
            <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
              <View style={{ width: 80 }}>
                <TextField label="Emoji" value={f.emoji} onChangeText={(t) => set("emoji", t)} placeholder="💬" maxLength={8} />
              </View>
              <View style={{ flex: 1 }}>
                <TitleInput label="Name" placeholder="Room name" value={f.name} onChangeText={(t) => set("name", t)} color={a.color} />
              </View>
            </View>
            <TextField label="Description" value={f.description} onChangeText={(t) => set("description", t)} multiline placeholder="What's this room for?" />
            <TextField label="Rules" value={f.rulesText} onChangeText={(t) => set("rulesText", t)} multiline placeholder="Shown at the top of the room" style={{ minHeight: 100, textAlignVertical: "top", paddingVertical: spacing.md }} />
          </FormSection>

          <FormSection step={2} title="Who can take part" color={a.strong}>
            {TIERS.map((t) => (
              <Card key={t.value} onPress={() => set("tier", t.value)} accessibilityLabel={`${t.label}. ${t.hint}`} color={t.value === "CRISIS" ? statusColors.danger : a.color} tinted={f.tier === t.value} padding={spacing.md}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                  <AppText variant="label" style={{ flex: 1 }}>
                    {t.label}
                  </AppText>
                  {f.tier === t.value ? <StatusPill label="Selected" color={t.value === "CRISIS" ? statusColors.danger : a.strong} /> : null}
                </View>
                <AppText variant="caption" tone="muted">
                  {t.hint}
                </AppText>
              </Card>
            ))}
            <Checkbox checked={f.allowAnonymous} onChange={(c) => set("allowAnonymous", c)} label="Members can post anonymously" />
            <TextField label="Slow mode (seconds between posts)" value={f.slowModeSeconds} onChangeText={(t) => set("slowModeSeconds", t.replace(/[^\d]/g, ""))} keyboardType="number-pad" hint="0 = off. Moderators are exempt." />
          </FormSection>

          <FormSection step={3} title="Listing" color={a.strong}>
            <SelectField
              label="Category"
              value={f.categoryId}
              options={(cats.data?.categories ?? []).map((c) => ({ value: c.id, label: c.name }))}
              onChange={(v) => set("categoryId", v)}
              onClear={() => set("categoryId", "")}
              clearLabel="No category"
              placeholder="No category"
            />
            <SelectField
              label="Country"
              value={f.countryId}
              options={(countries.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emojiFlag }))}
              onChange={(v) => set("countryId", v)}
              onClear={() => set("countryId", "")}
              clearLabel="Everywhere"
              placeholder="Everywhere"
              searchable
            />
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <View style={{ flex: 1 }}>
                <TextField
                  label="Colour"
                  value={f.color}
                  onChangeText={(t) => set("color", t.trim())}
                  placeholder="#0EA5E9"
                  autoCapitalize="none"
                  leading={<View style={{ width: 18, height: 18, borderRadius: radius.pill, backgroundColor: /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(f.color) ? f.color : colors.border }} />}
                />
              </View>
              <View style={{ width: 110 }}>
                <TextField label="Order" value={f.sortOrder} onChangeText={(t) => set("sortOrder", t.replace(/[^\d-]/g, ""))} keyboardType="number-pad" />
              </View>
            </View>
            <Checkbox checked={f.isFeatured} onChange={(c) => set("isFeatured", c)} label="★ Feature at the top of the room list" />
            <SegmentedControl<AdminCore.AdminChatRoomStatus>
              options={[
                { value: "ACTIVE", label: "Active" },
                { value: "ARCHIVED", label: "Archived (read-only)" },
              ]}
              value={f.status}
              onChange={(s) => set("status", s)}
              color={a.strong}
            />
          </FormSection>

          {!isNew ? (
            <Card color={statusColors.danger} tinted>
              <AppText variant="cardTitle">Danger zone ⚠️</AppText>
              <View style={{ flexDirection: "row" }}>
                <Button title="Delete room" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
              </View>
            </Card>
          ) : null}
        </>
      ) : null}
    </Page>
  );
}
