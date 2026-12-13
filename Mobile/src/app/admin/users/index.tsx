import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { adminKey, useAdminMutation, useAdminQuery, userState, usersAdmin } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Card,
  Checkbox,
  Chip,
  EmptyState,
  ErrorView,
  GradientButton,
  Icon,
  LoadingView,
  Pager,
  PageList,
  SearchField,
  SelectField,
  StatusPill,
  TextField,
} from "@/ui";
import type { AdminCore } from "@/types/api-types";

const STATUSES: readonly { value: AdminCore.AdminUserStatusFilter; label: Msg }[] = [
  { value: "all", label: msg("mobile.admin.users.filterAll", "All") },
  { value: "active", label: msg("mobile.admin.users.filterActive", "Active") },
  { value: "unverified", label: msg("mobile.admin.users.filterUnverified", "Unverified") },
  { value: "suspended", label: msg("mobile.admin.security.filterSuspended", "Suspended") },
  { value: "banned", label: msg("mobile.admin.users.filterBanned", "Banned") },
  { value: "inactive", label: msg("mobile.admin.users.filterDeactivated", "Deactivated") },
];
const SORTS: readonly { value: AdminCore.AdminUserSort; label: Msg }[] = [
  { value: "created_desc", label: msg("mobile.admin.users.sortNewest", "Newest first") },
  { value: "created_asc", label: msg("mobile.admin.users.sortOldest", "Oldest first") },
  { value: "last_login", label: msg("mobile.admin.users.sortLastLogin", "Last signed in") },
  { value: "name", label: msg("mobile.admin.users.sortName", "Name A–Z") },
];

export default function AdminUsers() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const a = useArea("social");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<AdminCore.AdminUserStatusFilter>("all");
  const [sort, setSort] = useState<AdminCore.AdminUserSort>("created_desc");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState<{ email: string; displayName: string; password: string; emailVerified: boolean } | null>(null);
  const list = useAdminQuery(adminKey("users", q.trim(), status, sort, page), () => usersAdmin.list({ q: q.trim() || undefined, status, sort, page, perPage: 25 }));
  const create = useAdminMutation(usersAdmin.create, {
    success: (r) => t("mobile.admin.users.created", "{name} created", { name: r.item.displayName }),
    invalidate: [["admin", "users"]],
    onSuccess: (r) => {
      setCreating(null);
      router.push({ pathname: "/admin/users/[id]", params: { id: r.item.id } });
    },
  });
  const d = list.data;

  const c = creating;
  const createError = c
    ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.email.trim())
      ? t("mobile.admin.users.emailInvalid", "Enter a valid email.")
      : c.displayName.trim().length < 2 || c.displayName.trim().length > 40
        ? t("mobile.admin.users.nameLength", "Name must be 2–40 characters.")
        : c.password.length < 8
          ? t("mobile.admin.users.passwordLength", "Password must be at least 8 characters.")
          : null
    : null;

  return (
    <>
      <PageList
        area="social"
        title={t("mobile.admin.users.title", "Members")}
        subtitle={d ? t.plural("mobile.admin.users.count", d.total, { one: "{count} member", other: "{count} members" }) : t("mobile.admin.users.subtitle", "Community accounts")}
        action={{ label: t("mobile.admin.users.new", "New"), icon: "person-add-alt", onPress: () => setCreating({ email: "", displayName: "", password: "", emailVerified: true }) }}
        controls={
          <View style={{ gap: spacing.sm }}>
            <SearchField value={q} onChangeText={(v) => { setQ(v); setPage(1); }} label={t("mobile.admin.users.searchLabel", "Search members")} placeholder={t("mobile.admin.users.searchPlaceholder", "Search name or email")} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {STATUSES.map((s) => (
                <Chip key={s.value} label={t.msg(s.label)} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s.value} onPress={() => { setStatus(s.value); setPage(1); }} />
              ))}
            </View>
            <SelectField label={t("mobile.admin.users.sort", "Sort")} value={sort} options={SORTS.map((o) => ({ value: o.value, label: t.msg(o.label) }))} onChange={(v) => { setSort(v); setPage(1); }} />
          </View>
        }
        data={d?.items ?? []}
        keyExtractor={(u) => u.id}
        renderItem={({ item: u }) => {
          const st = userState(u);
          return (
            <Card onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: u.id } })} accessibilityLabel={`${u.displayName}, ${st.label}`} color={a.color}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
                <Avatar uri={u.avatarUrl} name={u.displayName} size={44} color={a.color} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="cardTitle">
                    {u.displayName}
                  </AppText>
                  <AppText variant="caption" tone="muted">
                    {u.email}
                  </AppText>
                  <AppText variant="caption" style={{ color: colors.textSubtle }}>
                    {u.lastLoginAt
                      ? t("mobile.admin.users.joinedLastSeen", "Joined {joined} · last seen {seen}", { joined: timeAgo(u.createdAt), seen: timeAgo(u.lastLoginAt) })
                      : t("mobile.admin.users.joinedNeverSignedIn", "Joined {joined} · never signed in", { joined: timeAgo(u.createdAt) })}
                  </AppText>
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, marginTop: spacing.xxs }}>
                    <StatusPill label={st.label} color={st.color} />
                    {/* Banned/suspended/deactivated wins the main pill; still flag an unconfirmed email. */}
                    {!u.emailVerifiedAt && (u.bannedAt || u.suspendedUntil || !u.isActive) ? <StatusPill label={t("mobile.admin.userState.unverified", "Unverified")} color={statusColors.warning} /> : null}
                  </View>
                </View>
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
            <EmptyState emoji="👥" title={q.trim() ? t("mobile.admin.users.noMatch", "Nobody matches “{query}”", { query: q.trim() }) : t("mobile.admin.users.empty", "No members here")} message={t("mobile.admin.users.emptyHint", "Try another filter.")} color={a.color} actionLabel={t("mobile.admin.users.clearFilters", "Clear filters")} onAction={() => { setQ(""); setStatus("all"); }} />
          )
        }
        ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!c} transparent animationType="fade" onRequestClose={() => setCreating(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
          onPress={() => setCreating(null)}
          accessible={false}
        >
          <Pressable onPress={() => undefined} accessible={false} style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {c ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {t("mobile.admin.users.createTitle", "Create a member")}
                  </AppText>
                  <Pressable onPress={() => setCreating(null)} accessibilityRole="button" accessibilityLabel={t("mobile.admin.users.close", "Close")} hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                <TextField label={t("mobile.admin.users.email", "Email")} value={c.email} onChangeText={(v) => setCreating({ ...c, email: v })} autoCapitalize="none" keyboardType="email-address" />
                <TextField label={t("mobile.admin.users.displayName", "Display name")} value={c.displayName} onChangeText={(v) => setCreating({ ...c, displayName: v })} maxLength={40} />
                <TextField label={t("mobile.admin.users.password", "Password")} value={c.password} onChangeText={(v) => setCreating({ ...c, password: v })} secureTextEntry hint={t("mobile.admin.users.passwordHint", "At least 8 characters. Share it with them securely.")} />
                <Checkbox checked={c.emailVerified} onChange={(v) => setCreating({ ...c, emailVerified: v })} label={t("mobile.admin.users.markConfirmed", "Mark the email as already confirmed")} />
                {createError ? (
                  <AppText variant="caption" tone="danger">
                    {createError}
                  </AppText>
                ) : null}
                <GradientButton
                  title={t("mobile.admin.users.createSubmit", "Create member")}
                  loadingTitle={t("mobile.admin.users.creating", "Creating…")}
                  loading={create.isPending}
                  disabled={!!createError}
                  gradient={[a.strong, a.deep]}
                  onPress={() => create.mutate({ email: c.email.trim().toLowerCase(), displayName: c.displayName.trim(), password: c.password, emailVerified: c.emailVerified })}
                />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
