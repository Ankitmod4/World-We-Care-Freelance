/**
 * The whole app on one screen: who you are, your progress, every place you can
 * go (a 3-column grid), your account, and theme / sign out at the bottom.
 * `from` is the path it was opened on, to mark "you are here".
 */
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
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
import { alpha, gradients, useStatusColors, useTheme, useThemeStore, type AppearanceMode } from "@/theme";
import { AppText, Avatar, Emoji, GroupHeading, Icon, IconButton, ListRow, LogoMark, toast, useBottomSpace, useCardLook, usePageGutter, type IconName } from "@/ui";

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

/** Shortcuts at the top of the grid (the reference's Inbox / Cart / Alerts row). */
const SHORTCUTS: readonly Destination[] = [
  { href: "/messages", title: msg("mobile.menu.messages", "Messages"), hint: msg("mobile.menu.messagesHint", "Private chats"), icon: "chat-bubble-outline", emoji: "✉️", tint: "" },
  { href: "/search", title: msg("mobile.menu.search", "Search"), hint: msg("mobile.menu.searchHint", "People, posts, places"), icon: "search", emoji: "🔎", tint: "" },
  { href: "/notifications", title: msg("mobile.menu.alerts", "Alerts"), hint: msg("mobile.menu.alertsHint", "What's new for you"), icon: "notifications-none", emoji: "🔔", tint: "" },
];

/** Square tile: icon over a centred label; filled Aurora when it's where you are. */
function GridTile({ destination: d, active, badge, onPress }: { destination: Destination; active: boolean; badge?: number; onPress: () => void }) {
  const { colors, gold, motion, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const title = t.msg(d.title);
  const ink = active ? "#FFFFFF" : colors.text;
  const label = badge ? t("mobile.menu.tileBadgeA11y", "{title}, {count} new", { title, count: badge }) : title;
  return (
    <View style={{ width: "33.333%", padding: 5 }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityHint={t.msg(d.hint)}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => ({
          ...card,
          minHeight: 92,
          borderRadius: 20,
          overflow: "hidden",
          alignItems: "center",
          justifyContent: "center",
          gap: 8,
          paddingHorizontal: 6,
          paddingVertical: 14,
          ...(active ? { borderColor: "transparent" } : null),
          transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
        })}
      >
        {active ? <LinearGradient colors={gradients[scheme].aurora} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} /> : null}
        {d.glyph ? (
          <Emoji size={24} color={active ? "#FFFFFF" : gold}>
            {d.glyph}
          </Emoji>
        ) : (
          <Icon name={d.icon} size={26} color={active ? "#FFFFFF" : gold} />
        )}
        <AppText numberOfLines={2} style={{ textAlign: "center", fontSize: 15, lineHeight: 19, fontWeight: "600", color: ink }}>
          {title}
        </AppText>
        {badge ? <CountBadge count={badge} /> : null}
      </Pressable>
    </View>
  );
}

function CountBadge({ count }: { count: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ position: "absolute", top: 8, right: 8, minWidth: 24, height: 24, paddingHorizontal: 6, borderRadius: 12, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" }}>
      <AppText style={{ color: colors.onDanger, fontSize: 13, lineHeight: 16, fontWeight: "700" }}>{count > 99 ? "99+" : count}</AppText>
    </View>
  );
}

function Pill({ children, color }: { children: ReactNode; color: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: 999, backgroundColor: alpha(color, "24") }}>
      {children}
    </View>
  );
}

/** Profile card: avatar with a ring, name, email, badge / streak pills; tinted, with a soft circle. */
function ProfileHero() {
  const { colors, spacing, gold, motion } = useTheme();
  const status = useStatusColors();
  const t = useT();
  const user = useSession((s) => s.user);
  const email = useSettings().data?.settings.email;
  const progress = useProgress().data;
  const earned = progress?.badges.filter((b) => b.earnedAt).length ?? 0;
  const top = progress?.streaks.reduce((best, s) => (s.days > best ? s.days : best), 0) ?? 0;
  return (
    <Pressable
      onPress={() => goFromMenu("/profile")}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.menu.profileA11y", "{name}. Open your profile", { name: user?.displayName ?? "" })}
      style={({ pressed }) => ({
        borderRadius: 24,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: alpha(colors.brand, "40"),
        backgroundColor: alpha(colors.brand, "14"),
        padding: spacing.lg,
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <View pointerEvents="none" style={{ position: "absolute", right: -60, top: -80, width: 220, height: 220, borderRadius: 110, backgroundColor: alpha(colors.brand, "1A") }} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md + 2 }}>
        <View style={{ borderRadius: 50, borderWidth: 3, borderColor: colors.brand, padding: 3, backgroundColor: colors.surface }}>
          <Avatar uri={user?.avatarUrl} name={user?.displayName} size={68} />
        </View>
        <View style={{ flex: 1, gap: 5 }}>
          <AppText numberOfLines={1} style={{ fontSize: 22, lineHeight: 28, fontWeight: "700" }}>
            {user?.displayName}
          </AppText>
          {email ? (
            <AppText numberOfLines={1} tone="muted" style={{ fontSize: 15, lineHeight: 20 }}>
              {email}
            </AppText>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            <Pill color={status.fill.success}>
              <Icon name="favorite-border" size={14} color={status.text.success} />
              <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: status.text.success }}>{t("mobile.menu.memberPill", "Member")}</AppText>
            </Pill>
            {top > 0 ? (
              <Pill color={gold}>
                <Emoji size={13}>🔥</Emoji>
                <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: gold }}>
                  {t.plural("mobile.menu.streakPill", top, { one: "{count}-day streak", other: "{count}-day streak" })}
                </AppText>
              </Pill>
            ) : earned > 0 ? (
              <Pill color={gold}>
                <Icon name="emoji-events" size={14} color={gold} />
                <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: gold }}>
                  {t.plural("mobile.menu.badgesPill", earned, { one: "{count} badge", other: "{count} badges" })}
                </AppText>
              </Pill>
            ) : null}
          </View>
        </View>
        <Icon name="chevron-right" size={20} color={colors.textMuted} />
      </View>
    </Pressable>
  );
}

/** Badge progress: earned / total, the next one to aim for, and a bar. */
function ProgressCard() {
  const { colors, spacing, gold, scheme, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const progress = useProgress();
  const badges = progress.data?.badges ?? [];
  const earned = badges.filter((b) => b.earnedAt).length;
  const total = badges.length;
  const pct = total ? Math.round((earned / total) * 100) : 0;
  const next = badges.find((b) => !b.earnedAt);
  return (
    <Pressable
      onPress={() => goFromMenu("/progress")}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.menu.progressA11y", "Badge progress: {earned} of {total}. Open progress", { earned, total })}
      style={({ pressed }) => ({ ...card, borderRadius: 22, padding: spacing.lg, flexDirection: "row", alignItems: "center", gap: spacing.md, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <View style={{ width: 54, height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: alpha(gold, "1F"), borderWidth: 1, borderColor: alpha(gold, "4D") }}>
        <Icon name="emoji-events" size={26} color={gold} />
      </View>
      <View style={{ flex: 1, gap: 6 }}>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", gap: spacing.sm }}>
          <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700" }}>{t("mobile.menu.badgeProgress", "Badge progress")}</AppText>
          {next ? (
            <AppText numberOfLines={1} tone="muted" style={{ flexShrink: 1, fontSize: 14, lineHeight: 18 }}>
              {t("mobile.menu.nextBadge", "Next: {name}", { name: badgeText(next, t).name })}
            </AppText>
          ) : null}
        </View>
        <View style={{ flexDirection: "row", alignItems: "baseline", justifyContent: "space-between" }}>
          <AppText tone="muted" style={{ fontSize: 16, lineHeight: 21 }}>
            {total ? t("mobile.menu.badgesOf", "{earned} / {total} badges", { earned, total }) : "–"}
          </AppText>
          <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700", color: gold }}>{t("mobile.menu.percent", "{pct}%", { pct })}</AppText>
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: alpha(colors.text, "1A"), overflow: "hidden" }}>
          <LinearGradient colors={gradients[scheme].aurora} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ width: `${Math.max(pct, 2)}%`, height: "100%", borderRadius: 3 }} />
        </View>
      </View>
      <Icon name="chevron-right" size={20} color={colors.textMuted} />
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
  const options: readonly { value: AppearanceMode; label: string }[] = [
    { value: "light", label: t("mobile.menu.themeLight", "Light") },
    { value: "dark", label: t("mobile.menu.themeDark", "Dark") },
    { value: "system", label: t("mobile.menu.themeAuto", "Auto") },
  ];
  return (
    <View style={{ ...card, borderRadius: 20, flexDirection: "row", alignItems: "center", padding: 6, gap: 4 }} accessibilityRole="radiogroup" accessibilityLabel={t("mobile.settings.appearanceModeA11y", "Appearance mode")}>
      <AppText tone="muted" style={{ paddingHorizontal: spacing.md, fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
        {t("mobile.menu.theme", "Theme")}
      </AppText>
      {options.map((o) => {
        const on = mode === o.value;
        return (
          <Pressable
            key={o.value}
            onPress={() => choose(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={o.label}
            style={{ flex: 1, minHeight: 46, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: on ? colors.brand : "transparent" }}
          >
            <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700", color: on ? "#FFFFFF" : colors.textMuted }}>{o.label}</AppText>
          </Pressable>
        );
      })}
    </View>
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
      contentContainerStyle={{ paddingTop: insets.top + spacing.sm, paddingBottom: bottom + spacing.xl, paddingHorizontal: gutter, gap: spacing.lg }}
      keyboardShouldPersistTaps="handled"
    >
      {/* Brand + close, like the reference's header row. */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, minHeight: 52 }}>
        <LogoMark size={34} />
        <AppText accessibilityRole="header" style={{ flex: 1, fontSize: 22, lineHeight: 28, fontWeight: "700" }}>
          {t("mobile.menu.brand", "World We Care")}
        </AppText>
        <IconButton icon="close" label={t("mobile.menu.close", "Close menu")} onPress={close} />
      </View>

      <ProfileHero />
      <ProgressCard />

      <View accessibilityRole="list" style={{ flexDirection: "row", flexWrap: "wrap", marginHorizontal: -5 }}>
        {[...SHORTCUTS, ...DESTINATIONS].map((d) => (
          <GridTile key={d.href} destination={d} active={isActive(d.href)} badge={badgeFor(d.href) || undefined} onPress={() => go(d.href)} />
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
              style={({ pressed }) => ({ ...card, flex: 1, borderRadius: 22, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.lg, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
            >
              <View style={{ width: 52, height: 52, borderRadius: 16, alignItems: "center", justifyContent: "center", backgroundColor: alpha(gold, "1F") }}>
                <Icon name="public" size={26} color={gold} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText style={{ fontSize: 18, lineHeight: 23, fontWeight: "700" }}>{t("mobile.menu.countries", "Countries")}</AppText>
                <AppText tone="muted" style={{ fontSize: 15, lineHeight: 20 }}>
                  {t("mobile.menu.showingPlace", "Showing {place}", { place })}
                </AppText>
              </View>
              <Icon name="chevron-right" size={20} color={colors.textMuted} />
            </Pressable>
          );
        }}
      />

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.menu.yourAccount", "Your account")} />
        <View style={{ ...card, borderRadius: 22, overflow: "hidden", paddingHorizontal: spacing.lg, paddingVertical: spacing.xs }}>
          {account.map((r, i) => (
            <ListRow key={r.key} title={r.title} icon={r.icon} divider={i < account.length - 1} onPress={() => go(r.href)} />
          ))}
        </View>
      </View>

      <View style={{ ...card, borderRadius: 22, paddingHorizontal: spacing.lg, paddingVertical: spacing.xs }}>
        <ListRow title={t("mobile.menu.settings", "Settings")} icon="settings" onPress={() => go("/settings")} />
      </View>

      <ThemeRow />

      <Pressable
        onPress={() => void confirmSignOut()}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.settings.signOut", "Sign out")}
        style={({ pressed }) => ({
          minHeight: 58,
          borderRadius: 20,
          borderWidth: 1.5,
          borderColor: alpha(colors.danger, "66"),
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: spacing.sm,
          backgroundColor: pressed ? alpha(colors.danger, "14") : "transparent",
        })}
      >
        <Icon name="logout" size={22} color={colors.danger} />
        <AppText style={{ fontSize: 18, lineHeight: 23, fontWeight: "700", color: colors.danger }}>{t("mobile.settings.signOut", "Sign out")}</AppText>
      </Pressable>
    </ScrollView>
  );
}
