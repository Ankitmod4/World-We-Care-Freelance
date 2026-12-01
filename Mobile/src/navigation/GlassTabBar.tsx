import { useEffect, useRef, useState, type ComponentRef, type RefObject } from "react";
import { Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, usePathname } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useDmUnread } from "@/features/messages";
import { useUnreadCount } from "@/features/notifications";
import { useMe } from "@/features/profile";
import { useTheme } from "@/theme";
import { AppText, Avatar, Badge, GlassBar, LineIcon, type LineIconName, useGutter } from "@/ui";
import { useChromeStore } from "./chrome-store";

/** Height of the floating pill. */
export const TAB_BAR_HEIGHT = 64;
/** Gap between the pill and the bottom safe-area edge. */
const FLOAT_GAP = 10;
/** The pill keeps 14dp from the edges on phones and stops growing at this width on tablets. */
const TAB_BAR_MAX_WIDTH = 480;
/** Soft, slightly raised shadow that fades out within the gap below the pill. */
const TAB_SHADOW = {
  light: "0px -2px 16px rgba(15,23,42,0.10), 0px 2px 6px rgba(15,23,42,0.06)",
  dark: "0px -2px 16px rgba(0,0,0,0.30), 0px 2px 6px rgba(0,0,0,0.25)",
} as const;

/** Space a scrolling screen must leave at its bottom so content clears the floating tab bar. */
export function useTabBarSpace(): number {
  const insets = useSafeAreaInsets();
  return TAB_BAR_HEIGHT + FLOAT_GAP + Math.max(insets.bottom, 8);
}

interface TabDef {
  href: "/" | "/discover" | "/messages" | "/notifications" | "/profile";
  label: string;
  icon?: LineIconName;
}

/** Ankit's five tabs (master), in the floating glass bar. */
const TABS: TabDef[] = [
  { href: "/", label: "Feed", icon: "home" },
  { href: "/discover", label: "Discover", icon: "compass" },
  { href: "/messages", label: "Messages", icon: "mail" },
  { href: "/notifications", label: "Alerts", icon: "bell" },
  { href: "/profile", label: "Profile" },
];

/** The tab a path belongs to. The Feed is "/", so it can't use startsWith. */
function tabIndexFor(pathname: string): number {
  const i = TABS.findIndex((t) => t.href !== "/" && pathname.startsWith(t.href));
  return i === -1 ? 0 : i;
}

/**
 * The floating glass tab bar: a pill that hovers above the content, with a
 * soft brand "lens" that slides under the active tab.
 *
 * It is rendered by the tabs layout AFTER a BlurTargetView that wraps every
 * tab screen, so Android can genuinely blur the posts scrolling under it
 * (expo-blur needs the target, and the BlurView must come after it).
 *
 * Steps aside (slides down) while a post is in focus — see chrome-store.
 */
export function GlassTabBar({ blurTarget }: { blurTarget: RefObject<ComponentRef<typeof View> | null> }) {
  const { colors, glass, motion, reduceMotion, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const me = useMe();
  const hidden = useChromeStore((s) => s.tabBarHidden);
  const [width, setWidth] = useState(0);
  const side = useGutter(14, TAB_BAR_MAX_WIDTH);

  const activeIndex = tabIndexFor(pathname);
  // Unread counts (Ankit's hooks), shown as badges on Messages and Alerts.
  const badges: Partial<Record<TabDef["href"], number>> = { "/messages": useDmUnread(), "/notifications": useUnreadCount() };
  const itemW = width / TABS.length;

  const lens = useRef(new Animated.Value(activeIndex)).current;
  const away = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(lens, {
      toValue: activeIndex,
      duration: reduceMotion ? 0 : motion.slow,
      easing: Easing.bezier(...motion.easing),
      useNativeDriver: true,
    }).start();
  }, [activeIndex, lens, motion, reduceMotion]);

  useEffect(() => {
    Animated.timing(away, {
      toValue: hidden ? 1 : 0,
      duration: reduceMotion ? 0 : motion.normal,
      easing: Easing.bezier(...motion.easing),
      useNativeDriver: true,
    }).start();
  }, [hidden, away, motion, reduceMotion]);

  const bottom = Math.max(insets.bottom, 8) + FLOAT_GAP;

  return (
    <Animated.View
      pointerEvents={hidden ? "none" : "box-none"}
      style={[
        styles.wrap,
        {
          left: side,
          right: side,
          bottom,
          opacity: away.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
          transform: [{ translateY: away.interpolate({ inputRange: [0, 1], outputRange: [0, TAB_BAR_HEIGHT + bottom] }) }],
        },
      ]}
    >
      {/* A shadow lifted upward and kept short: the elevated card shadow
          (0 16 40) reached the bottom edge of the screen and drew a dark band
          against the gesture-bar strip. This one fades out above the edge. */}
      <View style={{ borderRadius: 28, boxShadow: TAB_SHADOW[scheme] }}>
        <View style={{ borderRadius: 28, overflow: "hidden", borderWidth: 1, borderColor: glass.edge }}>
          <GlassBar blurTarget={blurTarget}>
            {/* Rim light along the top of the pill */}
            <LinearGradient
              pointerEvents="none"
              colors={[glass.edgeGradient[0], "transparent"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 0, y: 0.5 }}
              style={[StyleSheet.absoluteFill, { opacity: scheme === "dark" ? 0.5 : 0.7 }]}
            />
            <View
              accessibilityRole="tablist"
              onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
              style={[styles.row, { height: TAB_BAR_HEIGHT }]}
            >
              {width > 0 ? (
                <Animated.View
                  pointerEvents="none"
                  style={[
                    styles.lens,
                    {
                      width: itemW - 12,
                      backgroundColor: colors.brandSoft,
                      opacity: scheme === "dark" ? 0.9 : 0.85,
                      transform: [{ translateX: Animated.add(Animated.multiply(lens, itemW), 6) }],
                    },
                  ]}
                />
              ) : null}

              {TABS.map((tab, index) => {
                const focused = index === activeIndex;
                const tint = focused ? colors.brandInk : colors.textMuted;
                const badge = badges[tab.href] ?? 0;
                return (
                  <Pressable
                    key={tab.href}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: focused }}
                    accessibilityLabel={badge ? `${tab.label}, ${badge} unread` : tab.label}
                    onPress={() => {
                      if (focused) return;
                      void Haptics.selectionAsync().catch(() => {});
                      router.navigate(tab.href);
                    }}
                    style={styles.item}
                  >
                    <View style={styles.iconBox}>
                      {tab.href === "/profile" && me ? (
                        <View style={{ borderRadius: 14, borderWidth: 1.5, borderColor: focused ? colors.brand : "transparent", padding: 1 }}>
                          <Avatar name={me.displayName} uri={me.avatarUrl} size={22} />
                        </View>
                      ) : (
                        <LineIcon name={tab.icon ?? "home"} size={23} color={tint} strokeWidth={focused ? 2 : 1.7} />
                      )}
                      {badge ? (
                        <View style={styles.badge}>
                          <Badge count={badge} />
                        </View>
                      ) : null}
                    </View>
                    <AppText style={{ fontSize: 11, lineHeight: 14, fontWeight: focused ? "700" : "500", color: tint }}>
                      {tab.label}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </GlassBar>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: "absolute" },
  row: { flexDirection: "row", alignItems: "center" },
  lens: { position: "absolute", left: 0, top: 7, bottom: 7, borderRadius: 20 },
  item: { flex: 1, alignItems: "center", justifyContent: "center", gap: 3, height: "100%" },
  /** Same box for icons and the avatar, so every label sits on one baseline. */
  iconBox: { width: 28, height: 28, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -4, right: -9 },
});
