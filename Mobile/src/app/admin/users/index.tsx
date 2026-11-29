import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { adminKey, useAdminMutation, useAdminQuery, userState, usersAdmin } from "@/features/admin";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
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

const STATUSES: readonly { value: AdminCore.AdminUserStatusFilter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "unverified", label: "Unverified" },
  { value: "banned", label: "Banned" },
  { value: "inactive", label: "Deactivated" },
];
const SORTS: readonly { value: AdminCore.AdminUserSort; label: string }[] = [
  { value: "created_desc", label: "Newest first" },
  { value: "created_asc", label: "Oldest first" },
  { value: "last_login", label: "Last signed in" },
  { value: "name", label: "Name A–Z" },
];

export default function AdminUsers() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const a = useArea("social");
  const [q, setQ] = useState("");
  const [status, setStatus] = useState<AdminCore.AdminUserStatusFilter>("all");
  const [sort, setSort] = useState<AdminCore.AdminUserSort>("created_desc");
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState<{ email: string; displayName: string; password: string; emailVerified: boolean } | null>(null);
  const list = useAdminQuery(adminKey("users", q.trim(), status, sort, page), () => usersAdmin.list({ q: q.trim() || undefined, status, sort, page, perPage: 25 }));
  const create = useAdminMutation(usersAdmin.create, {
    success: (r) => `${r.item.displayName} created ✨`,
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
      ? "Enter a valid email."
      : c.displayName.trim().length < 2 || c.displayName.trim().length > 40
        ? "Name must be 2–40 characters."
        : c.password.length < 8
          ? "Password must be at least 8 characters."
          : null
    : null;

  return (
    <>
      <PageList
        area="social"
        title="Members 👥"
        subtitle={d ? `${d.total} member${d.total === 1 ? "" : "s"}` : "Community accounts"}
        action={{ label: "New", icon: "person-add-alt", onPress: () => setCreating({ email: "", displayName: "", password: "", emailVerified: true }) }}
        controls={
          <View style={{ gap: spacing.sm }}>
            <SearchField value={q} onChangeText={(t) => { setQ(t); setPage(1); }} label="Search members" placeholder="Search name or email" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {STATUSES.map((s) => (
                <Chip key={s.value} label={s.label} color={a.color} activeColor={a.strong} textColor={a.text} active={status === s.value} onPress={() => { setStatus(s.value); setPage(1); }} />
              ))}
            </View>
            <SelectField label="Sort" value={sort} options={SORTS} onChange={(v) => { setSort(v); setPage(1); }} />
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
                  <AppText variant="cardTitle" numberOfLines={1}>
                    {u.displayName}
                  </AppText>
                  <AppText variant="caption" tone="muted" numberOfLines={1}>
                    {u.email}
                  </AppText>
                  <AppText variant="caption" style={{ color: colors.textSubtle }}>
                    Joined {timeAgo(u.createdAt)}
                    {u.lastLoginAt ? ` · last seen ${timeAgo(u.lastLoginAt)}` : " · never signed in"}
                  </AppText>
                </View>
                <StatusPill label={st.label} color={st.color} />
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
            <EmptyState emoji="👥" title={q.trim() ? `Nobody matches “${q.trim()}”` : "No members here"} message="Try another filter." color={a.color} actionLabel="Clear filters" onAction={() => { setQ(""); setStatus("all"); }} />
          )
        }
        ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!c} transparent animationType="fade" onRequestClose={() => setCreating(null)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }} onPress={() => setCreating(null)}>
          <Pressable onPress={() => undefined} style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {c ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    Create a member
                  </AppText>
                  <Pressable onPress={() => setCreating(null)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                <TextField label="Email" value={c.email} onChangeText={(t) => setCreating({ ...c, email: t })} autoCapitalize="none" keyboardType="email-address" />
                <TextField label="Display name" value={c.displayName} onChangeText={(t) => setCreating({ ...c, displayName: t })} maxLength={40} />
                <TextField label="Password" value={c.password} onChangeText={(t) => setCreating({ ...c, password: t })} secureTextEntry hint="At least 8 characters. Share it with them securely." />
                <Checkbox checked={c.emailVerified} onChange={(v) => setCreating({ ...c, emailVerified: v })} label="Mark the email as already confirmed" />
                {createError ? (
                  <AppText variant="caption" tone="danger">
                    {createError}
                  </AppText>
                ) : null}
                <GradientButton
                  title="Create member"
                  loadingTitle="Creating…"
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
