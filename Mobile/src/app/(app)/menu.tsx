/**
 * The whole app on one screen, like the website's phone menu
 * (worldwecare.com/src/components/site/mobile-menu.tsx), drawn like Discover:
 * glass tiles with gold line icons. `from` is the path it was opened on, to
 * mark "you are here".
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSession } from "@/features/auth";
import { CountryFilter } from "@/features/feed/components/CountryFilter";
import { DESTINATIONS, goFromMenu, type Destination } from "@/features/menu";
import { useSaveAppearance, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useTheme, useThemeStore, type AppearanceMode } from "@/theme";
import { AppText, Avatar, Card, Emoji, GroupHeading, Icon, ListRow, Page, SearchField, SegmentedControl, toast, useCardLook } from "@/ui";

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

/** Glass tile with a gold line icon (the Discover EXPLORE tile); gold outline for "you are here". */
function Tile({ destination: d, active, onPress }: { destination: Destination; active: boolean; onPress: () => void }) {
  const { colors, spacing, gold, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const title = t.msg(d.title);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={t.msg(d.hint)}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        ...card,
        flexGrow: 1,
        flexBasis: "40%",
        minWidth: 136,
        minHeight: 48,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm + 2,
        paddingHorizontal: spacing.md + 2,
        paddingVertical: spacing.md,
        borderRadius: 18,
        ...(active ? { borderColor: alpha(colors.accent, "99"), backgroundColor: alpha(colors.accent, "14") } : null),
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      {d.glyph ? (
        <Emoji size={20} color={gold}>
          {d.glyph}
        </Emoji>
      ) : (
        <Icon name={d.icon} size={22} color={gold} />
      )}
      <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "700", color: active ? gold : colors.text }}>{title}</AppText>
    </Pressable>
  );
}

export default function MenuScreen() {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const { from = "" } = useLocalSearchParams<{ from?: string }>();
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const email = useSettings().data?.settings.email;
  const [countryId, setCountryId] = useCountryFilter();
  const [term, setTerm] = useState("");
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const saveAppearance = useSaveAppearance();

  const isActive = (href: string) => (href === "/" ? from === "/" : from === href || from.startsWith(`${href}/`));

  const search = () => router.replace({ pathname: "/search", params: term.trim() ? { q: term.trim() } : {} });

  const chooseMode = (m: AppearanceMode) => {
    setMode(m);
    saveAppearance.mutate(
      { appearanceMode: m },
      { onError: (e) => toast(t("mobile.settings.savedDeviceOnly", "Saved on this device only. {error}", { error: errorMessage(e) }), "error") },
    );
  };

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
    <Page area="settings" title={t("mobile.menu.title", "Menu")} back close onBack={close}>
      <Card onPress={() => goFromMenu("/profile")} accessibilityLabel={t("mobile.menu.yourProfile", "Your profile")} padding={spacing.md + 2}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Avatar uri={user?.avatarUrl} name={user?.displayName} size={44} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{user?.displayName}</AppText>
            {email ? (
              <AppText variant="caption" tone="muted">
                {email}
              </AppText>
            ) : null}
          </View>
          <Icon name="chevron-right" size={18} color={colors.textMuted} />
        </View>
      </Card>

      <SearchField
        value={term}
        onChangeText={setTerm}
        onSubmitEditing={search}
        label={t("mobile.menu.search", "Search")}
        placeholder={t("mobile.menu.searchPlaceholderShort", "Search people, posts, places…")}
      />

      <CountryFilter
        value={countryId}
        onChange={setCountryId}
        title={t("mobile.menu.countryTitle", "Show things from…")}
        renderTrigger={(open, country) => {
          const place = country ? `${country.emojiFlag ?? ""} ${country.name}`.trim() : t("mobile.feed.everywhere", "Everywhere");
          const label = t("mobile.menu.showing", "Showing");
          return (
            <Pressable
              onPress={open}
              accessibilityRole="button"
              accessibilityLabel={`${label}: ${place}`}
              style={({ pressed }) => ({
                ...card,
                flexGrow: 1,
                borderRadius: 18,
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.sm + 2,
                minHeight: 50,
                paddingHorizontal: spacing.lg,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <Icon name="public" size={20} color={gold} />
              <AppText variant="label" tone="muted">
                {label}
              </AppText>
              <AppText variant="label" style={{ flex: 1 }}>
                {place}
              </AppText>
              <Icon name="expand-more" size={18} color={colors.textMuted} />
            </Pressable>
          );
        }}
      />

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.menu.everywhereYouCanGo", "Everywhere you can go")} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
          {DESTINATIONS.map((d) => (
            <Tile key={d.href} destination={d} active={isActive(d.href)} onPress={() => (from === d.href ? close() : goFromMenu(d.href))} />
          ))}
        </View>
      </View>

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.menu.account", "Account")} />
        <Card padding={spacing.lg} style={{ paddingVertical: spacing.xs, gap: 0 }}>
          <ListRow title={t("mobile.menu.yourProfile", "Your profile")} icon="person-outline" divider onPress={() => goFromMenu("/profile")} />
          <ListRow title={t("mobile.menu.donations", "Donations")} icon="favorite-border" divider onPress={() => goFromMenu("/money")} />
          <ListRow title={t("mobile.menu.gettingPaid", "Getting paid")} icon="credit-card" divider onPress={() => goFromMenu("/money/withdraw")} />
          <ListRow title={t("mobile.menu.settings", "Settings")} icon="settings" onPress={() => goFromMenu("/settings")} />
        </Card>
      </View>

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.settings.appearance", "Appearance")} />
        <SegmentedControl
          options={[
            { value: "dark", emoji: "🌙", label: t("mobile.settings.modeDarkOption", "Dark") },
            { value: "light", emoji: "☀️", label: t("mobile.settings.modeLightOption", "Light") },
            { value: "system", emoji: "📱", label: t("mobile.settings.modeDeviceOption", "Device") },
          ]}
          value={mode}
          onChange={chooseMode}
          color={colors.brand}
          accessibilityLabel={t("mobile.settings.appearanceModeA11y", "Appearance mode")}
        />
      </View>

      <Card padding={spacing.lg} style={{ paddingVertical: spacing.xs, gap: 0 }}>
        <ListRow title={t("mobile.settings.signOut", "Sign out")} icon="logout" destructive onPress={() => void confirmSignOut()} />
      </Card>
    </Page>
  );
}
