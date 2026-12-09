import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon, type IconName } from "./Icon";

export interface ListRowProps {
  title: string;
  subtitle?: string;
  /** Icon in a 44px violet tile, drawn in gold (the designs' row icon). */
  icon?: IconName;
  /** Custom leading element instead of `icon` (avatar, thumbnail…). */
  leading?: ReactNode;
  /** Kept for older call sites; row icons are always gold on violet. */
  color?: string;
  /** Right side: value text, switch, pill… Defaults to a chevron when tappable. */
  trailing?: ReactNode;
  onPress?: () => void;
  destructive?: boolean;
  accessibilityHint?: string;
  /** Hairline under the row (rows stacked inside one card). */
  divider?: boolean;
}

/** Violet rounded tile with a gold icon (Me, Saved, Get help rows). */
export function IconTile({ icon, size = 42, color }: { icon: IconName; size?: number; color?: string }) {
  const { scheme, gold } = useTheme();
  const dark = scheme === "dark";
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: dark ? "#3a2f60" : "#e6dcff",
        backgroundImage: dark ? "linear-gradient(135deg, #383060, #3f2d60)" : "linear-gradient(135deg, #e4ddff, #ecdbff)",
      }}
    >
      <Icon name={icon} size={Math.round(size * 0.47)} color={color ?? gold} />
    </View>
  );
}

/** List / settings row: icon tile, title, optional subtitle, chevron. */
export function ListRow({ title, subtitle, icon, leading, color, trailing, onPress, destructive, accessibilityHint, divider }: ListRowProps) {
  const { colors, spacing, scheme } = useTheme();
  void color;

  const content = (
    <>
      {leading ?? (icon ? <IconTile icon={icon} color={destructive ? colors.danger : undefined} /> : null)}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600", color: destructive ? colors.danger : colors.text }}>{title}</AppText>
        {subtitle ? (
          <AppText variant="caption" tone="muted">
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {trailing ?? (onPress ? <Icon name="chevron-right" size={18} color={colors.textMuted} /> : null)}
    </>
  );

  const style = {
    flexDirection: "row" as const,
    alignItems: "center" as const,
    gap: spacing.md + 2,
    minHeight: 56,
    paddingVertical: spacing.md - 2,
    borderBottomWidth: divider ? 1 : 0,
    borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
  };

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
