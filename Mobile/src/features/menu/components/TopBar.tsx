/**
 * The app's top bar, like the website's on phones: menu, logo, language, you.
 * `WithTopBar` puts it above a screen; the bar covers the status bar area, so
 * the screen below is told there is no top inset left to pad for.
 */
import { useMemo, useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router, usePathname } from "expo-router";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { alpha, MIN_TOUCH, pageArea, PageColorContext, usePageColor, useTheme } from "@/theme";
import { Avatar, FadingBackground, Icon, LogoMark } from "@/ui";
import { goToTab } from "../navigate";

const BAR_HEIGHT = 56;
const TABS = new Set(["index", "discover", "messages", "notifications", "profile"]);

function BarButton({ label, onPress, children }: { label: string; onPress: () => void; children: ReactNode }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        width: MIN_TOUCH,
        height: MIN_TOUCH,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.md,
        backgroundColor: pressed ? colors.surfaceHover : "transparent",
      })}
    >
      {children}
    </Pressable>
  );
}

function TopBar() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const user = useSession((s) => s.user);
  const colored = usePageColor();

  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingHorizontal: spacing.sm,
        // On a coloured page the bar is part of the background.
        backgroundColor: colored ? "transparent" : colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colored ? alpha(colors.text, "14") : colors.border,
      }}
    >
      <View style={{ height: BAR_HEIGHT, flexDirection: "row", alignItems: "center" }}>
        <BarButton label={t("mobile.menu.open", "Open menu")} onPress={() => router.push({ pathname: "/menu", params: { from: pathname } })}>
          <Icon name="menu" size={22} />
        </BarButton>
        <BarButton label={t("mobile.menu.goHome", "World We Care, go to the feed")} onPress={() => goToTab("/")}>
          <LogoMark size={28} />
        </BarButton>
        <View style={{ flex: 1 }} />
        <BarButton label={t("mobile.menu.language", "Language")} onPress={() => router.push("/settings/language")}>
          <Icon name="translate" size={20} />
        </BarButton>
        <BarButton label={t("mobile.menu.yourProfile", "Your profile")} onPress={() => goToTab("/profile")}>
          <Avatar uri={user?.avatarUrl} name={user?.displayName} size={36} />
        </BarButton>
      </View>
    </View>
  );
}

/** The tab you're on, remembered while other screens are open on top of the tabs. */
function useActiveTab(): string {
  const pathname = usePathname();
  const name = pathname === "/" ? "index" : pathname.slice(1);
  const [tab, setTab] = useState(name);
  if (name !== tab && TABS.has(name)) setTab(name);
  return tab;
}

/** `route` is the screen's route name; "(tabs)" follows the open tab. */
export function WithTopBar({ route, children }: { route: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const below = useMemo(() => ({ ...insets, top: 0 }), [insets]);
  const activeTab = useActiveTab();
  const isTabs = route === "(tabs)";
  const area = pageArea(isTabs ? activeTab : route);
  return (
    <View style={{ flex: 1 }}>
      {area ? <FadingBackground area={area} /> : null}
      <PageColorContext.Provider value={area}>
        <TopBar />
      </PageColorContext.Provider>
      <SafeAreaInsetsContext.Provider value={below}>
        {/* Each tab sets its own look in (tabs)/_layout. */}
        <PageColorContext.Provider value={isTabs ? null : area}>
          <View style={{ flex: 1 }}>{children}</View>
        </PageColorContext.Provider>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}
