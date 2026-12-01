import { useCallback } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { router, useFocusEffect, type Href } from "expo-router";
import {
  adminCan,
  adminKey,
  dashboardAdmin,
  ROLE_LABEL,
  useAdminBell,
  useAdminQuery,
  useAdminSession,
  type AdminPermission,
} from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, areas, statusColors, useArea, useTheme, type AreaName } from "@/theme";
import { AppText, Card, ErrorView, GroupHeading, IconButton, Page, SectionHeader, StatTile, StatusPill } from "@/ui";

interface Tile {
  title: string;
  hint: string;
  emoji: string;
  area: AreaName;
  href: Href;
  /** Hidden when the signed-in role can't use it (the server would answer 403). */
  needs?: AdminPermission;
}

const GROUPS: readonly { label: string; tiles: readonly Tile[] }[] = [
  {
    label: "People & safety",
    tiles: [
      { title: "Members", hint: "Accounts, bans, activity", emoji: "👥", area: "social", href: "/admin/users" },
      { title: "Post moderation", hint: "Wall posts & comments", emoji: "🧹", area: "profile", href: "/admin/posts" },
      { title: "Reports", hint: "Flagged posts & comments", emoji: "🚩", area: "danger", href: "/admin/reports" },
      { title: "Banned words", hint: "Masked automatically", emoji: "🤐", area: "settings", href: "/admin/banned-words" },
      { title: "Chat rooms", hint: "Rooms, members, messages", emoji: "💬", area: "search", href: "/admin/chat" },
      { title: "Live", hint: "Broadcast moderation", emoji: "🎥", area: "live", href: "/admin/live" },
      { title: "Admin team", hint: "Staff accounts & roles", emoji: "🛡️", area: "admin", href: "/admin/team" },
    ],
  },
  {
    label: "Money",
    tiles: [
      { title: "Payouts", hint: "Withdrawal requests", emoji: "💸", area: "progress", href: "/admin/payouts", needs: "money" },
      { title: "Donations", hint: "Ledger & totals", emoji: "💝", area: "campaigns", href: "/admin/donations", needs: "money" },
      { title: "Payment settings", hint: "Stripe, fees, limits", emoji: "💳", area: "settings", href: "/admin/payments", needs: "money" },
    ],
  },
  {
    label: "System",
    tiles: [
      { title: "Settings", hint: "Site, email, storage, cache, streaming", emoji: "⚙️", area: "settings", href: "/admin/settings" },
      { title: "Email templates", hint: "What members receive", emoji: "✉️", area: "notifications", href: "/admin/email-templates" },
      { title: "Email logs", hint: "Sent, failed, queued", emoji: "📬", area: "notifications", href: "/admin/email-logs" },
      { title: "Translations", hint: "Languages & strings", emoji: "🌐", area: "search", href: "/admin/translations" },
      { title: "Media tools", hint: "Video processing (ffmpeg)", emoji: "🎞️", area: "saved", href: "/admin/media" },
    ],
  },
  {
    label: "Content",
    tiles: [
      { title: "Articles", hint: "Magazine stories", emoji: "📄", area: "journal", href: "/admin/articles" },
      { title: "Campaigns", hint: "Causes & attachments", emoji: "📣", area: "campaigns", href: "/admin/campaigns" },
      { title: "Events", hint: "Calendar & RSVPs", emoji: "📅", area: "events", href: "/admin/events" },
      { title: "Petitions", hint: "Review & close", emoji: "📜", area: "petitions", href: "/admin/petitions" },
      { title: "Library", hint: "Themes, clips, comments", emoji: "🎬", area: "saved", href: "/admin/library" },
      { title: "Daily reflections", hint: "Quote & question calendar", emoji: "🌤️", area: "journal", href: "/admin/reflections" },
    ],
  },
  {
    label: "Community",
    tiles: [
      { title: "Gratitude", hint: "Moderation queue", emoji: "💛", area: "notifications", href: "/admin/gratitude" },
      { title: "Town heroes", hint: "Nominations", emoji: "⭐", area: "social", href: "/admin/heroes" },
      { title: "Places", hint: "Directory & map", emoji: "📍", area: "places", href: "/admin/places" },
      { title: "Place reports", hint: "Members' reports", emoji: "🚩", area: "danger", href: "/admin/places/reports" },
    ],
  },
  {
    label: "Taxonomies",
    tiles: [
      { title: "Article categories", hint: "Magazine sections", emoji: "🗂️", area: "journal", href: "/admin/categories/article" },
      { title: "Event categories", hint: "Event types", emoji: "🏷️", area: "events", href: "/admin/categories/event" },
      { title: "Gratitude categories", hint: "Wall tabs", emoji: "💛", area: "notifications", href: "/admin/categories/gratitude" },
      { title: "Hero categories", hint: "Kinds of heroes", emoji: "⭐", area: "social", href: "/admin/categories/hero" },
      { title: "Live categories", hint: "Stream topics", emoji: "🎥", area: "live", href: "/admin/categories/live" },
      { title: "Campaign categories", hint: "Kinds of causes", emoji: "📣", area: "campaigns", href: "/admin/categories/campaign" },
      { title: "Petition categories", hint: "Petition topics", emoji: "📜", area: "petitions", href: "/admin/categories/petition" },
      { title: "Geography", hint: "Regions → states", emoji: "🌍", area: "search", href: "/admin/geography" },
    ],
  },
];

function QueueCard({ label, emoji, count, href, color }: { label: string; emoji: string; count: number | undefined; href: Href; color: string }) {
  const { colors, spacing, radius } = useTheme();
  const busy = (count ?? 0) > 0;
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${count ?? "loading"} waiting`}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: 150,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: busy ? alpha(color, "66") : colors.border,
        backgroundColor: busy ? alpha(color, "14") : colors.surface,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      <AppText style={{ fontSize: 22, lineHeight: 28 }}>{emoji}</AppText>
      <View style={{ flex: 1 }}>
        <AppText style={{ fontSize: 20, lineHeight: 24, fontWeight: "700", fontVariant: ["tabular-nums"], color: busy ? color : colors.text }}>{count ?? "–"}</AppText>
        <AppText variant="caption" tone="muted" numberOfLines={1}>
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

export default function AdminHome() {
  const { spacing, radius } = useTheme();
  const a = useArea("admin");
  const { width } = useWindowDimensions();
  const logout = useAdminSession((s) => s.logout);
  const admin = useAdminSession((s) => s.admin);
  const email = useAdminSession((s) => s.email);
  const role = admin?.role ?? null;
  const cols = width >= 1000 ? 4 : width >= 640 ? 3 : 2;

  // One call for every counter and review queue (GET /api/admin/dashboard).
  const dash = useAdminQuery(adminKey("dashboard"), dashboardAdmin.get, true, 30_000);
  const bell = useAdminBell();
  const d = dash.data;
  const qs = d?.queues;

  // Counts change on the review screens; refresh when coming back here.
  useFocusEffect(
    useCallback(() => {
      void dash.refetch();
    }, []), // eslint-disable-line react-hooks/exhaustive-deps
  );

  const refetchAll = () => [dash, bell].forEach((q) => void q.refetch());

  const signOut = async () => {
    if (await confirmAction({ title: "Sign out of the console?", message: "Your member account stays signed in.", confirmText: "Sign out" })) await logout();
  };

  const groups = GROUPS.map((g) => ({ ...g, tiles: g.tiles.filter((t) => !t.needs || adminCan(role, t.needs)) })).filter((g) => g.tiles.length > 0);
  const growth = d ? d.users.last7Days - d.users.previous7Days : 0;

  return (
    <Page
      area="admin"
      title="Admin console 🛠️"
      subtitle={admin ? `Signed in as ${admin.name}` : email ? `Signed in as ${email}` : "Content & catalog"}
      back={router.canGoBack()}
      right={
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <IconButton icon="notifications-none" label="Admin alerts" tone="glass" badge={bell.data?.unread || undefined} onPress={() => router.push("/admin/notifications")} />
          <IconButton icon="logout" label="Sign out of the console" tone="glass" onPress={() => void signOut()} />
        </View>
      }
      controls={
        admin ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessible accessibilityLabel={`${admin.name}, ${ROLE_LABEL[admin.role]}`}>
            <StatusPill label={ROLE_LABEL[admin.role]} color={admin.role === "OWNER" ? a.strong : admin.role === "ADMIN" ? a.color : statusColors.neutral} />
            <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
              {admin.email}
            </AppText>
          </View>
        ) : undefined
      }
      refreshing={dash.isRefetching}
      onRefresh={refetchAll}
    >
      {dash.isError && !d ? <ErrorView error={dash.error} onRetry={() => void dash.refetch()} /> : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Needs review ⏳" />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <QueueCard label="Reported posts" emoji="🚩" count={qs?.postReports} href="/admin/reports" color={statusColors.danger} />
          <QueueCard label="Events" emoji="📅" count={qs?.events} href="/admin/events" color={areas.events.strong} />
          <QueueCard label="Places" emoji="📍" count={qs?.places} href="/admin/places" color={areas.places.strong} />
          <QueueCard label="Place reports" emoji="🚩" count={qs?.placeReports} href="/admin/places/reports" color={statusColors.danger} />
          <QueueCard label="Gratitude" emoji="💛" count={qs?.gratitude} href="/admin/gratitude" color={areas.notifications.strong} />
          <QueueCard label="Town heroes" emoji="⭐" count={qs?.heroes} href="/admin/heroes" color={areas.social.strong} />
          <QueueCard label="Campaigns" emoji="📣" count={qs?.campaigns} href="/admin/campaigns" color={areas.campaigns.strong} />
          <QueueCard label="Petitions" emoji="📜" count={qs?.petitions} href="/admin/petitions" color={areas.petitions.strong} />
        </View>
      </View>

      {d ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title="Overview 📊" />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="👥" value={d.users.total} label="Members" color={areas.social.color} onPress={() => router.push("/admin/users")} />
            <StatTile emoji="🌱" value={`${d.users.last7Days}${growth > 0 ? " ↑" : growth < 0 ? " ↓" : ""}`} label="New this week" color={areas.social.color} />
            <StatTile emoji="✍️" value={d.posts.published} label={`Posts · ${d.posts.today} today`} color={areas.profile.color} onPress={() => router.push("/admin/posts")} />
            <StatTile emoji="💬" value={d.posts.publishedComments} label="Comments" color={areas.profile.color} />
            <StatTile emoji="✅" value={d.reports.resolvedLast7Days} label="Reports closed (7d)" color={statusColors.success} />
            <StatTile emoji="🛡️" value={d.admins.active} label="Active admins" color={a.color} onPress={() => router.push("/admin/team")} />
          </View>
          <AppText variant="caption" tone="muted">
            {d.users.verifiedRate}% verified · {d.users.unverifiedOver3Days} unverified for 3+ days · {d.geography.activeCountries} countries, {d.geography.activeStates} states active
          </AppText>
        </View>
      ) : null}

      {groups.map((g) => (
        <View key={g.label} style={{ gap: spacing.md }}>
          <GroupHeading label={g.label} count={g.tiles.length} color={a.text} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {g.tiles.map((t) => {
              const area = areas[t.area];
              return (
                <View key={t.title} style={{ width: `${(100 - (cols - 1) * 2) / cols}%` }}>
                  <Card onPress={() => router.push(t.href)} accessibilityLabel={`${t.title}. ${t.hint}`} color={area.color} style={{ minHeight: 112 }}>
                    <View style={{ width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: alpha(area.color, "22") }}>
                      <AppText style={{ fontSize: 20, lineHeight: 26 }}>{t.emoji}</AppText>
                    </View>
                    <AppText variant="cardTitle" numberOfLines={1}>
                      {t.title}
                    </AppText>
                    <AppText variant="caption" tone="muted" numberOfLines={1}>
                      {t.hint}
                    </AppText>
                  </Card>
                </View>
              );
            })}
          </View>
        </View>
      ))}

      {role === "MODERATOR" ? (
        <AppText variant="caption" tone="muted" align="center">
          As a moderator you won't see money screens, team changes or content deletes. Those need an owner or admin.
        </AppText>
      ) : null}
    </Page>
  );
}
