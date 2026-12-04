import type { ReactNode } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useArea, useArtFill, useTheme } from "@/theme";
import { AppText, Avatar, Icon } from "@/ui";

export interface ProfileCardProps {
  name: string;
  avatarUrl: string | null;
  coverUrl: string | null;
  bio: string | null;
  location: string | null;
  createdAt: string;
  /** Buttons under the bio (Edit / Follow / Block…). */
  actions?: ReactNode;
}

/** Soft white dots on the gradient cover art (Design.md §7 "missing photo"). */
const DOTS: readonly { top: `${number}%`; left: `${number}%`; s: number }[] = [
  { top: "18%", left: "12%", s: 8 },
  { top: "60%", left: "30%", s: 6 },
  { top: "28%", left: "58%", s: 10 },
  { top: "70%", left: "78%", s: 7 },
  { top: "14%", left: "86%", s: 6 },
];

/**
 * Cover (photo, or gradient art with soft dots when missing), avatar overlapping
 * its bottom-left corner, then name, bio and meta (Design.md §7 / §10 media).
 */
export function ProfileCard({ name, avatarUrl, coverUrl, bio, location, createdAt, actions }: ProfileCardProps) {
  const { colors, spacing, radius } = useTheme();
  const artFill = useArtFill();
  const a = useArea("profile");
  const t = useT();
  const cover = mediaUrl(coverUrl);
  const avatarSize = 84;

  return (
    <View style={{ borderRadius: radius.xl, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, overflow: "hidden" }}>
      <View style={{ aspectRatio: 3, minHeight: 110, maxHeight: 200, overflow: "hidden" }}>
        {cover ? (
          <Image source={cover} style={{ flex: 1 }} contentFit="cover" cachePolicy="memory-disk" accessibilityIgnoresInvertColors />
        ) : (
          <LinearGradient colors={artFill([a.color, a.second])} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1 }}>
            <View pointerEvents="none" style={{ flex: 1 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
              {DOTS.map((d, i) => (
                <View
                  key={i}
                  style={{
                    position: "absolute",
                    top: d.top,
                    left: d.left,
                    width: d.s,
                    height: d.s,
                    borderRadius: d.s,
                    backgroundColor: colors.onHero,
                    opacity: 0.35,
                  }}
                />
              ))}
              <View
                style={{
                  position: "absolute",
                  right: -40,
                  bottom: -60,
                  width: 180,
                  height: 180,
                  borderRadius: 90,
                  backgroundColor: colors.onHeroSoft,
                }}
              />
            </View>
          </LinearGradient>
        )}
      </View>

      <View style={{ paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.sm }}>
        <View style={{ marginTop: -avatarSize / 2, alignSelf: "flex-start", borderRadius: avatarSize, borderWidth: 4, borderColor: colors.surface, backgroundColor: colors.surface, position: "relative", zIndex: 1 }}>
          <Avatar uri={avatarUrl} name={name} size={avatarSize} color={a.color} />
        </View>
        <AppText variant="page" accessibilityRole="header">
          {name}
        </AppText>
        {bio ? <AppText>{bio}</AppText> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
          {location ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
              <Icon name="place" size={16} />
              <AppText variant="caption" tone="muted">
                {location}
              </AppText>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="calendar-today" size={14} />
            <AppText variant="caption" tone="muted">
              {t("mobile.profile.joined", "Joined {date}", { date: t.date(createdAt, { month: "long", year: "numeric" }) })}
            </AppText>
          </View>
        </View>
        {actions ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs }}>{actions}</View> : null}
      </View>
    </View>
  );
}
