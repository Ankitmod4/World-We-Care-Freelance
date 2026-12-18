/**
 * The floating tab bar from the screen designs: Home, Discover, a raised gold
 * + (new post), Messages, Me. It floats over the signed-in pages that list or
 * browse things (the tabs, Events, Settings…) and steps aside on forms, chats
 * and detail pages with their own bottom action.
 */
import { useEffect, useRef, useState } from "react";
import { Animated, Keyboard, Platform, Pressable, View, useWindowDimensions } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useGlobalSearchParams, usePathname, useSegments, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useDmUnread } from "@/features/messages";
import { useT } from "@/lib/i18n";
import { pageScheme, SchemeContext, useReducedMotion, useTheme } from "@/theme";
import { AppText, Icon, type IconName } from "@/ui";
import { goToTab } from "../navigate";

/** Height of the bar itself; pages leave this much room (plus the safe area) under their content. */
export const TAB_BAR_HEIGHT = 60;
const GAP = 12;

/** Stack routes that show the bar ("(tabs)" covers the five tabs). */
const ROUTES: ReadonlySet<string> = new Set([
  "(tabs)",
  "menu",
  "members",
  "post/[id]",
  "articles/index",
  "library/index",
  "library/[slug]",
  "live/index",
  "live/mine",
  "cavalry/index",
  "cavalry/requests/index",
  "education/index",
  "education/courses/index",
  "education/teachers/index",
  "education/learning",
  "education/teach/index",
  "u/[id]/index",
  "u/[id]/connections",
  "progress/index",
  "journal/index",
  "gratitude/index",
  "confessions/index",
  "support/index",
  "saved",
  "submissions",
  "settings/index",
  "settings/blocked",
  "settings/appearance",
  "settings/language",
  "settings/preferences",
  "settings/digest",
  "settings/notifications",
  "settings/sensitive-content",
  "places/index",
  "town-heroes/index",
  "chatrooms/index",
  "chatrooms/[slug]/members",
  "events/index",
  "events/mine",
  "groups/index",
  "groups/[slug]",
  "groups/[slug]/index",
  "groups/[slug]/members",
  "petitions/index",
  "petitions/mine",
  "campaigns/index",
  "campaigns/mine",
  "money/index",
  "money/methods",
]);

export const showsTabBar = (route: string) => ROUTES.has(route);

/** The signed-in stack route on top, from the URL segments ("events" → "events/index"). */
export function useTopRoute(): string {
  const segments = useSegments() as string[];
  const rest = segments.slice(segments.indexOf("(app)") + 1);
  if (rest[0] === "(tabs)") return "(tabs)";
  const name = rest.join("/");
  return ROUTES.has(name) ? name : `${name}/index`;
}

/** Room a page in `route` should leave at the bottom for the bar. */
export function tabBarSpace(route: string, bottomInset: number): number {
  return showsTabBar(route) ? TAB_BAR_HEIGHT + GAP + Math.max(bottomInset, 8) : 0;
}

type Tab = "home" | "discover" | "messages" | "me";

const SECTIONS: Readonly<Record<string, Tab>> = {
  "": "home",
  post: "home",
  search: "home",
  notifications: "messages",
  discover: "discover",
  events: "discover",
  groups: "discover",
  petitions: "discover",
  campaigns: "discover",
  places: "discover",
  "town-heroes": "discover",
  live: "discover",
  cavalry: "discover",
  education: "discover",
  confessions: "discover",
  library: "discover",
  articles: "discover",
  members: "discover",
  donate: "discover",
  menu: "discover",
  messages: "messages",
  chatrooms: "messages",
};

function tabFor(pathname: string): Tab {
  return SECTIONS[pathname.split("/")[1] ?? ""] ?? "me";
}

function TabButton({ label, icon, active, badge, href, fontSize }: { label: string; icon: IconName; active: boolean; badge?: number; href: Href & string; fontSize: number }) {
  const { colors, gold, scheme } = useTheme();
  const t = useT();
  const fg = active ? gold : scheme === "dark" ? "#b9b5d6" : colors.textMuted;
  return (
    <Pressable
      onPress={() => goToTab(href)}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      accessibilityLabel={badge ? t("mobile.tabs.unreadA11y", "{label}, {count} unread", { label, count: badge }) : label}
      style={({ pressed }) => ({ flex: 1, alignItems: "center", justifyContent: "center", gap: 3, minHeight: 50, opacity: pressed ? 0.7 : 1 })}
    >
      <View>
        <Icon name={icon} size={22} color={fg} />
        {badge ? (
          <View
            style={{
              position: "absolute",
              top: -8,
              right: -12,
              minWidth: 19,
              height: 19,
              paddingHorizontal: 4,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: scheme === "dark" ? colors.accent : "#B1802C",
            }}
          >
            <AppText style={{ fontSize: 11, lineHeight: 13, fontWeight: "700", color: colors.onAccent }}>{badge > 99 ? "99+" : badge}</AppText>
          </View>
        ) : null}
      </View>
      <AppText numberOfLines={1} allowFontScaling={false} style={{ fontSize, lineHeight: Math.round(fontSize + 4), fontWeight: "600", color: fg }}>
        {label}
      </AppText>
    </Pressable>
  );
}

/** Drawn once, over the signed-in stack. Matches the open page when that has a fixed look. */
export function TabBar() {
  const route = useTopRoute();
  return (
    <SchemeContext.Provider value={pageScheme(route)}>
      <Bar route={route} />
    </SchemeContext.Provider>
  );
}

function Bar({ route }: { route: string }) {
  const { colors, scheme, gradients } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const { from } = useGlobalSearchParams<{ from?: string }>();
  const unread = useDmUnread();
  const reduce = useReducedMotion();
  const [keyboard, setKeyboard] = useState(false);
  const visible = showsTabBar(route) && !keyboard;
  const shown = useRef(new Animated.Value(visible ? 1 : 0)).current;
  const dark = scheme === "dark";
  // Over the menu, keep the tab it was opened from lit (the bar doesn't jump).
  const tab = tabFor(route === "menu" && typeof from === "string" && from ? from : pathname);
  const { width } = useWindowDimensions();
  const labels = {
    home: t("mobile.tabs.home", "Home"),
    discover: t("mobile.tabs.discover", "Discover"),
    messages: t("mobile.tabs.messages", "Messages"),
    me: t("mobile.tabs.me", "Me"),
  };
  // Labels stay on one line: shrink them all until the longest fits its fifth of the bar (any language, any phone).
  const slot = (Math.min(width, 520) - GAP * 2 - 12) / 5 - 4;
  const longest = Math.max(...Object.values(labels).map((l) => l.length));
  const fontSize = Math.max(9, Math.min(11, slot / (longest * 0.6)));

  useEffect(() => {
    if (Platform.OS === "web") return;
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboard(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboard(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  useEffect(() => {
    const anim = Animated.timing(shown, { toValue: visible ? 1 : 0, duration: reduce ? 0 : 180, useNativeDriver: Platform.OS !== "web" });
    anim.start();
    return () => anim.stop();
  }, [visible, reduce, shown]);

  return (
    <Animated.View
      pointerEvents={visible ? "box-none" : "none"}
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        bottom: Math.max(insets.bottom, 8) + 4,
        alignItems: "center",
        opacity: shown,
        transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
      }}
    >
      <View
        accessibilityRole="tablist"
        style={{
          width: "100%",
          maxWidth: 520,
          paddingHorizontal: GAP,
        }}
      >
        <View
          style={{
            height: TAB_BAR_HEIGHT,
            flexDirection: "row",
            alignItems: "center",
            paddingHorizontal: 6,
            borderRadius: 30,
            borderWidth: 1,
            borderColor: dark ? "rgba(255,255,255,0.09)" : colors.border,
            backgroundColor: dark ? "rgba(18,16,44,0.94)" : "rgba(255,255,255,0.97)",
            boxShadow: dark ? "0 12px 30px -8px rgba(0,0,0,0.6)" : "0 12px 30px -10px rgba(59,42,122,0.25)",
          }}
        >
          <TabButton fontSize={fontSize} label={labels.home} icon="home" href="/" active={tab === "home"} />
          <TabButton fontSize={fontSize} label={labels.discover} icon="explore" href="/discover" active={tab === "discover"} />
          <View style={{ flex: 1, alignItems: "center" }}>
            <Pressable
              onPress={() => router.push("/post/new")}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.tabs.newPost", "Write a post")}
              style={({ pressed }) => ({
                marginTop: -14,
                borderRadius: 16,
                transform: [{ scale: pressed ? 0.95 : 1 }],
                boxShadow: dark ? "0 8px 26px -4px rgba(240,203,130,0.45)" : "0 8px 24px -6px rgba(196,150,60,0.5)",
              })}
            >
              <LinearGradient
                colors={[gradients.gold[0], gradients.gold[1]]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={{ width: 48, height: 48, borderRadius: 16, alignItems: "center", justifyContent: "center" }}
              >
                <Icon name="add" size={26} color={colors.onAccent} />
              </LinearGradient>
            </Pressable>
          </View>
          <TabButton fontSize={fontSize} label={labels.messages} icon="chat-bubble-outline" href="/messages" active={tab === "messages"} badge={unread > 0 ? unread : undefined} />
          <TabButton fontSize={fontSize} label={labels.me} icon="person-outline" href="/profile" active={tab === "me"} />
        </View>
      </View>
    </Animated.View>
  );
}
