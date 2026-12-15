/**
 * Pieces of the profile pages from the screen designs: the cover photo, the
 * stat line, the streak card, the big follow button and the top bar.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Platform, Pressable, View, type ViewStyle } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFollow } from "@/features/social";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, useTheme } from "@/theme";
import { ART, AppText, Button, IconButton, toast, useCardLook } from "@/ui";
import { Glyph, type GlyphShape } from "./Glyph";
import { ProfileBackgroundArt, profileBackgroundLook } from "../backgrounds";

/** Height of the cover photo, fade included. */
export const COVER_HEIGHT = 150;

const FADE = "linear-gradient(to bottom, #000 40%, rgba(0,0,0,0.55) 70%, transparent 100%)";

/** Cover photo across the top that fades into the page; the design's food-bank shelf when there's none. */
export function ProfileCover({ uri, gutter, background }: { uri: string | null; gutter: number; background?: string | null }) {
  const { colors } = useTheme();
  const src = mediaUrl(uri);
  // No cover photo: the member's chosen profile background (Appearance), else the design's artwork.
  const look = src ? undefined : profileBackgroundLook(background);
  // On the web the photo itself fades out (CSS mask), so the page's glow shows through without a seam.
  const web = Platform.OS === "web";
  const mask = web ? ({ maskImage: FADE, WebkitMaskImage: FADE } as unknown as ViewStyle) : null;
  return (
    <View style={[{ height: COVER_HEIGHT, marginHorizontal: -gutter, overflow: "hidden" }, mask]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {look ? (
        <ProfileBackgroundArt look={look} />
      ) : (
        <Image source={src ?? ART.cover} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
      )}
      {web ? null : <LinearGradient
        colors={[alpha(colors.ground, "00"), alpha(colors.ground, "99"), colors.ground]}
        locations={[0.35, 0.72, 1]}
        style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: COVER_HEIGHT }}
      />}
    </View>
  );
}

/** Back (and optional extra buttons) floating at the top of a profile. */
export function ProfileTopBar({ onMedia, right }: { onMedia?: boolean; right?: ReactNode }) {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { spacing } = useTheme();
  const back = () => (router.canGoBack() ? router.back() : router.replace("/profile"));
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingTop: insets.top + spacing.md, gap: spacing.sm }}>
      <IconButton icon="chevron-left" label={t("mobile.ui.goBack", "Go back")} tone={onMedia ? "media" : "glass"} onPress={back} />
      {right ? <View style={{ flexDirection: "row", gap: spacing.sm }}>{right}</View> : null}
    </View>
  );
}

/** "1.3k" style count. */
export function useCompact() {
  const t = useT();
  return (n: number | undefined) => (n === undefined ? "–" : n >= 1000 ? t.number(n, { notation: "compact", maximumFractionDigits: 1 }).toLowerCase() : t.number(n));
}

export interface ProfileStat {
  key: string;
  value: string;
  label: string;
  onPress?: () => void;
}

/**
 * Stats without boxes. The first `primary` stats (posts, followers, following)
 * read like a magazine stat line: big serif number, small label under it. The
 * rest sit on one quiet line under them: "4 replies · 3 rooms · 7 saved".
 */
export function ProfileStats({ stats, primary = 3 }: { stats: ProfileStat[]; primary?: number }) {
  const { colors, spacing, gold } = useTheme();
  const main = stats.slice(0, primary);
  const rest = stats.slice(primary);
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.xl + 4, rowGap: spacing.sm }}>
        {main.map((s) => (
          <Pressable
            key={s.key}
            onPress={s.onPress}
            disabled={!s.onPress}
            accessibilityRole={s.onPress ? "button" : "text"}
            accessibilityLabel={`${s.value} ${s.label}`}
            hitSlop={8}
            style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
          >
            <AppText display style={{ fontSize: 26, lineHeight: 31, color: colors.text, fontVariant: ["tabular-nums"] }}>
              {s.value}
            </AppText>
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
              {s.label}
            </AppText>
          </Pressable>
        ))}
      </View>
      {rest.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", rowGap: 4 }}>
          {rest.map((s, i) => (
            <View key={s.key} style={{ flexDirection: "row", alignItems: "center" }}>
              {i > 0 ? (
                <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19, paddingHorizontal: spacing.sm }}>
                  ·
                </AppText>
              ) : null}
              <Pressable
                onPress={s.onPress}
                disabled={!s.onPress}
                accessibilityRole={s.onPress ? "button" : "text"}
                accessibilityLabel={`${s.value} ${s.label}`}
                hitSlop={8}
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
              >
                <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
                  <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "700", color: gold }}>{s.value}</AppText> {s.label.toLowerCase()}
                </AppText>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Streak card: gold flame, "62 days journaling", a muted line and an optional gold link. */
export function StreakCard({ title, subtitle, linkLabel, onLink, shape = "fire" }: { title: string; subtitle?: string; linkLabel?: string; onLink?: () => void; shape?: GlyphShape }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  return (
    <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md + 2, paddingVertical: spacing.lg - 2, paddingHorizontal: spacing.lg + 4 }]}>
      <Glyph shape={shape} size={26} />
      <View style={{ flex: 1, gap: 1 }} accessible accessibilityLabel={[title, subtitle].filter(Boolean).join(". ")}>
        <AppText style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "700" }}>{title}</AppText>
        {subtitle ? (
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {linkLabel && onLink ? (
        <Pressable onPress={onLink} accessibilityRole="link" accessibilityLabel={linkLabel} hitSlop={spacing.md}>
          <AppText style={{ color: gold, fontSize: 14, lineHeight: 19 }}>{linkLabel}</AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** The big button on someone's profile: gold "Get inspired", glass "Inspired". Optimistic, rolls back on error. */
export function BigFollowButton({ userId, name, following, style }: { userId: string; name: string; following: boolean; style?: ViewStyle }) {
  const t = useT();
  const follow = useFollow();
  const [on, setOn] = useState(following);
  useEffect(() => setOn(following), [following]);
  const toggle = () => {
    const next = !on;
    setOn(next);
    follow.mutate(
      { userId, follow: next },
      {
        onError: (e) => {
          setOn(!next);
          toast(errorMessage(e), "error");
        },
      },
    );
  };
  return (
    <Button
      title={on ? t("mobile.social.following", "Inspired") : t("mobile.social.follow", "Get inspired")}
      icon={on ? "check" : "auto-awesome"}
      variant={on ? "secondary" : "primary"}
      disabled={follow.isPending}
      onPress={toggle}
      style={style}
      accessibilityLabel={on ? t("mobile.social.unfollowA11y", "Inspired by {name}. Tap to stop", { name }) : t("mobile.social.followA11y", "Get inspired by {name}", { name })}
    />
  );
}
