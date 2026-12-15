/**
 * The "Me" tab: a hub. Your avatar and name (→ your public profile), then
 * everything that's yours: progress, journal, saved, money, the things you
 * started, settings and help.
 */
import { Fragment, type ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMyEvents } from "@/features/content";
import { GlyphTile, useMe, type GlyphShape } from "@/features/profile";
import { submissionKeys, submissionsApi } from "@/features/submissions";
import { msg, useT, type Msg } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Avatar, Card, GroupHeading, ListRow, PullRefresh, StatusPill, useBottomSpace, usePageGutter } from "@/ui";

interface HubRow {
  key: string;
  title: Msg;
  icon: GlyphShape;
  href: Href;
}

const MINE: readonly HubRow[] = [
  { key: "progress", title: msg("mobile.profile.progress", "Progress"), icon: "fire", href: "/progress" },
  { key: "journal", title: msg("mobile.profile.journal", "Journal"), icon: "notebook", href: "/journal" },
  { key: "saved", title: msg("mobile.profile.savedLink", "Saved"), icon: "bookmark-simple", href: "/saved" },
  { key: "money", title: msg("mobile.profile.moneyRow", "Money"), icon: "wallet", href: "/money" },
  { key: "learning", title: msg("mobile.profile.myLearning", "My learning"), icon: "book-open", href: "/education/learning" },
];

const STARTED: readonly HubRow[] = [
  { key: "submissions", title: msg("mobile.profile.submissions", "My submissions"), icon: "plus:bold", href: "/submissions" },
  { key: "streams", title: msg("mobile.profile.myStreams", "My streams"), icon: "video-camera", href: "/live/mine" },
  { key: "events", title: msg("mobile.profile.myEvents", "My events"), icon: "calendar-blank", href: "/events/mine" },
  { key: "petitions", title: msg("mobile.profile.myPetitions", "My petitions"), icon: "scroll", href: "/petitions/mine" },
  { key: "campaigns", title: msg("mobile.profile.myCampaigns", "My campaigns"), icon: "megaphone", href: "/campaigns/mine" },
];

const MORE: readonly HubRow[] = [
  { key: "members", title: msg("mobile.profile.findPeople", "Find people"), icon: "users", href: "/members" },
  { key: "settings", title: msg("mobile.profile.settings", "Settings"), icon: "gear-six", href: "/settings" },
  { key: "support", title: msg("mobile.support.menuTitle", "Help & support"), icon: "headset", href: "/support" },
  { key: "help", title: msg("mobile.profile.getHelpNow", "Get help now"), icon: "phone", href: "/help" as Href },
];

/** Keeps a status pill vertically centred in its row. */
const Pill = ({ children }: { children: ReactNode }) => <View style={{ justifyContent: "center", flexShrink: 1, maxWidth: "45%" }}>{children}</View>;

function RowCard({ rows, trailing }: { rows: readonly HubRow[]; trailing?: Partial<Record<string, ReactNode>> }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <Card padding={0} style={{ paddingHorizontal: spacing.md + 2, paddingVertical: spacing.xs, gap: 0 }}>
      {rows.map((r, i) => (
        <Fragment key={r.key}>
          <ListRow title={t.msg(r.title)} leading={<GlyphTile shape={r.icon} />} divider={i < rows.length - 1} trailing={trailing?.[r.key] ?? undefined} onPress={() => router.push(r.href)} />
        </Fragment>
      ))}
    </Card>
  );
}

export default function MeScreen() {
  const { spacing, gold } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const bottom = useBottomSpace();
  const me = useMe();
  const submissions = useQuery({ queryKey: submissionKeys.list, queryFn: submissionsApi.list });
  const events = useMyEvents();

  if (!me) return null;

  const waiting = submissions.data?.submissions.filter((s) => s.state === "review").length ?? 0;
  const now = Date.now();
  const upcoming = new Set<string>();
  for (const e of events.data?.hosted ?? []) if (e.status === "APPROVED" && Date.parse(e.endsAt ?? e.startsAt) >= now) upcoming.add(e.id);
  for (const e of events.data?.going ?? []) if (Date.parse(e.endsAt ?? e.startsAt) >= now) upcoming.add(e.id);

  const trailing = {
    submissions: waiting ? <Pill><StatusPill label={t.plural("mobile.profile.waitingPill", waiting, { one: "{count} waiting", other: "{count} waiting" })} color={statusColors.warning} /></Pill> : undefined,
    events: upcoming.size ? <Pill><StatusPill label={t.plural("mobile.profile.comingUpPill", upcoming.size, { one: "{count} coming up", other: "{count} coming up" })} color={statusColors.success} /></Pill> : undefined,
  };

  const refreshing = submissions.isRefetching || events.isRefetching;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "transparent" }}
      contentContainerStyle={{ paddingTop: insets.top + spacing.lg, paddingBottom: bottom + spacing.xl, paddingHorizontal: gutter, gap: spacing.lg }}
      refreshControl={
        <PullRefresh
          refreshing={refreshing}
          onRefresh={() => {
            void submissions.refetch();
            void events.refetch();
          }}
        />
      }
    >
      <Pressable
        onPress={() => router.push({ pathname: "/u/[id]", params: { id: me.id } })}
        accessibilityRole="link"
        accessibilityLabel={t("mobile.profile.viewYourProfileA11y", "{name}. View your profile", { name: me.displayName })}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md + 2, opacity: pressed ? 0.8 : 1 })}
      >
        <Avatar uri={me.avatarUrl} name={me.displayName} size={56} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="page" style={{ fontSize: 25, lineHeight: 31 }} accessibilityRole="header">
            {me.displayName}
          </AppText>
          <AppText style={{ color: gold, fontSize: 14, lineHeight: 19 }}>{t("mobile.profile.viewYourProfile", "View your profile")}</AppText>
        </View>
      </Pressable>

      <RowCard rows={MINE} />

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.profile.thingsYouStarted", "Things you started")} />
        <RowCard rows={STARTED} trailing={trailing} />
      </View>

      <RowCard rows={MORE} />
    </ScrollView>
  );
}
