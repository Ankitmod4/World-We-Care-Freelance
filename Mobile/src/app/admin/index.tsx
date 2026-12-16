import { useCallback } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { router, useFocusEffect, type Href } from "expo-router";
import {
  accessLabel,
  adminCan,
  adminKey,
  dashboardAdmin,
  groupsAdmin,
  humanize,
  useAdminBell,
  useAdminQuery,
  useAdminSession,
  type AdminPermission,
} from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, areas, readableText, statusColors, statusTextFor, useArea, useTheme, useTintedFill, type AreaName } from "@/theme";
import { AppText, Card, Emoji, ErrorView, GroupHeading, IconButton, Page, SectionHeader, StatTile, StatusPill } from "@/ui";

interface Tile {
  title: Msg;
  hint: Msg;
  emoji: string;
  area: AreaName;
  href: Href;
  /** Hidden when the admin's roles don't cover it (the server would answer 403). */
  needs: AdminPermission;
}

const GROUPS: readonly { label: Msg; tiles: readonly Tile[] }[] = [
  {
label: msg("mobile.admin.home.group.peopleSafety", "People & safety"),
    tiles: [
      { title: msg("mobile.admin.home.tile.members", "Members"), hint: msg("mobile.admin.home.tile.membersHint", "Accounts, bans, activity"), emoji: "👥", area: "social", href: "/admin/users", needs: "members" },
      { title: msg("mobile.admin.activity.tile", "Unusual activity"), hint: msg("mobile.admin.activity.tileHint", "Members whose activity looks unusual"), emoji: "🔎", area: "danger", href: "/admin/activity", needs: "manageMembers" },
      { title: msg("mobile.admin.home.tile.verifications", "Verifications"), hint: msg("mobile.admin.home.tile.verificationsHint", "Responders, teachers, organisations"), emoji: "🪪", area: "admin", href: "/admin/verifications", needs: "verifications" },
      { title: msg("mobile.admin.cavalry.req.tile", "Cavalry requests"), hint: msg("mobile.admin.cavalry.req.tileHint", "Help requests & incidents: review & reports"), emoji: "🛟", area: "live", href: "/admin/cavalry", needs: "cavalry" },
      { title: msg("mobile.admin.support.tile", "Support tickets"), hint: msg("mobile.admin.support.tileHint", "Help, complaints, payment disputes, appeals"), emoji: "🎧", area: "admin", href: "/admin/support", needs: "support" },
      { title: msg("mobile.admin.announce.tile", "Announcements"), hint: msg("mobile.admin.announce.tileHint", "Tell all members, or one group"), emoji: "📢", area: "admin", href: "/admin/announcements", needs: "announcements" },
      { title: msg("mobile.admin.home.tile.postModeration", "Post moderation"), hint: msg("mobile.admin.home.tile.postModerationHint", "Wall posts & comments"), emoji: "🧹", area: "profile", href: "/admin/posts", needs: "posts" },
      { title: msg("mobile.admin.home.tile.reports", "Reports"), hint: msg("mobile.admin.home.tile.reportsHint", "Flagged posts & comments"), emoji: "🚩", area: "danger", href: "/admin/reports", needs: "posts" },
      { title: msg("mobile.admin.home.tile.memberReports", "Other reports"), hint: msg("mobile.admin.home.tile.memberReportsHint", "Members, messages, comments, events…"), emoji: "💬", area: "danger", href: "/admin/comment-reports", needs: "posts" },
      { title: msg("mobile.admin.home.tile.bannedWords", "Banned words"), hint: msg("mobile.admin.home.tile.bannedWordsHint", "Masked automatically"), emoji: "🤐", area: "settings", href: "/admin/banned-words", needs: "posts" },
      { title: msg("mobile.admin.home.tile.chatRooms", "Chat rooms"), hint: msg("mobile.admin.home.tile.chatRoomsHint", "Rooms, members, messages"), emoji: "💬", area: "search", href: "/admin/chat", needs: "chat" },
      { title: msg("mobile.admin.home.tile.live", "Live"), hint: msg("mobile.admin.home.tile.liveHint", "Broadcast moderation"), emoji: "🎥", area: "live", href: "/admin/live", needs: "live" },
      { title: msg("mobile.admin.home.tile.liveReports", "Reported broadcasts"), hint: msg("mobile.admin.home.tile.liveReportsHint", "Live streams and live chat members reported"), emoji: "🚩", area: "danger", href: "/admin/comment-reports?kind=LIVE_STREAM", needs: "liveReports" },
      { title: msg("mobile.admin.home.tile.classReports", "Reported class chat"), hint: msg("mobile.admin.home.tile.classReportsHint", "Class chat messages members reported"), emoji: "🎓", area: "danger", href: "/admin/comment-reports?kind=CLASS_MESSAGE", needs: "classReports" },
      { title: msg("mobile.admin.home.tile.groupReports", "Reported groups"), hint: msg("mobile.admin.home.tile.groupReportsHint", "Groups members reported"), emoji: "👥", area: "danger", href: "/admin/comment-reports?kind=GROUP", needs: "groupReports" },
      { title: msg("mobile.admin.security.auditTile", "Audit log"), hint: msg("mobile.admin.security.auditTileHint", "Every admin action: bans, suspensions, removals"), emoji: "🗂️", area: "admin", href: "/admin/audit-log", needs: "auditLog" },
      { title: msg("mobile.admin.home.tile.adminTeam", "Admin team"), hint: msg("mobile.admin.home.tile.adminTeamHint", "Staff accounts & roles"), emoji: "🛡️", area: "admin", href: "/admin/team", needs: "manageTeam" },
    ],
  },
  {
label: msg("mobile.admin.home.group.money", "Money"),
    tiles: [
      { title: msg("mobile.admin.home.tile.payouts", "Payouts"), hint: msg("mobile.admin.home.tile.payoutsHint", "Withdrawal requests"), emoji: "💸", area: "progress", href: "/admin/payouts", needs: "payouts" },
      { title: msg("mobile.admin.home.tile.donations", "Donations"), hint: msg("mobile.admin.home.tile.donationsHint", "Ledger & totals"), emoji: "💝", area: "campaigns", href: "/admin/donations", needs: "donations" },
      { title: msg("mobile.admin.stats.tile", "Statistics"), hint: msg("mobile.admin.stats.tileHint", "Numbers for any range, by area"), emoji: "📈", area: "admin", href: "/admin/statistics", needs: "statistics" },
      { title: msg("mobile.admin.finance.tile", "Finance reports"), hint: msg("mobile.admin.finance.tileHint", "Money in, refunds, payouts, platform income"), emoji: "📊", area: "admin", href: "/admin/finance", needs: "finance" },
      { title: msg("mobile.admin.home.tile.paymentSettings", "Payment settings"), hint: msg("mobile.admin.home.tile.paymentSettingsHint", "Stripe, fees, limits"), emoji: "💳", area: "settings", href: "/admin/payments", needs: "money" },
    ],
  },
  {
label: msg("mobile.admin.home.group.system", "System"),
    tiles: [
      { title: msg("mobile.admin.home.tile.settings", "Settings"), hint: msg("mobile.admin.home.tile.settingsHint", "Site, email, storage, cache, streaming"), emoji: "⚙️", area: "settings", href: "/admin/settings", needs: "settingsHub" },
      { title: msg("mobile.admin.home.tile.emailTemplates", "Email templates"), hint: msg("mobile.admin.home.tile.emailTemplatesHint", "What members receive"), emoji: "✉️", area: "notifications", href: "/admin/email-templates", needs: "siteSettings" },
      { title: msg("mobile.admin.home.tile.emailLogs", "Email logs"), hint: msg("mobile.admin.home.tile.emailLogsHint", "Sent, failed, queued"), emoji: "📬", area: "notifications", href: "/admin/email-logs", needs: "siteSettings" },
      { title: msg("mobile.admin.home.tile.translations", "Translations"), hint: msg("mobile.admin.home.tile.translationsHint", "Languages & strings"), emoji: "🌐", area: "search", href: "/admin/translations", needs: "translations" },
      { title: msg("mobile.admin.home.tile.mediaTools", "Media tools"), hint: msg("mobile.admin.home.tile.mediaToolsHint", "Video processing (ffmpeg)"), emoji: "🎞️", area: "saved", href: "/admin/media", needs: "media" },
    ],
  },
  {
label: msg("mobile.admin.home.group.content", "Content"),
    tiles: [
      { title: msg("mobile.admin.home.tile.articles", "Articles"), hint: msg("mobile.admin.home.tile.articlesHint", "Magazine stories"), emoji: "📄", area: "journal", href: "/admin/articles", needs: "articles" },
      { title: msg("mobile.admin.home.tile.campaigns", "Campaigns"), hint: msg("mobile.admin.home.tile.campaignsHint", "Causes & attachments"), emoji: "📣", area: "campaigns", href: "/admin/campaigns", needs: "campaigns" },
      { title: msg("mobile.admin.home.tile.events", "Events"), hint: msg("mobile.admin.home.tile.eventsHint", "Calendar & RSVPs"), emoji: "📅", area: "events", href: "/admin/events", needs: "events" },
      { title: msg("mobile.admin.home.tile.petitions", "Petitions"), hint: msg("mobile.admin.home.tile.petitionsHint", "Review & close"), emoji: "📜", area: "petitions", href: "/admin/petitions", needs: "petitions" },
      { title: msg("mobile.admin.edu.tile", "Education"), hint: msg("mobile.admin.edu.tileHint", "Course review & classes"), emoji: "🎓", area: "library", href: "/admin/education", needs: "education" },
      { title: msg("mobile.admin.home.tile.library", "Library"), hint: msg("mobile.admin.home.tile.libraryHint", "Themes, clips, comments"), emoji: "🎬", area: "saved", href: "/admin/library", needs: "library" },
      { title: msg("mobile.admin.home.tile.dailyReflections", "Daily reflections"), hint: msg("mobile.admin.home.tile.dailyReflectionsHint", "Quote & question calendar"), emoji: "🌤️", area: "journal", href: "/admin/reflections", needs: "reflections" },
    ],
  },
  {
label: msg("mobile.admin.home.group.community", "Community"),
    tiles: [
      { title: msg("mobile.admin.home.tile.gratitude", "Gratitude"), hint: msg("mobile.admin.home.tile.gratitudeHint", "Moderation queue"), emoji: "💛", area: "notifications", href: "/admin/gratitude", needs: "gratitude" },
      { title: msg("mobile.admin.groups.tile", "Groups"), hint: msg("mobile.admin.groups.tileHint", "Review new groups, take groups down"), emoji: "👥", area: "groups", href: "/admin/groups", needs: "groups" },
      { title: msg("mobile.admin.confess.tile", "Confessions"), hint: msg("mobile.admin.confess.tileHint", "The Confession Wall: review & reports"), emoji: "🤫", area: "journal", href: "/admin/confessions", needs: "confessions" },
      { title: msg("mobile.admin.home.tile.townHeroes", "Town heroes"), hint: msg("mobile.admin.home.tile.townHeroesHint", "Nominations"), emoji: "⭐", area: "social", href: "/admin/heroes", needs: "heroes" },
      { title: msg("mobile.admin.home.tile.places", "Places"), hint: msg("mobile.admin.home.tile.placesHint", "Directory & map"), emoji: "📍", area: "places", href: "/admin/places", needs: "places" },
      { title: msg("mobile.admin.home.tile.placeReports", "Place reports"), hint: msg("mobile.admin.home.tile.placeReportsHint", "Members' reports"), emoji: "🚩", area: "danger", href: "/admin/places/reports", needs: "places" },
    ],
  },
  {
label: msg("mobile.admin.home.group.taxonomies", "Taxonomies"),
    tiles: [
      { title: msg("mobile.admin.home.tile.articleCategories", "Article categories"), hint: msg("mobile.admin.home.tile.articleCategoriesHint", "Magazine sections"), emoji: "🗂️", area: "journal", href: "/admin/categories/article", needs: "articles" },
      { title: msg("mobile.admin.home.tile.eventCategories", "Event categories"), hint: msg("mobile.admin.home.tile.eventCategoriesHint", "Event types"), emoji: "🏷️", area: "events", href: "/admin/categories/event", needs: "events" },
      { title: msg("mobile.admin.home.tile.gratitudeCategories", "Gratitude categories"), hint: msg("mobile.admin.home.tile.gratitudeCategoriesHint", "Wall tabs"), emoji: "💛", area: "notifications", href: "/admin/categories/gratitude", needs: "gratitude" },
      { title: msg("mobile.admin.confess.categoriesTile", "Confession categories"), hint: msg("mobile.admin.confess.categoriesTileHint", "Confession Wall topics"), emoji: "🤫", area: "journal", href: "/admin/categories/confession", needs: "confessions" },
      { title: msg("mobile.admin.groups.categoriesTile", "Group categories"), hint: msg("mobile.admin.groups.categoriesTileHint", "What groups are about"), emoji: "👥", area: "groups", href: "/admin/groups/categories", needs: "groups" },
      { title: msg("mobile.admin.home.tile.heroCategories", "Hero categories"), hint: msg("mobile.admin.home.tile.heroCategoriesHint", "Kinds of heroes"), emoji: "⭐", area: "social", href: "/admin/categories/hero", needs: "heroes" },
      { title: msg("mobile.admin.home.tile.liveCategories", "Live categories"), hint: msg("mobile.admin.home.tile.liveCategoriesHint", "Stream topics"), emoji: "🎥", area: "live", href: "/admin/categories/live", needs: "liveCategories" },
      { title: msg("mobile.admin.home.tile.campaignCategories", "Campaign categories"), hint: msg("mobile.admin.home.tile.campaignCategoriesHint", "Kinds of causes"), emoji: "📣", area: "campaigns", href: "/admin/categories/campaign", needs: "campaigns" },
      { title: msg("mobile.admin.home.tile.petitionCategories", "Petition categories"), hint: msg("mobile.admin.home.tile.petitionCategoriesHint", "Petition topics"), emoji: "📜", area: "petitions", href: "/admin/categories/petition", needs: "petitions" },
      { title: msg("mobile.admin.edu.categoriesTile", "Course subjects"), hint: msg("mobile.admin.edu.categoriesTileHint", "Education categories"), emoji: "📚", area: "library", href: "/admin/categories/course", needs: "education" },
      { title: msg("mobile.admin.home.tile.geography", "Geography"), hint: msg("mobile.admin.home.tile.geographyHint", "Regions → states"), emoji: "🌍", area: "search", href: "/admin/geography", needs: "geography" },
    ],
  },
];

/** One line in the "Recent" card: tap to open it. */
function RecentRow({ title, meta, onPress }: { title: string; meta: string; onPress: () => void }) {
  const { colors, spacing } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${meta}`}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: "center", paddingVertical: spacing.xs, opacity: pressed ? 0.7 : 1, borderTopWidth: 1, borderTopColor: colors.borderSoft })}
    >
      <AppText>{title}</AppText>
      <AppText variant="caption" tone="muted">
        {meta}
      </AppText>
    </Pressable>
  );
}

function QueueCard({ label, emoji, count, href, color }: { label: string; emoji: string; count: number | undefined; href: Href; color: string }) {
  const { colors, spacing, radius, scheme } = useTheme();
  const tinted = useTintedFill();
  const t = useT();
  const busy = (count ?? 0) > 0;
  return (
    <Pressable
      onPress={() => router.push(href)}
      accessibilityRole="button"
      accessibilityLabel={count === undefined ? t("mobile.admin.home.queueLoadingA11y", "{label}: loading", { label }) : t.plural("mobile.admin.home.queueWaitingA11y", count, { one: "{label}: {count} waiting", other: "{label}: {count} waiting" }, { label })}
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
        backgroundColor: busy ? tinted(color, "14") : colors.surface,
        transform: [{ scale: pressed ? 0.98 : 1 }],
      })}
    >
      <Emoji size={22}>{emoji}</Emoji>
      <View style={{ flex: 1 }}>
        <AppText variant="stat" style={{ fontVariant: ["tabular-nums"], color: busy ? readableText(statusTextFor(color, scheme), scheme) : colors.text }}>{count === undefined ? "–" : t.number(count)}</AppText>
        <AppText variant="caption" tone="muted">
          {label}
        </AppText>
      </View>
    </Pressable>
  );
}

export default function AdminHome() {
  const { spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const { width } = useWindowDimensions();
  const logout = useAdminSession((s) => s.logout);
  const admin = useAdminSession((s) => s.admin);
  const email = useAdminSession((s) => s.email);
  const can = (perm: AdminPermission) => adminCan(admin, perm);
  const cols = width >= 1000 ? 4 : width >= 640 ? 3 : width >= 320 ? 2 : 1;

  // One call for every counter and review queue (GET /api/admin/dashboard).
  const dash = useAdminQuery(adminKey("dashboard"), dashboardAdmin.get, true, 30_000);
  const bell = useAdminBell();
  const d = dash.data;
  const qs = d?.queues;
  // The dashboard has no group count: it has its own call.
  const canGroups = adminCan(admin, "groups");
  const groupCount = useAdminQuery(adminKey("group-count"), groupsAdmin.count, canGroups, 30_000);

  // Counts change on the review screens; refresh when coming back here.
  useFocusEffect(
    useCallback(() => {
      void dash.refetch();
      if (canGroups) void groupCount.refetch();
    }, [canGroups]), // eslint-disable-line react-hooks/exhaustive-deps
  );

  const refetchAll = () => {
    [dash, bell].forEach((q) => void q.refetch());
    if (canGroups) void groupCount.refetch();
  };

  const signOut = async () => {
    const ok = await confirmAction({
      title: t("mobile.admin.home.signOutConfirmTitle", "Sign out of the console?"),
      message: t("mobile.admin.home.signOutConfirmMessage", "Your member account stays signed in."),
      confirmText: t("mobile.admin.home.signOut", "Sign out"),
    });
    if (ok) await logout();
  };

  const groups = GROUPS.map((g) => ({ ...g, tiles: g.tiles.filter((tile) => can(tile.needs)) })).filter((g) => g.tiles.length > 0);
  const growth = d ? d.users.last7Days - d.users.previous7Days : 0;

  return (
    <Page
      area="admin"
      title={t("mobile.admin.home.title", "Admin console")}
      subtitle={
        admin
          ? t("mobile.admin.home.signedInAs", "Signed in as {name}", { name: admin.name })
          : email
            ? t("mobile.admin.home.signedInAs", "Signed in as {name}", { name: email })
            : t("mobile.admin.home.subtitle", "Content & catalog")
      }
      right={
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <IconButton icon="notifications-none" label={t("mobile.admin.home.alerts", "Admin alerts")} tone="glass" badge={bell.data?.unread || undefined} onPress={() => router.push("/admin/notifications")} />
          <IconButton icon="logout" label={t("mobile.admin.home.signOutA11y", "Sign out of the console")} tone="glass" onPress={() => void signOut()} />
        </View>
      }
      controls={
        admin ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessible accessibilityLabel={`${admin.name}, ${accessLabel(admin)}`}>
            <StatusPill label={accessLabel(admin)} color={admin.isSuperAdmin ? a.text : a.color} />
            <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
              {admin.email}
            </AppText>
          </View>
        ) : undefined
      }
      refreshing={dash.isRefetching}
      onRefresh={refetchAll}
    >
      {dash.isError && !d ? <ErrorView error={dash.error} onRetry={() => void dash.refetch()} /> : null}

      {(["posts", "events", "places", "gratitude", "heroes", "campaigns", "petitions", "verifications", "confessions", "groups", "cavalry", "education", "support"] as const).some(can) ? (
      <View style={{ gap: spacing.md }}>
        <SectionHeader emoji="⏳" title={t("mobile.admin.home.needsReview", "Needs review")} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {/* Older servers leave `verifications` out of the queues: no card then. */}
          {can("verifications") && (!qs || qs.verifications !== undefined) ? <QueueCard label={t("mobile.admin.home.queueVerifications", "Verifications")} emoji="🪪" count={qs?.verifications} href="/admin/verifications" color={statusColors.warning} /> : null}
          {can("posts") ? <QueueCard label={t("mobile.admin.home.queueReportedPosts", "Reported posts")} emoji="🚩" count={qs?.postReports} href="/admin/reports" color={statusColors.danger} /> : null}
          {can("posts") ? <QueueCard label={t("mobile.admin.home.queueMemberReports", "Other reports")} emoji="💬" count={qs?.commentReports} href="/admin/comment-reports" color={statusColors.danger} /> : null}
          {can("events") ? <QueueCard label={t("mobile.admin.home.queueEvents", "Events")} emoji="📅" count={qs?.events} href="/admin/events" color={areas.events.strong} /> : null}
          {can("places") ? <QueueCard label={t("mobile.admin.home.queuePlaces", "Places")} emoji="📍" count={qs?.places} href="/admin/places" color={areas.places.strong} /> : null}
          {can("places") ? <QueueCard label={t("mobile.admin.home.queuePlaceReports", "Place reports")} emoji="🚩" count={qs?.placeReports} href="/admin/places/reports" color={statusColors.danger} /> : null}
          {can("gratitude") ? <QueueCard label={t("mobile.admin.home.queueGratitude", "Gratitude")} emoji="💛" count={qs?.gratitude} href="/admin/gratitude" color={areas.notifications.strong} /> : null}
          {/* Older servers leave the Confession Wall counts out: no cards then. */}
          {can("confessions") && (!qs || qs.confessions !== undefined) ? <QueueCard label={t("mobile.admin.confess.queueHeld", "Confessions")} emoji="🤫" count={qs?.confessions} href="/admin/confessions" color={areas.journal.strong} /> : null}
          {can("confessions") && (!qs || qs.confessionReports !== undefined) ? <QueueCard label={t("mobile.admin.confess.queueReports", "Confession reports")} emoji="🚩" count={qs?.confessionReports} href="/admin/confessions/reports" color={statusColors.danger} /> : null}
          {/* Older servers have no group count: no card then. */}
          {canGroups && !groupCount.isError ? <QueueCard label={t("mobile.admin.groups.queuePending", "Groups")} emoji="👥" count={groupCount.data?.openCount} href="/admin/groups" color={areas.groups.strong} /> : null}
          {/* Older servers leave the Cavalry counts out: no cards then. */}
          {can("cavalry") && (!qs || qs.cavalryPending !== undefined) ? <QueueCard label={t("mobile.admin.cavalry.req.queuePending", "Cavalry requests")} emoji="🛟" count={qs?.cavalryPending} href="/admin/cavalry" color={areas.live.strong} /> : null}
          {can("cavalry") && (!qs || qs.cavalryReported !== undefined) ? <QueueCard label={t("mobile.admin.cavalry.req.queueReported", "Reported Cavalry requests")} emoji="🚩" count={qs?.cavalryReported} href="/admin/cavalry/reports" color={statusColors.danger} /> : null}
          {/* Older servers leave the course count out: no card then. */}
          {can("education") && (!qs || qs.coursesPending !== undefined) ? <QueueCard label={t("mobile.admin.edu.queuePending", "Courses")} emoji="🎓" count={qs?.coursesPending} href="/admin/education" color={areas.library.strong} /> : null}
          {can("education") && qs?.teacherProfileChanges !== undefined ? <QueueCard label={t("mobile.admin.edu.queueTeacherChanges", "Teacher profile changes")} emoji="🧑‍🏫" count={qs.teacherProfileChanges} href="/admin/education/teachers" color={areas.library.strong} /> : null}
          {/* Older servers leave the support counts out: no card then. */}
          {can("support") && (!qs || qs.supportOpen !== undefined) ? <QueueCard label={t("mobile.admin.support.queueOpen", "Support tickets")} emoji="🎧" count={qs?.supportOpen} href="/admin/support" color={statusColors.warning} /> : null}
          {can("support") && qs?.supportMine ? <QueueCard label={t("mobile.admin.support.queueMine", "Assigned to me")} emoji="🙋" count={qs.supportMine} href={{ pathname: "/admin/support", params: { assigned: "me" } }} color={statusColors.warning} /> : null}
          {can("heroes") ? <QueueCard label={t("mobile.admin.home.queueTownHeroes", "Town heroes")} emoji="⭐" count={qs?.heroes} href="/admin/heroes" color={areas.social.strong} /> : null}
          {can("campaigns") ? <QueueCard label={t("mobile.admin.home.queueCampaigns", "Campaigns")} emoji="📣" count={qs?.campaigns} href="/admin/campaigns" color={areas.campaigns.strong} /> : null}
          {can("petitions") ? <QueueCard label={t("mobile.admin.home.queuePetitions", "Petitions")} emoji="📜" count={qs?.petitions} href="/admin/petitions" color={areas.petitions.strong} /> : null}
        </View>
      </View>
      ) : null}

      {d ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader emoji="📊" title={t("mobile.admin.home.overview", "Overview")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="👥" value={d.users.total} label={t("mobile.admin.home.statMembers", "Members")} color={areas.social.color} onPress={can("members") ? () => router.push("/admin/users") : undefined} />
            <StatTile emoji="🌱" value={`${t.number(d.users.last7Days)}${growth > 0 ? " ↑" : growth < 0 ? " ↓" : ""}`} label={t("mobile.admin.home.statNewThisWeek", "New this week")} color={areas.social.color} />
            <StatTile emoji="✍️" value={d.posts.published} label={t("mobile.admin.home.statPosts", "Posts · {count} today", { count: t.number(d.posts.today) })} color={areas.profile.color} onPress={can("posts") ? () => router.push("/admin/posts") : undefined} />
            <StatTile emoji="💬" value={d.posts.publishedComments} label={t("mobile.admin.home.statComments", "Comments")} color={areas.profile.color} />
            <StatTile emoji="✅" value={d.reports.resolvedLast7Days} label={t("mobile.admin.home.statReportsClosed", "Reports closed (7d)")} color={statusColors.success} />
            <StatTile emoji="🛡️" value={d.admins.active} label={t("mobile.admin.home.statActiveAdmins", "Active admins")} color={a.color} onPress={can("manageTeam") ? () => router.push("/admin/team") : undefined} />
          </View>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.home.usersSummary", "{rate}% verified · {unverified} unverified for 3+ days · {countries} countries, {states} states active", {
              rate: t.number(d.users.verifiedRate),
              unverified: t.number(d.users.unverifiedOver3Days),
              countries: t.number(d.geography.activeCountries),
              states: t.number(d.geography.activeStates),
            })}
          </AppText>
        </View>
      ) : null}

      {d && ((d.recent.signups.length && can("members")) || ((d.recent.posts.length || d.recent.reports.length) && can("posts"))) ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader emoji="🕒" title={t("mobile.admin.home.recent", "Recent")} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {d.recent.signups.length && can("members") ? (
              <Card style={{ flexGrow: 1, flexBasis: 280 }}>
                <AppText variant="cardTitle">{t("mobile.admin.home.recentSignups", "New members")}</AppText>
                {d.recent.signups.map((u) => (
                  <RecentRow
                    key={u.id}
                    title={u.displayName}
                    meta={`${u.email} · ${timeAgo(u.createdAt)}${u.verified ? "" : t("mobile.admin.home.unverifiedSuffix", " · unverified")}`}
                    onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: u.id } })}
                  />
                ))}
              </Card>
            ) : null}
            {d.recent.posts.length && can("posts") ? (
              <Card style={{ flexGrow: 1, flexBasis: 280 }}>
                <AppText variant="cardTitle">{t("mobile.admin.home.recentPosts", "New posts")}</AppText>
                {d.recent.posts.map((p) => (
                  <RecentRow
                    key={p.id}
                    title={p.snippet || t("mobile.admin.home.mediaPost", "(photo or video)")}
                    meta={`${p.isAnonymous ? t("mobile.admin.home.anonymousAuthor", "{name} (anonymous)", { name: p.author ?? "?" }) : (p.author ?? t("mobile.admin.home.deletedAuthor", "Deleted account"))} · ${timeAgo(p.createdAt)}`}
                    onPress={() => router.push({ pathname: "/admin/posts/[id]", params: { id: p.id } })}
                  />
                ))}
              </Card>
            ) : null}
            {d.recent.reports.length && can("posts") ? (
              <Card style={{ flexGrow: 1, flexBasis: 280 }} color={statusColors.danger}>
                <AppText variant="cardTitle">{t("mobile.admin.home.recentReports", "Open reports")}</AppText>
                {d.recent.reports.map((r) => (
                  <RecentRow
                    key={r.id}
                    title={r.snippet}
                    meta={`${humanize(r.reason)} · ${r.reporter ?? t("mobile.admin.home.aMember", "a member")} · ${timeAgo(r.createdAt)}`}
                    onPress={() => router.push({ pathname: "/admin/posts/[id]", params: { id: r.postId } })}
                  />
                ))}
              </Card>
            ) : null}
          </View>
        </View>
      ) : null}

      {groups.map((g) => (
        <View key={g.label.key} style={{ gap: spacing.md }}>
          <GroupHeading label={t.msg(g.label)} count={g.tiles.length} color={a.text} />
          {/* Percentage columns + a flex gap overflow 100%, so each tile carries half the gap as padding. */}
          <View style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -spacing.sm / 2, rowGap: spacing.sm }}>
            {g.tiles.map((tile) => {
              const area = areas[tile.area];
              const title = t.msg(tile.title);
              const hint = t.msg(tile.hint);
              return (
                <View key={tile.title.key} style={{ width: `${100 / cols}%`, paddingHorizontal: spacing.sm / 2 }}>
                  <Card onPress={() => router.push(tile.href)} accessibilityLabel={t("mobile.admin.home.tileA11y", "{title}. {hint}", { title, hint })} color={area.color} style={{ minHeight: 112 }}>
                    <View style={{ width: 40, height: 40, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: alpha(area.color, "22") }}>
                      <Emoji size="md">{tile.emoji}</Emoji>
                    </View>
                    <AppText variant="cardTitle">
                      {title}
                    </AppText>
                    <AppText variant="caption" tone="muted">
                      {hint}
                    </AppText>
                  </Card>
                </View>
              );
            })}
          </View>
        </View>
      ))}

      {admin && !admin.isSuperAdmin ? (
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.admin.home.rolesNote", "You see the parts of the console your roles cover. Ask a Super Admin if you need more.")}
        </AppText>
      ) : null}
    </Page>
  );
}
