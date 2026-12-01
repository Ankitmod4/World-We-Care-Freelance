import { memo } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Avatar } from "@/ui";
import { FollowButton } from "./FollowButton";

export interface PersonRowProps {
  id: string;
  name: string;
  avatarUrl: string | null;
  /** Second line: bio, reason, location… */
  subtitle?: string | null;
  meta?: string;
  /** Omit to hide the follow button (e.g. yourself). */
  following?: boolean;
}

/** A member in a list: avatar, name, one line, follow button. Tapping opens their profile. */
export const PersonRow = memo(function PersonRow({ id, name, avatarUrl, subtitle, meta, following }: PersonRowProps) {
  const { colors, spacing } = useTheme();
  const a = useArea("social");
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm }}>
      <Pressable
        onPress={() => router.push(`/u/${id}`)}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.social.profileA11y", "{name}'s profile", { name })}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar uri={avatarUrl} name={name} size={44} color={a.color} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="cardTitle" numberOfLines={1}>
            {name}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" tone="muted" numberOfLines={2}>
              {subtitle}
            </AppText>
          ) : null}
          {meta ? (
            <AppText variant="caption" style={{ color: colors.textSubtle }}>
              {meta}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {following !== undefined ? <FollowButton userId={id} name={name} following={following} /> : null}
    </View>
  );
});
