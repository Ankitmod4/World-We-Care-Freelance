/**
 * The whole app on one screen: who you are, your progress, every place you can
 * go (a 3-column grid), your account, and theme / sign out at the bottom.
 * `from` is the path it was opened on, to mark "you are here".
 */
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
import { compact } from "@/features/content";
import { useJourneyStats } from "@/features/profile";
import { CountryFilter } from "@/features/feed/components/CountryFilter";
import { DESTINATIONS, goFromMenu, type Destination } from "@/features/menu";
import { useDmUnread } from "@/features/messages";
import { useUnreadCount } from "@/features/notifications";
import { badgeText, useProgress } from "@/features/progress";
import { useSaveAppearance, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useCountryFilter } from "@/lib/country-filter";
import { msg, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, gradients, useTheme, useThemeStore, type AppearanceMode } from "@/theme";
import { AppText, Avatar, Emoji, GroupHeading, Icon, IconButton, LogoMark, toast, useBottomSpace, useCardLook, usePageGutter, type IconName } from "@/ui";

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

/** Shortcuts at the top of the grid (the reference's Inbox / Cart / Alerts row). */
const SHORTCUTS: readonly Destination[] = [
  { href: "/messages", title: msg("mobile.menu.messages", "Messages"), hint: msg("mobile.menu.messagesHint", "Private chats"), icon: "chat-bubble-outline", emoji: "✉️", tint: "" },
  { href: "/search", title: msg("mobile.menu.search", "Search"), hint: msg("mobile.menu.searchHint", "People, posts, places"), icon: "search", emoji: "🔎", tint: "" },
  { href: "/notifications", title: msg("mobile.menu.alerts", "Alerts"), hint: msg("mobile.menu.alertsHint", "What's new for you"), icon: "notifications-none", emoji: "🔔", tint: "" },
];

/**
 * One page in the menu grid: a gold line icon with the name under it, no box.
 * Hairlines between the cells (inner lines only) keep the three columns tidy.
 * Where you are: gold name with a short Aurora bar under it.
 */
function GridTile({ destination: d, active, badge, onPress, lineRight, lineBottom }: { destination: Destination; active: boolean; badge?: number; onPress: () => void; lineRight: boolean; lineBottom: boolean }) {
  const { colors, gold, scheme } = useTheme();
  const t = useT();
  const title = t.msg(d.title);
  const label = badge ? t("mobile.menu.tileBadgeA11y", "{title}, {count} new", { title, count: badge }) : title;
  const line = alpha(colors.text, scheme === "dark" ? "14" : "12");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={t.msg(d.hint)}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        width: "33.333%",
        alignItems: "center",
        justifyContent: "center",
        gap: 8,
        paddingTop: 16,
        paddingBottom: 12,
        paddingHorizontal: 4,
        borderRightWidth: lineRight ? StyleSheet.hairlineWidth : 0,
        borderBottomWidth: lineBottom ? StyleSheet.hairlineWidth : 0,
        borderColor: line,
        backgroundColor: pressed ? alpha(gold, "12") : "transparent",
      })}
    >
      <View>
        {d.glyph ? (
          <Emoji size={22} color={gold}>
            {d.glyph}
          </Emoji>
        ) : (
          <Icon name={d.icon} size={24} color={gold} />
        )}
        {badge ? <CountBadge count={badge} /> : null}
      </View>
      {/* One line; shrinks a little rather than wrapping or breaking a word. */}
      <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ alignSelf: "stretch", textAlign: "center", fontSize: 12.5, lineHeight: 16, fontWeight: active ? "700" : "500", color: active ? gold : colors.text }}>
        {title}
      </AppText>
      <View style={{ width: 18, height: 3, borderRadius: 2, overflow: "hidden", opacity: active ? 1 : 0 }}>
        <LinearGradient colors={gradients[scheme].aurora} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ flex: 1 }} />
      </View>
    </Pressable>
  );
}

function CountBadge({ count }: { count: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ position: "absolute", top: -7, right: -12, minWidth: 18, height: 18, paddingHorizontal: 5, borderRadius: 9, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" }}>
      <AppText style={{ color: colors.onDanger, fontSize: 11, lineHeight: 14, fontWeight: "700" }}>{count > 99 ? "99+" : count}</AppText>
    </View>
  );
}

/** One number in the profile card's stat line ("12" over "Posts"). */
function Stat({ value, label, line }: { value: string; label: string; line: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: "center", gap: 1, borderLeftWidth: line ? StyleSheet.hairlineWidth : 0, borderLeftColor: alpha(colors.text, "1A") }}>
      <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{value}</AppText>
      <AppText numberOfLines={1} tone="muted" style={{ fontSize: 12, lineHeight: 16 }}>
        {label}
      </AppText>
    </View>
  );
}

/**
 * You: picture, name and email; your best streak and when you joined; then
 * posts, followers and following. Opens your profile.
 */
function ProfileCard() {
  const { colors, spacing, gold, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const user = useSession((s) => s.user);
  const email = useSettings().data?.settings.email;
  const progress = useProgress().data;
  const stats = useJourneyStats().data;
  const best = progress?.streaks.filter((s) => !s.archived).reduce<{ days: number; name: string } | null>((top, s) => (s.days > (top?.days ?? 0) ? s : top), null);
  const since = stats?.memberSince ? t("mobile.menu.memberSince", "Member since {date}", { date: t.date(stats.memberSince, { month: "short", year: "numeric" }) }) : null;
  return (
    <Pressable
      onPress={() => goFromMenu("/profile")}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.menu.profileA11y", "{name}. Open your profile", { name: user?.displayName ?? "" })}
      style={({ pressed }) => ({ ...card, borderRadius: 18, padding: spacing.md, gap: spacing.sm + 2, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar uri={user?.avatarUrl} name={user?.displayName} size={48} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText numberOfLines={1} style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
            {user?.displayName}
          </AppText>
          {email ? (
            <AppText numberOfLines={1} tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
              {email}
            </AppText>
          ) : null}
        </View>
        <Icon name="chevron-right" size={18} color={colors.textMuted} />
      </View>

      {best || since ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          {best ? (
            <>
              <Emoji size={13} color={gold}>
                🔥
              </Emoji>
              <AppText numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, lineHeight: 17, fontWeight: "600", color: gold }}>
                {t.plural("mobile.menu.streakPill", best.days, { one: "{count}-day streak", other: "{count}-day streak" })}
              </AppText>
            </>
          ) : null}
          {best && since ? <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>·</AppText> : null}
          {since ? (
            <AppText numberOfLines={1} tone="muted" style={{ flexShrink: 1, fontSize: 13, lineHeight: 17 }}>
              {since}
            </AppText>
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: "row", paddingTop: spacing.sm + 2, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: alpha(colors.text, "1A") }}>
        <Stat value={stats ? compact(stats.posts) : "–"} label={t("mobile.menu.statPosts", "Posts")} line={false} />
        <Stat value={stats ? compact(stats.followers) : "–"} label={t("mobile.menu.statFollowers", "Inspired")} line />
        <Stat value={stats ? compact(stats.following) : "–"} label={t("mobile.menu.statFollowing", "Inspirers")} line />
      </View>
    </Pressable>
  );
}

/**
 * Badges: percentage and bar, your latest badges with "4 of 15 earned", and the
 * next one to aim for with what earns it.
 */
function ProgressCard() {
  const { colors, spacing, gold, scheme, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const progress = useProgress();
  const badges = progress.data?.badges ?? [];
  const earnedList = badges.filter((b) => b.earnedAt).sort((x, y) => Date.parse(y.earnedAt ?? "") - Date.parse(x.earnedAt ?? ""));
  const earned = earnedList.length;
  const total = badges.length;
  const pct = total ? Math.round((earned / total) * 100) : 0;
  const next = badges.find((b) => !b.earnedAt);
  const nextText = next ? badgeText(next, t) : null;
  return (
    <Pressable
      onPress={() => goFromMenu("/progress")}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.menu.progressA11y", "Badge progress: {earned} of {total}. Open progress", { earned, total })}
      style={({ pressed }) => ({ ...card, borderRadius: 18, padding: spacing.md, gap: spacing.sm + 2, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2 }}>
        <Icon name="emoji-events" size={20} color={gold} />
        <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{t("mobile.menu.badgeProgress", "Badge progress")}</AppText>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700", color: gold }}>{t("mobile.menu.percent", "{pct}%", { pct })}</AppText>
        <Icon name="chevron-right" size={18} color={colors.textMuted} />
      </View>

      <View style={{ height: 6, borderRadius: 3, backgroundColor: alpha(colors.text, "1A"), overflow: "hidden" }}>
        <LinearGradient colors={gradients[scheme].aurora} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${Math.max(pct, 2)}%`, height: "100%", borderRadius: 3 }} />
      </View>

      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        {earnedList.slice(0, 5).map((b) => (
          <View key={b.slug} style={{ width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: alpha(gold, "1C") }}>
            <Emoji size={14} color={gold}>
              {b.emoji}
            </Emoji>
          </View>
        ))}
        <AppText numberOfLines={1} tone="muted" style={{ flex: 1, fontSize: 13, lineHeight: 17, marginLeft: earned ? 2 : 0 }}>
          {total ? t("mobile.menu.badgesEarned", "{earned} of {total} earned", { earned, total }) : t("mobile.menu.badgesLoading", "Loading your badges…")}
        </AppText>
      </View>

      {nextText ? (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: alpha(colors.text, "1A") }}>
          <View style={{ paddingTop: 1 }}>
            <Emoji size={15} color={gold}>
              {next?.emoji ?? "🏅"}
            </Emoji>
          </View>
          <AppText numberOfLines={2} style={{ flex: 1, fontSize: 13, lineHeight: 18, color: colors.textMuted }}>
            <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: "700", color: colors.text }}>{t("mobile.menu.nextBadgeName", "Next: {name}", { name: nextText.name })}</AppText>
            {nextText.description ? ` · ${nextText.description}` : ""}
          </AppText>
        </View>
      ) : total ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: "600", color: gold }}>{t("mobile.menu.allBadges", "You've earned every badge.")}</AppText>
      ) : null}
    </Pressable>
  );
}

/** Theme row: "Theme" label + Light / Dark / Auto; the chosen one filled. */
function ThemeRow() {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const saveAppearance = useSaveAppearance();
  const choose = (m: AppearanceMode) => {
    setMode(m);
    saveAppearance.mutate(
      { appearanceMode: m },
      { onError: (e) => toast(t("mobile.settings.savedDeviceOnly", "Saved on this device only. {error}", { error: errorMessage(e) }), "error") },
    );
  };
  // Custom opens Appearance (match phone, website colours, profile
  // background); it shows as chosen while the mode is "match phone".
  const options: readonly { value: AppearanceMode | "custom"; label: string }[] = [
    { value: "light", label: t("mobile.menu.themeLight", "Light") },
    { value: "dark", label: t("mobile.menu.themeDark", "Dark") },
    { value: "custom", label: t("mobile.settings.modeCustomOption", "Custom") },
  ];
  return (
    <View style={{ ...card, borderRadius: 16, flexDirection: "row", alignItems: "center", padding: 4, gap: 4 }} accessibilityLabel={t("mobile.settings.appearanceModeA11y", "Appearance mode")}>
      <AppText tone="muted" style={{ paddingHorizontal: spacing.md, fontSize: 14, lineHeight: 19, fontWeight: "600" }}>
        {t("mobile.menu.theme", "Theme")}
      </AppText>
      {options.map((o) => {
        const custom = o.value === "custom";
        const on = custom ? mode === "system" : mode === o.value;
        return (
          <Pressable
            key={o.value}
            onPress={() => (o.value === "custom" ? router.push("/settings/appearance") : choose(o.value))}
            accessibilityRole={custom ? "button" : "radio"}
            accessibilityState={custom ? { selected: on } : { checked: on }}
            accessibilityLabel={o.label}
            accessibilityHint={custom ? t("mobile.settings.modeCustomHint", "Opens Appearance: match phone, website colours and profile background") : undefined}
            style={{ flex: 1, minHeight: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.brand : "transparent" }}
          >
            <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600", color: on ? "#FFFFFF" : colors.textMuted }}>{o.label}</AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A slim list row: small gold line icon, label, chevron. */
function MenuRow({ title, icon, onPress, divider = false }: { title: string; icon: IconName; onPress: () => void; divider?: boolean }) {
  const { colors, spacing, gold } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={({ pressed }) => ({
        minHeight: 46,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        opacity: pressed ? 0.7 : 1,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: alpha(colors.text, "12"),
      })}
    >
      <Icon name={icon} size={19} color={gold} />
      <AppText numberOfLines={1} style={{ flex: 1, fontSize: 14.5, lineHeight: 19, fontWeight: "600" }}>
        {title}
      </AppText>
      <Icon name="chevron-right" size={16} color={colors.textMuted} />
    </Pressable>
  );
}

/** One row of "Your account". */
interface AccountRow {
  key: string;
  title: string;
  icon: IconName;
  href: Href & string;
}

export default function MenuScreen() {
  const { colors, spacing, gold, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const bottom = useBottomSpace();
  const { from = "" } = useLocalSearchParams<{ from?: string }>();
  const signOut = useSession((s) => s.signOut);
  const dmUnread = useDmUnread();
  const alerts = useUnreadCount();
  const [countryId, setCountryId] = useCountryFilter();

  const isActive = (href: string) => (href === "/" ? from === "/" : from === href || from.startsWith(`${href}/`));
  const go = (href: Href & string) => (from === href ? close() : goFromMenu(href));
  const tiles = [...SHORTCUTS, ...DESTINATIONS];
  const badgeFor = (href: string) => (href === "/messages" ? dmUnread : href === "/notifications" ? alerts : 0);

  const account: readonly AccountRow[] = [
    { key: "profile", title: t("mobile.menu.yourProfile", "Your profile"), icon: "person-outline", href: "/profile" },
    { key: "submissions", title: t("mobile.menu.submissions", "My submissions"), icon: "description", href: "/submissions" },
    { key: "donations", title: t("mobile.menu.donations", "Donations"), icon: "favorite-border", href: "/money" },
    { key: "paid", title: t("mobile.menu.gettingPaid", "Getting paid"), icon: "credit-card", href: "/money/withdraw" },
    { key: "appearance", title: t("mobile.menu.appearance", "Appearance"), icon: "palette", href: "/settings/appearance" },
    { key: "help", title: t("mobile.menu.help", "Help & feedback"), icon: "support-agent", href: "/help" },
  ];

  const confirmSignOut = async () => {
    const ok = await confirmAction({
      title: t("mobile.settings.signOutConfirmTitle", "Sign out?"),
      message: t("mobile.settings.signOutConfirmMessage", "You can sign back in any time."),
      confirmText: t("mobile.settings.signOut", "Sign out"),
      destructive: true,
    });
    if (ok) await signOut();
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: "transparent" }}
      contentContainerStyle={{ paddingTop: insets.top + spacing.sm, paddingBottom: bottom + spacing.xl, paddingHorizontal: gutter, gap: spacing.md }}
      keyboardShouldPersistTaps="handled"
    >
      {/* Brand + close, like the reference's header row. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, minHeight: 48 }}>
        <LogoMark size={28} />
        <AppText accessibilityRole="header" style={{ flex: 1, fontSize: 18, lineHeight: 24, fontWeight: "700" }}>
          {t("mobile.menu.brand", "World We Care")}
        </AppText>
        <IconButton icon="close" label={t("mobile.menu.close", "Close menu")} onPress={close} />
      </View>

      <ProfileCard />
      <ProgressCard />

      <View accessibilityRole="list" style={{ ...card, borderRadius: 22, overflow: "hidden", flexDirection: "row", flexWrap: "wrap" }}>
        {tiles.map((d, i) => (
          <GridTile
            key={d.href}
            destination={d}
            active={isActive(d.href)}
            badge={badgeFor(d.href) || undefined}
            onPress={() => go(d.href)}
            lineRight={i % 3 !== 2}
            lineBottom={i < tiles.length - (tiles.length % 3 || 3)}
          />
        ))}
      </View>

      {/* Feature card: where content comes from (the reference's "Countries" card). */}
      <CountryFilter
        value={countryId}
        onChange={setCountryId}
        title={t("mobile.menu.countryTitle", "Show things from…")}
        renderTrigger={(open, country) => {
          const place = country ? `${country.emojiFlag ?? ""} ${country.name}`.trim() : t("mobile.feed.everywhere", "Everywhere");
          return (
            <Pressable
              onPress={open}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.menu.showingA11y", "Showing things from {place}. Change", { place })}
              style={({ pressed }) => ({ ...card, flex: 1, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm + 4, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
            >
              <Icon name="public" size={20} color={gold} />
              <View style={{ flex: 1, gap: 1 }}>
                <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{t("mobile.menu.countries", "Countries")}</AppText>
                <AppText numberOfLines={1} tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
                  {t("mobile.menu.showingPlace", "Showing {place}", { place })}
                </AppText>
              </View>
              <Icon name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>
          );
        }}
      />

      <View style={{ gap: spacing.sm }}>
        <GroupHeading label={t("mobile.menu.yourAccount", "Your account")} />
        <View style={{ ...card, borderRadius: 18, overflow: "hidden", paddingHorizontal: spacing.md, paddingVertical: 2 }}>
          {account.map((r, i) => (
            <MenuRow key={r.key} title={r.title} icon={r.icon} divider={i < account.length - 1} onPress={() => go(r.href)} />
          ))}
        </View>
      </View>

      <View style={{ ...card, borderRadius: 18, paddingHorizontal: spacing.md, paddingVertical: 2 }}>
        <MenuRow title={t("mobile.menu.settings", "Settings")} icon="settings" onPress={() => go("/settings")} />
      </View>

      <ThemeRow />

      <Pressable
        onPress={() => void confirmSignOut()}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.settings.signOut", "Sign out")}
        style={({ pressed }) => ({
          minHeight: 46,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: alpha(colors.danger, "66"),
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.sm,
          backgroundColor: pressed ? alpha(colors.danger, "14") : "transparent",
        })}
      >
        <Icon name="logout" size={18} color={colors.danger} />
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: colors.danger }}>{t("mobile.settings.signOut", "Sign out")}</AppText>
      </Pressable>
    </ScrollView>
  );
}
