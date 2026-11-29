import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { alpha, useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Icon in a 36px rounded tinted square (Design.md §11 essentials row). */
  icon?: IconName;
  /** Custom leading element instead of `icon` (avatar, emoji…). */
  leading?: ReactNode;
  /** Tint for the icon square. */   
  color?: string;
  /** Right side: value text, switch, button… Defaults to a chevron when tappable. */
  trailing?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  accessibilityHint?: string;
}

/** 56pt list / settings row. */
export function ListRow({ title, subtitle, icon, leading, color, trailing, onPress, destructive, accessibilityHint }: ListRowProps) {
  const { colors, spacing, radius } = useTheme();
  const tint = destructive ? colors.danger : color ?? colors.brand;

  const content = (
    <>
      {leading ??
        (icon ? (
          <View
            style={{
              width: 36,
              height: 36,
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: alpha(tint, "1F"),
            }}
          >
            <Icon name={icon} size={20} color={tint} />
          </View>
        ) : null)}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontWeight: "600", color: destructive ? colors.danger : colors.text }} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted" numberOfLines={2}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing ?? (onPress ? <Icon name="chevron-right" size={22} color={colors.textSubtle} /> : null)}
    </>
  );

  const style = { flexDirection: "row" as const, alignItems: "center" as const, gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm };

  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [style, { opacity: pressed ? 0.7 : 1 }]}
    >
      {content}
    </Pressable>
  );
}
