import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { adminKey, teamAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Card,
  Chip,
  EmptyState,
  ErrorView,
  GradientButton,
  Icon,
  LoadingView,
  Pager,
  PageList,
  SearchField,
  SegmentedControl,
  StatusPill,
  TextField,
} from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Role = AdminCore.AdminRole;
const ROLE_INFO: Record<Role, { label: string; hint: string }> = {
  OWNER: { label: "Owner", hint: "Everything, including the team and payment keys." },
  ADMIN: { label: "Admin", hint: "Everything except the team and payment keys." },
  MODERATOR: { label: "Moderator", hint: "Moderation and content; no money or team." },
};

export default function AdminTeam() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const a = useArea("admin");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"all" | Role>("all");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const canManage = useAdminCan("manageTeam");
  const [invite, setInvite] = useState<{ email: string; displayName: string; password: string; role: Role } | null>(null);
  const list = useAdminQuery(adminKey("team", q.trim(), role, status, page), () => teamAdmin.list({ q: q.trim() || undefined, role, status, page, perPage: 25 }));
  const create = useAdminMutation(teamAdmin.create, {
    invalidate: [["admin", "team"]],
    onSuccess: (r) => {
      setInvite(null);
      void confirmAction({
        title: `${r.item.displayName} can sign in now`,
        message: `Their password is:\n\n${r.initialPassword}\n\nCopy it now and share it securely — it won't be shown again.`,
        confirmText: "I've copied it",
        cancelText: "Close",
      });
    },
  });
  const d = list.data;

  const inv = invite;
  const err = inv
    ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inv.email.trim())
      ? "Enter a valid email."
      : inv.displayName.trim().length < 2 || inv.displayName.trim().length > 60
        ? "Name must be 2–60 characters."
        : inv.password && inv.password.length < 8
          ? "Password must be at least 8 characters (or leave it blank to generate one)."
          : null
    : null;

  return (
    <>
      <PageList
        area="admin"
        title="Admin team 🛡️"
        subtitle={d ? `${d.total} staff account${d.total === 1 ? "" : "s"}` : undefined}
        action={canManage ? { label: "Invite", icon: "person-add-alt", onPress: () => setInvite({ email: "", displayName: "", password: "", role: "MODERATOR" }) } : undefined}
        controls={
          <View style={{ gap: spacing.sm }}>
            <SearchField value={q} onChangeText={(t) => { setQ(t); setPage(1); }} label="Search admins" placeholder="Search name or email" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(["all", "OWNER", "ADMIN", "MODERATOR"] as const).map((r) => (
                <Chip key={r} label={r === "all" ? "All roles" : ROLE_INFO[r].label} color={a.color} activeColor={a.strong} textColor={a.text} active={role === r} onPress={() => { setRole(r); setPage(1); }} />
              ))}
            </View>
            <SegmentedControl
              options={[
                { value: "all", label: "All" },
                { value: "active", label: "Active" },
                { value: "inactive", label: "Deactivated" },
              ]}
              value={status}
              onChange={(v) => { setStatus(v); setPage(1); }}
              color={a.strong}
            />
          </View>
        }
        data={d?.items ?? []}
        keyExtractor={(m) => m.id}
        renderItem={({ item: m }) => (
          <Card onPress={() => router.push({ pathname: "/admin/team/[id]", params: { id: m.id } })} accessibilityLabel={`${m.displayName}, ${ROLE_INFO[m.role].label}`} color={a.color}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <Avatar name={m.displayName} size={44} color={a.color} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="cardTitle">{m.displayName}</AppText>
                <AppText variant="caption" tone="muted">
                  {m.email}
                </AppText>
                <AppText variant="caption" style={{ color: colors.textSubtle }}>
                  {m.lastLoginAt ? `Last signed in ${timeAgo(m.lastLoginAt)}` : "Never signed in"}
                </AppText>
              </View>
              <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
                <StatusPill label={ROLE_INFO[m.role].label} color={m.role === "OWNER" ? a.strong : m.role === "ADMIN" ? a.color : a.second} />
                {!m.isActive ? <StatusPill label="Deactivated" color={statusColors.neutral} /> : null}
              </View>
            </View>
          </Card>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🛡️" title="Nobody matches" message="Try another filter." color={a.color} />}
        ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!inv} transparent animationType="fade" onRequestClose={() => setInvite(null)}>
        <Pressable style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }} onPress={() => setInvite(null)}>
          <Pressable onPress={() => undefined} style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {inv ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    Invite an admin
                  </AppText>
                  <Pressable onPress={() => setInvite(null)} accessibilityRole="button" accessibilityLabel="Close" hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                <AppText variant="caption" tone="muted">
                  Only an owner can invite. Admin accounts are separate from member accounts.
                </AppText>
                <TextField label="Email" value={inv.email} onChangeText={(t) => setInvite({ ...inv, email: t })} autoCapitalize="none" keyboardType="email-address" />
                <TextField label="Name" value={inv.displayName} onChangeText={(t) => setInvite({ ...inv, displayName: t })} maxLength={60} />
                <TextField label="Password (optional)" value={inv.password} onChangeText={(t) => setInvite({ ...inv, password: t })} secureTextEntry hint="Leave blank and a strong one is generated." />
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="label">Role</AppText>
                  {(["MODERATOR", "ADMIN", "OWNER"] as const).map((r) => (
                    <Pressable
                      key={r}
                      onPress={() => setInvite({ ...inv, role: r })}
                      accessibilityRole="radio"
                      accessibilityState={{ selected: inv.role === r }}
                      style={{ padding: spacing.md, borderRadius: radius.lg, borderWidth: inv.role === r ? 2 : 1, borderColor: inv.role === r ? a.color : colors.border, gap: 2 }}
                    >
                      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                        <AppText variant="label" style={{ flex: 1 }}>
                          {ROLE_INFO[r].label}
                        </AppText>
                        {inv.role === r ? <Icon name="check-circle" size={18} color={a.color} /> : null}
                      </View>
                      <AppText variant="caption" tone="muted">
                        {ROLE_INFO[r].hint}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
                {err ? (
                  <AppText variant="caption" tone="danger">
                    {err}
                  </AppText>
                ) : null}
                <GradientButton
                  title="Create admin account"
                  loadingTitle="Creating…"
                  loading={create.isPending}
                  disabled={!!err}
                  gradient={[a.strong, a.deep]}
                  onPress={() => create.mutate({ email: inv.email.trim().toLowerCase(), displayName: inv.displayName.trim(), role: inv.role, ...(inv.password ? { password: inv.password } : {}) })}
                />
              </ScrollView>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}
