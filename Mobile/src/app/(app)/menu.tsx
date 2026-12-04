/**
 * The menu behind the top bar's three lines: the whole app on one screen, like
 * the website's phone menu (worldwecare.com/src/components/site/mobile-menu.tsx).
 * `from` is the path it was opened on, to mark "you are here".
 */
import { useState } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
import { CountryFilter } from "@/features/feed/components/CountryFilter";
import { DESTINATIONS, goFromMenu, type Destination } from "@/features/menu";
import { useSaveAppearance, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useCountryFilter } from "@/lib/country-filter";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, areas, useArea, useTheme, useThemeStore, type AppearanceMode } from "@/theme";
import { AppText, Avatar, Card, GroupHeading, Icon, IconButton, ListRow, NavIcon, SearchField, SegmentedControl, toast, usePageGutter } from "@/ui";

const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

function Tile({ destination: d, active, width, onPress }: { destination: Destination; active: boolean; width: number; onPress: () => void }) {
  const { colors, spacing, radius, motion } = useTheme();
  const t = useT();
  const title = t.msg(d.title);
  const hint = t.msg(d.hint);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${hint}`}
      accessibilityState={{ selected: active }}
      style={({ pressed }) => ({
        width,
        minHeight: 96,
        alignItems: "center",
        justifyContent: "center",
        gap: spacing.xs,
        paddingVertical: spacing.sm,
        paddingHorizontal: spacing.xs,
        borderRadius: radius.card,
        borderWidth: 1,
        borderColor: active ? colors.brand : colors.border,
        backgroundColor: active ? alpha(colors.brand, "1F") : colors.surface,
        transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
      })}
    >
      <NavIcon name={d.icon} size={24} color={d.tint} />
      <AppText variant="chip" align="center" style={{ color: active ? colors.brand : colors.text }}>
        {title}
      </AppText>
      <AppText align="center" tone="muted" style={{ fontSize: 11, lineHeight: 14 }}>
        {hint}
      </AppText>
    </Pressable>
  );
}

export default function MenuScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("settings");
  const insets = useSafeAreaInsets();
  const gutter = usePageGutter();
  const { width } = useWindowDimensions();
  const { from = "" } = useLocalSearchParams<{ from?: string }>();
  const user = useSession((s) => s.user);
  const signOut = useSession((s) => s.signOut);
  const email = useSettings().data?.settings.email;
  const [countryId, setCountryId] = useCountryFilter();
  const [term, setTerm] = useState("");
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const saveAppearance = useSaveAppearance();

  const gap = spacing.sm;
  const tileWidth = Math.floor((width - gutter * 2 - gap * 2) / 3);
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

  const divider = { borderTopWidth: 1, borderTopColor: colors.borderSoft } as const;

  return (
    <View style={{ flex: 1, backgroundColor: colors.surfaceMuted }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: spacing.md,
          paddingTop: insets.top + spacing.sm,
          paddingBottom: spacing.sm,
          paddingHorizontal: gutter,
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
        }}
      >
        <Pressable
          onPress={() => goFromMenu("/profile")}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.menu.yourProfile", "Your profile")}
          style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}
        >
          <Avatar uri={user?.avatarUrl} name={user?.displayName} size={40} />
          <View style={{ flex: 1 }}>
            <AppText variant="cardTitle" numberOfLines={1}>
              {user?.displayName}
            </AppText>
            {email ? (
              <AppText variant="caption" tone="muted" numberOfLines={1}>
                {email}
              </AppText>
            ) : null}
          </View>
        </Pressable>
        <IconButton icon="close" label={t("mobile.menu.close", "Close menu")} onPress={close} />
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: spacing.lg, paddingBottom: insets.bottom + spacing.xxl, gap: spacing.lg }}>
        <SearchField
          value={term}
          onChangeText={setTerm}
          onSubmitEditing={search}
          label={t("mobile.menu.search", "Search")}
          placeholder={t("mobile.menu.searchPlaceholder", "Search places, rooms, events…")}
        />

        <CountryFilter
          value={countryId}
          onChange={setCountryId}
          title={t("mobile.menu.countryTitle", "Show things from… 🌍")}
          renderTrigger={(open, country) => {
            const place = country ? `${country.emojiFlag ?? ""} ${country.name}`.trim() : t("mobile.feed.everywhere", "Everywhere");
            const label = t("mobile.menu.showing", "Showing");
            return (
              <Pressable
                onPress={open}
                accessibilityRole="button"
                accessibilityLabel={`${label}: ${place}`}
                style={({ pressed }) => ({
                  flex: 1,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: spacing.sm,
                  minHeight: 48,
                  paddingHorizontal: spacing.lg,
                  borderRadius: radius.card,
                  borderWidth: 1,
                  borderColor: colors.border,
                  backgroundColor: pressed ? colors.surfaceHover : colors.surface,
                })}
              >
                <AppText variant="label" tone="muted">
                  {label}
                </AppText>
                <AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>
                  {place}
                </AppText>
                <Icon name="expand-more" size={20} />
              </Pressable>
            );
          }}
        />

        <View style={{ gap: spacing.sm }}>
          <GroupHeading label={t("mobile.menu.everywhereYouCanGo", "Everywhere you can go")} color={colors.textMuted} />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap }}>
            {DESTINATIONS.map((d) => {
              const active = isActive(d.href);
              return <Tile key={d.href} destination={d} active={active} width={tileWidth} onPress={() => (from === d.href ? close() : goFromMenu(d.href))} />;
            })}
          </View>
        </View>

        <Card padding={spacing.sm}>
          <ListRow title={t("mobile.menu.yourProfile", "Your profile")} icon="person-outline" color={areas.profile.color} onPress={() => goFromMenu("/profile")} />
          <View style={divider}>
            <ListRow title={t("mobile.menu.donations", "Donations")} icon="favorite-border" color={areas.gratitude.color} onPress={() => goFromMenu("/money")} />
          </View>
          <View style={divider}>
            <ListRow title={t("mobile.menu.gettingPaid", "Getting paid")} icon="credit-card" color={areas.money.color} onPress={() => goFromMenu("/money/withdraw")} />
          </View>
          <View style={divider}>
            <ListRow title={t("mobile.menu.settings", "Settings")} icon="settings" color={areas.settings.color} onPress={() => goFromMenu("/settings")} />
          </View>
          <View style={[divider, { paddingVertical: spacing.md }]}>
            <SegmentedControl
              options={[
                { value: "dark", label: t("mobile.settings.modeDarkOption", "🌙 Dark") },
                { value: "light", label: t("mobile.settings.modeLightOption", "☀️ Light") },
                { value: "system", label: t("mobile.settings.modeDeviceOption", "📱 Device") },
              ]}
              value={mode}
              onChange={chooseMode}
              color={a.strong}
              accessibilityLabel={t("mobile.settings.appearanceModeA11y", "Appearance mode")}
            />
          </View>
          <View style={divider}>
            <ListRow title={t("mobile.settings.signOut", "Sign out")} icon="logout" destructive onPress={() => void confirmSignOut()} />
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}
