/**
 * The app's top bar, like the website's on phones: menu, logo, language, you.
 * `WithTopBar` puts it above a screen; the bar covers the status bar area, so
 * the screen below is told there is no top inset left to pad for.
 */
import { useMemo, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router, usePathname } from "expo-router";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { useSession } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { MIN_TOUCH, useTheme } from "@/theme";
import { Avatar, Icon, LogoMark, NavIcon } from "@/ui";
import { goToTab } from "../navigate";

const BAR_HEIGHT = 56;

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

  return (
    <View
      style={{
        paddingTop: insets.top,
        paddingHorizontal: spacing.sm,
        backgroundColor: colors.surface,
        borderBottomWidth: 1,
        borderBottomColor: colors.border,
      }}
    >
      <View style={{ height: BAR_HEIGHT, flexDirection: "row", alignItems: "center" }}>
        <BarButton label={t("mobile.menu.open", "Open menu")} onPress={() => router.push({ pathname: "/menu", params: { from: pathname } })}>
          <NavIcon name="menu" size={22} />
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

export function WithTopBar({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const below = useMemo(() => ({ ...insets, top: 0 }), [insets]);
  return (
    <View style={{ flex: 1 }}>
      <TopBar />
      <SafeAreaInsetsContext.Provider value={below}>
        <View style={{ flex: 1 }}>{children}</View>
      </SafeAreaInsetsContext.Provider>
    </View>
  );
}
