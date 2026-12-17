/**
 * Settings pieces from the screen designs: plain rows stacked in one card
 * (label left; a gold or muted value, a switch or a chevron right) and the
 * Light / Dark / Match phone tiles.
 */
import type { ReactNode } from "react";
import { Pressable, View, useWindowDimensions } from "react-native";
import { useT } from "@/lib/i18n";
import { alpha, useTheme, type AppearanceMode } from "@/theme";
import { AppText, Icon, useCardLook } from "@/ui";
import { Glyph, type GlyphShape } from "./Glyph";

/** A card holding rows separated by hairlines. */
export function SettingsCard({ children }: { children: ReactNode }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  return <View style={[card, { paddingHorizontal: spacing.lg - 2, paddingVertical: spacing.xs }]}>{children}</View>;
}

export interface SettingsRowProps {
  title: string;
  /** Small muted line under the title. */
  subtitle?: string;
  /** Value on the right: gold for choices ("English"), muted for facts (an email). */
  value?: string;
  valueTone?: "gold" | "muted";
  /** A switch or a pill instead of the value / chevron. */
  trailing?: ReactNode;
  onPress?: () => void;
  /** Show the chevron even with a value. */
  chevron?: boolean;
  destructive?: boolean;
  /** No hairline under the last row of a card. */
  last?: boolean;
  accessibilityHint?: string;
}

export function SettingsRow({ title, subtitle, value, valueTone = "gold", trailing, onPress, chevron, destructive, last, accessibilityHint }: SettingsRowProps) {
  const { colors, spacing, gold, scheme } = useTheme();
  const showChevron = !!onPress && !trailing && (chevron || !value);
  const content = (
    <>
      <View style={{ flexShrink: 1, flexGrow: 1, flexBasis: "45%", gap: 1 }}>
        <AppText style={{ fontSize: 15.5, lineHeight: 21, color: destructive ? colors.danger : colors.text }}>{title}</AppText>
        {subtitle ? (
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {value ? (
        <AppText align="right" style={{ flexShrink: 1, fontSize: valueTone === "gold" ? 15.5 : 14, lineHeight: 20, color: valueTone === "gold" ? gold : colors.textMuted }}>
          {value}
        </AppText>
      ) : null}
      {trailing}
      {showChevron ? <Icon name="chevron-right" size={18} color={colors.textMuted} /> : null}
    </>
  );
  const style = {
    flexDirection: "row" as const,
    flexWrap: "wrap" as const,
    alignItems: "center" as const,
    columnGap: spacing.md,
    rowGap: 2,
    minHeight: 46,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: last ? 0 : 1,
    borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
  };
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[title, value, subtitle].filter(Boolean).join(". ")}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [style, { opacity: pressed ? 0.7 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

type Tile = "light" | "dark" | "custom";
const TILES: readonly { id: Tile; shape: GlyphShape }[] = [
  { id: "light", shape: "sun" },
  { id: "dark", shape: "moon-stars" },
  { id: "custom", shape: "palette" },
];

/**
 * Light / Dark / Custom: glass tiles, the chosen one outlined in gold.
 * Custom opens the Appearance page (match phone, website colours, profile
 * background), so it is outlined when the mode is "Match phone", the one
 * choice that lives only there.
 */
export function AppearanceTiles({ value, onChange, onCustom }: { value: AppearanceMode; onChange: (mode: AppearanceMode) => void; onCustom: () => void }) {
  const { colors, spacing, scheme, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const { fontScale } = useWindowDimensions();
  const dark = scheme === "dark";
  const label = { light: t("mobile.settings.modeLightOption", "Light"), dark: t("mobile.settings.modeDarkOption", "Dark"), custom: t("mobile.settings.modeCustomOption", "Custom") };
  return (
    <View accessibilityLabel={t("mobile.settings.appearanceModeA11y", "Appearance mode")} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md - 1 }}>
      {TILES.map((m) => {
        const custom = m.id === "custom";
        const on = custom ? value === "system" : value === m.id;
        return (
          <Pressable
            key={m.id}
            onPress={() => (custom ? onCustom() : onChange(m.id as AppearanceMode))}
            accessibilityRole={custom ? "button" : "radio"}
            accessibilityState={custom ? { selected: on } : { checked: on, selected: on }}
            accessibilityLabel={label[m.id]}
            accessibilityHint={custom ? t("mobile.settings.modeCustomHint", "Opens Appearance: match phone, website colours and profile background") : undefined}
            style={({ pressed }) => [
              card,
              {
                flexGrow: 1,
                flexBasis: "28%",
                minWidth: Math.round(80 * Math.max(1, fontScale)),
                alignItems: "center",
                justifyContent: "center",
                gap: spacing.xs + 2,
                paddingVertical: spacing.md + 2,
                paddingHorizontal: spacing.xs,
                borderRadius: 18,
                transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
              },
              on ? { borderColor: alpha(colors.accent, dark ? "cc" : "ee"), borderWidth: 1.5, backgroundColor: dark ? alpha(colors.accent, "0d") : colors.surface } : null,
            ]}
          >
            <Glyph shape={m.shape} size={22} />
            <AppText align="center" style={{ fontSize: 14.5, lineHeight: 19 }}>
              {label[m.id]}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
