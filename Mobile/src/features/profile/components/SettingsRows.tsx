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

const MODES: readonly { mode: AppearanceMode; shape: GlyphShape }[] = [
  { mode: "light", shape: "sun" },
  { mode: "dark", shape: "moon-stars" },
  { mode: "system", shape: "device-mobile" },
];

/** Light / Dark / Match phone: glass tiles, the chosen one outlined in gold. */
export function AppearanceTiles({ value, onChange }: { value: AppearanceMode; onChange: (mode: AppearanceMode) => void }) {
  const { colors, spacing, scheme, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const { fontScale } = useWindowDimensions();
  const dark = scheme === "dark";
  const label = { light: t("mobile.settings.modeLightOption", "Light"), dark: t("mobile.settings.modeDarkOption", "Dark"), system: t("mobile.settings.modeMatchPhone", "Match phone") };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.settings.appearanceModeA11y", "Appearance mode")} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md - 1 }}>
      {MODES.map((m) => {
        const on = value === m.mode;
        return (
          <Pressable
            key={m.mode}
            onPress={() => onChange(m.mode)}
            accessibilityRole="radio"
            accessibilityState={{ checked: on, selected: on }}
            accessibilityLabel={label[m.mode]}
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
              {label[m.mode]}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
