/**
 * Audit log: every action an admin took, newest first (system.audit — Super
 * Admins and General Admins). Filters: action, search (reason, member name or
 * email) and one member. A member's screen opens it with `targetUserId`.
 */
import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { adminActionColor, adminActionLabel, adminKey, auditAdmin, readableDateTime, useAdminCan, useAdminQuery, usersAdmin } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, Chip, EmptyState, ErrorView, IconButton, LoadingView, Page, Pager, PageList, SearchField, StatusPill } from "@/ui";

interface Member {
  id: string;
  name: string;
}

/** Free-form audit `meta` -> "key: value" pairs (nested values as compact JSON). */
function metaPairs(meta: unknown): [string, string][] {
  if (!meta || typeof meta !== "object" || Array.isArray(meta)) return [];
  return Object.entries(meta as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .map(([k, v]) => [k, typeof v === "object" ? JSON.stringify(v) : String(v)]);
}

/** Pick one member to filter by (searches the members list). */
function MemberPicker({ open, onPick, onClose }: { open: boolean; onPick: (m: Member) => void; onClose: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const a = useArea("social");
  const [q, setQ] = useState("");
  const list = useAdminQuery(adminKey("users", "audit-picker", q.trim()), () => usersAdmin.list({ q: q.trim() || undefined, perPage: 10 }), open);

  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
        onPress={onClose}
        accessible={false}
      >
        <Pressable onPress={() => undefined} accessible={false} style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg, gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <AppText variant="section" style={{ flex: 1 }} accessibilityRole="header">
              {t("mobile.admin.security.pickMemberTitle", "Filter by member")}
            </AppText>
            <IconButton icon="close" label={t("mobile.admin.security.close", "Close")} onPress={onClose} />
          </View>
          <SearchField value={q} onChangeText={setQ} label={t("mobile.admin.security.pickMemberSearch", "Search members")} placeholder={t("mobile.admin.security.pickMemberPlaceholder", "Search name or email")} />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.sm }}>
            {list.isPending ? (
              <LoadingView />
            ) : list.isError ? (
              <ErrorView error={list.error} onRetry={() => void list.refetch()} />
            ) : (list.data?.items ?? []).length === 0 ? (
              <AppText tone="muted">{t("mobile.admin.security.pickMemberEmpty", "No members match.")}</AppText>
            ) : (
              (list.data?.items ?? []).map((u) => (
                <Card key={u.id} onPress={() => onPick({ id: u.id, name: u.displayName })} accessibilityLabel={u.displayName} color={a.color}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                    <Avatar uri={u.avatarUrl} name={u.displayName} size={36} color={a.color} />
                    <View style={{ flex: 1 }}>
                      <AppText variant="cardTitle">{u.displayName}</AppText>
                      <AppText variant="caption" tone="muted">
                        {u.email}
                      </AppText>
                    </View>
                  </View>
                </Card>
              ))
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export default function AdminAuditLog() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const canView = useAdminCan("auditLog");
  const canMembers = useAdminCan("members");
  const params = useLocalSearchParams<{ targetUserId?: string; memberName?: string }>();
  const [member, setMember] = useState<Member | null>(params.targetUserId ? { id: params.targetUserId, name: params.memberName ?? "" } : null);
  const [action, setAction] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [picking, setPicking] = useState(false);

  const list = useAdminQuery(
    adminKey("audit-log", action, member?.id, q.trim(), page),
    () => auditAdmin.list({ action: action ?? undefined, targetUserId: member?.id, q: q.trim() || undefined, page, perPage: 25 }),
    canView,
  );
  const d = list.data;
  const filtered = !!action || !!member || !!q.trim();

  const pickMember = (m: Member | null) => {
    setMember(m);
    setPage(1);
  };

  if (!canView) {
    return (
      <Page area="admin" title={t("mobile.admin.security.auditTitle", "Audit log")} back>
        <EmptyState emoji="🔒" title={t("mobile.admin.security.noAccessTitle", "Not for your role")} message={t("mobile.admin.security.noAccess", "The audit log needs the audit permission (Super Admins and General Admins).")} color={a.color} />
      </Page>
    );
  }

  return (
    <>
      <PageList
        area="admin"
        title={t("mobile.admin.security.auditTitle", "Audit log")}
        subtitle={d ? t.plural("mobile.admin.security.auditCount", d.total, { one: "{count} admin action", other: "{count} admin actions" }) : t("mobile.admin.security.auditSubtitle", "Every action the team took")}
        back
        controls={
          <View style={{ gap: spacing.sm }}>
            <SearchField
              value={q}
              onChangeText={(v) => {
                setQ(v);
                setPage(1);
              }}
              label={t("mobile.admin.security.searchLabel", "Search the audit log")}
              placeholder={t("mobile.admin.security.searchPlaceholder", "Reason, member name or email")}
            />
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
              {member ? (
                <Chip
                  label={member.name ? t("mobile.admin.security.memberFilter", "Member: {name}", { name: member.name }) : t("mobile.admin.security.memberFilterOne", "One member")}
                  color={a.color}
                  activeColor={a.strong}
                  textColor={a.text}
                  active
                  onClear={() => pickMember(null)}
                />
              ) : null}
              {canMembers ? (
                <Button title={member ? t("mobile.admin.security.changeMember", "Change member") : t("mobile.admin.security.chooseMember", "Filter by member")} icon="filter" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => setPicking(true)} />
              ) : null}
            </View>
            {d && d.actions.length ? (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
                <Chip label={t("mobile.admin.security.allActions", "All actions")} color={a.color} activeColor={a.strong} textColor={a.text} active={!action} onPress={() => { setAction(null); setPage(1); }} />
                {d.actions.map((x) => (
                  <Chip key={x} label={adminActionLabel(x)} color={a.color} activeColor={a.strong} textColor={a.text} active={action === x} onPress={() => { setAction(x); setPage(1); }} />
                ))}
              </ScrollView>
            ) : null}
          </View>
        }
        data={d?.items ?? []}
        keyExtractor={(x) => x.id}
        renderItem={({ item: x }) => {
          // Generic changes carry their own description ("Edited article").
          const what = x.action === "ADMIN_CHANGE" ? (x.meta as { what?: unknown } | null)?.what : undefined;
          const label = typeof what === "string" ? what : adminActionLabel(x.action);
          const adminName = x.admin?.displayName ?? t("mobile.admin.security.deletedAdmin", "A deleted admin");
          return (
            <Card color={adminActionColor(x.action)}>
              <View style={{ gap: 2 }}>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
                  <StatusPill label={label} color={adminActionColor(x.action)} />
                  <AppText variant="caption" style={{ color: colors.textSubtle }}>
                    {timeAgo(x.createdAt)}
                  </AppText>
                </View>
                <AppText variant="cardTitle" style={{ marginTop: spacing.xxs }}>
                  {t("mobile.admin.security.byAdmin", "By {admin}", { admin: adminName })}
                </AppText>
                {x.targetUser ? (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, alignItems: "center" }}>
                    <AppText variant="caption" tone="muted">
                      {t("mobile.admin.security.memberLine", "Member: {name} · {email}", { name: x.targetUser.displayName, email: x.targetUser.email })}
                    </AppText>
                    {member?.id !== x.targetUser.id ? (
                      <Pressable
                        onPress={() => pickMember({ id: x.targetUser!.id, name: x.targetUser!.displayName })}
                        accessibilityRole="button"
                        accessibilityLabel={t("mobile.admin.security.onlyThisMemberA11y", "Show only {name}'s history", { name: x.targetUser.displayName })}
                        hitSlop={spacing.xs}
                      >
                        <AppText variant="caption" style={{ color: a.text, fontWeight: "700" }}>
                          {t("mobile.admin.security.onlyThisMember", "Only this member")}
                        </AppText>
                      </Pressable>
                    ) : null}
                    {canMembers ? (
                      <Pressable
                        onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: x.targetUser!.id } })}
                        accessibilityRole="link"
                        hitSlop={spacing.xs}
                      >
                        <AppText variant="caption" style={{ color: a.text, fontWeight: "700" }}>
                          {t("mobile.admin.security.openMember", "Open member")}
                        </AppText>
                      </Pressable>
                    ) : null}
                  </View>
                ) : null}
                {x.reason ? <AppText selectable>“{x.reason}”</AppText> : null}
                {metaPairs(x.meta).map(([k, v]) => (
                  <AppText key={k} variant="caption" tone="muted" selectable>
                    {k}: {v}
                  </AppText>
                ))}
                <AppText variant="caption" style={{ color: colors.textSubtle }}>
                  {readableDateTime(x.createdAt)}
                </AppText>
              </View>
            </Card>
          );
        }}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={
          list.isPending ? (
            <LoadingView />
          ) : list.isError ? (
            <ErrorView error={list.error} onRetry={() => void list.refetch()} />
          ) : (
            <EmptyState
              emoji="🗂️"
              title={filtered ? t("mobile.admin.security.emptyFiltered", "Nothing matches") : t("mobile.admin.security.emptyTitle", "No admin actions yet")}
              message={filtered ? t("mobile.admin.security.emptyFilteredMessage", "Try another filter or search.") : t("mobile.admin.security.emptyMessage", "Bans, suspensions, removals and setting changes show up here.")}
              color={a.color}
              actionLabel={filtered ? t("mobile.admin.security.clearFilters", "Clear filters") : undefined}
              onAction={
                filtered
                  ? () => {
                      setAction(null);
                      setQ("");
                      pickMember(null);
                    }
                  : undefined
              }
            />
          )
        }
        ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />
      <MemberPicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(m) => {
          setPicking(false);
          pickMember(m);
        }}
      />
    </>
  );
}
