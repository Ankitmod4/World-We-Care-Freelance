import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./icons/Icon";

/**
 * A row inside a glass group (Settings, Profile links, menus).
 * Put several in one GlassSurface with padding={0}; `divider` draws the hairline.
 */
export function ListRow({
  title,
  subtitle,
  icon,
  iconColor,
  trailing,
  onPress,
  danger,
  divider,
  chevron = !!onPress,
}: {
  title: string;
  subtitle?: string;
  icon?: IconName;
  iconColor?: string;
  trailing?: ReactNode;
  onPress?: () => void;
  danger?: boolean;
  divider?: boolean;
  chevron?: boolean;
}) {
  const { colors, glass, spacing } = useTheme();
  const tint = danger ? colors.danger : (iconColor ?? colors.brand);
  return (
    <Pressable
      accessibilityRole={onPress ? "button" : undefined}
      accessibilityLabel={subtitle ? `${title}, ${subtitle}` : title}
      disabled={!onPress}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        minHeight: 54,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm,
        backgroundColor: pressed ? glass.pressed : "transparent",
        borderTopWidth: divider ? 1 : 0,
        borderColor: glass.divider,
      })}
    >
      {icon ? (
        <View
          style={{
            width: 34,
            height: 34,
            borderRadius: 10,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: danger ? colors.dangerSoft : colors.brandTint,
          }}
        >
          <Icon name={icon} size={19} color={tint} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <AppText variant="label" style={{ fontSize: 15, color: danger ? colors.danger : colors.text }}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing}
      {chevron ? <Icon name="chevronRight" size={18} color={colors.textSubtle} /> : null}
    </Pressable>
  );
}

/** Small uppercase heading above a group. */
export function SectionHeader({ title }: { title: string }) {
  const { spacing } = useTheme();
  return (
    <AppText variant="eyebrow" tone="muted" style={{ marginLeft: spacing.xs, marginBottom: -spacing.xs }}>
      {title}
    </AppText>
  );
}
