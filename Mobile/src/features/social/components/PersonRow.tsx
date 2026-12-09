import { memo } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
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

/** A member in a list, as the designs draw it: avatar, bold name, muted lines, Aurora Follow. Tapping opens their profile. */
export const PersonRow = memo(function PersonRow({ id, name, avatarUrl, subtitle, meta, following }: PersonRowProps) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md }}>
      <Pressable
        onPress={() => router.push(`/u/${id}`)}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.social.profileA11y", "{name}'s profile", { name })}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md + 2, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar uri={avatarUrl} name={name} size={42} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{name}</AppText>
          {subtitle ? (
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 18.5 }}>
              {subtitle}
            </AppText>
          ) : null}
          {meta ? (
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {meta}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {following !== undefined ? <FollowButton userId={id} name={name} following={following} /> : null}
    </View>
  );
});
