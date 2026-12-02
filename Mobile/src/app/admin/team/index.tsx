import { useState } from "react";
import { Modal, Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router } from "expo-router";
import { adminKey, OneTimeSecret, ROLE_LABEL, teamAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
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
const ROLE_HINT: Record<Role, Msg> = {
  OWNER: msg("mobile.admin.team.roleHintOwner", "Everything, including the team and payment keys."),
  ADMIN: msg("mobile.admin.team.roleHintAdmin", "Everything except the team and payment keys."),
  MODERATOR: msg("mobile.admin.team.roleHintModerator", "Moderation and content; no money or team."),
};

export default function AdminTeam() {
  const { colors, spacing, radius } = useTheme();
  const { width } = useWindowDimensions();
  const t = useT();
  const a = useArea("admin");
  const [q, setQ] = useState("");
  const [role, setRole] = useState<"all" | Role>("all");
  const [status, setStatus] = useState<"all" | "active" | "inactive">("all");
  const [page, setPage] = useState(1);
  const canManage = useAdminCan("manageTeam");
  const [invite, setInvite] = useState<{ email: string; displayName: string; password: string; role: Role } | null>(null);
  // The one-time password the invite returns; kept only in this state, never cached.
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);
  const list = useAdminQuery(adminKey("team", q.trim(), role, status, page), () => teamAdmin.list({ q: q.trim() || undefined, role, status, page, perPage: 25 }));
  const create = useAdminMutation(teamAdmin.create, {
    invalidate: [["admin", "team"]],
    onSuccess: (r) => {
      setInvite(null);
      setCreated({ name: r.item.displayName, email: r.item.email, password: r.initialPassword });
    },
  });
  const d = list.data;

  const inv = invite;
  const err = inv
    ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(inv.email.trim())
      ? t("mobile.admin.team.emailInvalid", "Enter a valid email.")
      : inv.displayName.trim().length < 2 || inv.displayName.trim().length > 60
        ? t("mobile.admin.team.nameLength", "Name must be 2–60 characters.")
        : inv.password && inv.password.length < 8
          ? t("mobile.admin.team.passwordLength", "Password must be at least 8 characters (or leave it blank to generate one).")
          : null
    : null;

  return (
    <>
      <PageList
        area="admin"
        title={t("mobile.admin.team.title", "Admin team 🛡️")}
        subtitle={d ? t.plural("mobile.admin.team.count", d.total, { one: "{count} staff account", other: "{count} staff accounts" }) : undefined}
        action={canManage ? { label: t("mobile.admin.team.invite", "Invite"), icon: "person-add-alt", onPress: () => setInvite({ email: "", displayName: "", password: "", role: "MODERATOR" }) } : undefined}
        controls={
          <View style={{ gap: spacing.sm }}>
            <SearchField value={q} onChangeText={(v) => { setQ(v); setPage(1); }} label={t("mobile.admin.team.searchLabel", "Search admins")} placeholder={t("mobile.admin.team.searchPlaceholder", "Search name or email")} />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(["all", "OWNER", "ADMIN", "MODERATOR"] as const).map((r) => (
                <Chip key={r} label={r === "all" ? t("mobile.admin.team.allRoles", "All roles") : ROLE_LABEL[r]} color={a.color} activeColor={a.strong} textColor={a.text} active={role === r} onPress={() => { setRole(r); setPage(1); }} />
              ))}
            </View>
            <SegmentedControl
              options={[
                { value: "all", label: t("mobile.admin.team.filterAll", "All") },
                { value: "active", label: t("mobile.admin.team.filterActive", "Active") },
                { value: "inactive", label: t("mobile.admin.team.filterDeactivated", "Deactivated") },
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
          <Card onPress={() => router.push({ pathname: "/admin/team/[id]", params: { id: m.id } })} accessibilityLabel={`${m.displayName}, ${ROLE_LABEL[m.role]}`} color={a.color}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
              <Avatar name={m.displayName} size={44} color={a.color} />
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="cardTitle">{m.displayName}</AppText>
                <AppText variant="caption" tone="muted">
                  {m.email}
                </AppText>
                <AppText variant="caption" style={{ color: colors.textSubtle }}>
                  {m.lastLoginAt ? t("mobile.admin.team.lastSignedIn", "Last signed in {when}", { when: timeAgo(m.lastLoginAt) }) : t("mobile.admin.team.neverSignedIn", "Never signed in")}
                </AppText>
              </View>
              <View style={{ alignItems: "flex-end", gap: spacing.xs }}>
                <StatusPill label={ROLE_LABEL[m.role]} color={m.role === "OWNER" ? a.strong : m.role === "ADMIN" ? a.color : a.second} />
                {!m.isActive ? <StatusPill label={t("mobile.admin.team.deactivated", "Deactivated")} color={statusColors.neutral} /> : null}
              </View>
            </View>
          </Card>
        )}
        ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
        ListEmptyComponent={list.isPending ? <LoadingView /> : list.isError ? <ErrorView error={list.error} onRetry={() => list.refetch()} /> : <EmptyState emoji="🛡️" title={t("mobile.admin.team.emptyTitle", "Nobody matches")} message={t("mobile.admin.team.emptyHint", "Try another filter.")} color={a.color} />}
        ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
        refreshing={list.isRefetching}
        onRefresh={() => void list.refetch()}
      />

      <Modal visible={!!inv} transparent animationType="fade" onRequestClose={() => setInvite(null)}>
        <Pressable
          style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: width >= 640 ? "center" : "flex-end", alignItems: "center" }}
          onPress={() => setInvite(null)}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.ui.close", "Close")}
        >
          <Pressable onPress={() => undefined} accessible={false} style={{ width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: colors.surface, borderRadius: radius.xxl, padding: spacing.lg }}>
            {inv ? (
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: spacing.md }}>
                <View style={{ flexDirection: "row", alignItems: "center" }}>
                  <AppText variant="section" style={{ flex: 1 }}>
                    {t("mobile.admin.team.inviteTitle", "Invite an admin")}
                  </AppText>
                  <Pressable onPress={() => setInvite(null)} accessibilityRole="button" accessibilityLabel={t("mobile.admin.team.close", "Close")} hitSlop={spacing.md}>
                    <Icon name="close" size={22} />
                  </Pressable>
                </View>
                <AppText variant="caption" tone="muted">
                  {t("mobile.admin.team.inviteHint", "Only an owner can invite. Admin accounts are separate from member accounts.")}
                </AppText>
                <TextField label={t("mobile.admin.team.email", "Email")} value={inv.email} onChangeText={(v) => setInvite({ ...inv, email: v })} autoCapitalize="none" keyboardType="email-address" />
                <TextField label={t("mobile.admin.team.name", "Name")} value={inv.displayName} onChangeText={(v) => setInvite({ ...inv, displayName: v })} maxLength={60} />
                <TextField label={t("mobile.admin.team.passwordOptional", "Password (optional)")} value={inv.password} onChangeText={(v) => setInvite({ ...inv, password: v })} secureTextEntry hint={t("mobile.admin.team.passwordHint", "Leave blank and a strong one is generated.")} />
                <View style={{ gap: spacing.sm }}>
                  <AppText variant="label">{t("mobile.admin.team.role", "Role")}</AppText>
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
                          {ROLE_LABEL[r]}
                        </AppText>
                        {inv.role === r ? <Icon name="check-circle" size={18} color={a.color} /> : null}
                      </View>
                      <AppText variant="caption" tone="muted">
                        {t.msg(ROLE_HINT[r])}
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
                  title={t("mobile.admin.team.createSubmit", "Create admin account")}
                  loadingTitle={t("mobile.admin.team.creating", "Creating…")}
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

      <OneTimeSecret
        secret={created?.password ?? null}
        title={t("mobile.admin.team.createdTitle", "{name} can sign in now", { name: created?.name ?? "" })}
        message={t("mobile.admin.team.createdHint", "They sign in with {email} and this password:", { email: created?.email ?? "" })}
        onClose={() => setCreated(null)}
      />
    </>
  );
}
