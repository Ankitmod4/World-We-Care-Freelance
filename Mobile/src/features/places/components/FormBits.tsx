/**
 * Pieces shared by the Suggest a place and Nominate a hero forms: the gold
 * TYPE label with a sideways row of choice chips, and a "More details"
 * disclosure that keeps the optional fields one tap away.
 */
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useTheme } from "@/theme";
import { AppText, Chip, GroupHeading, Icon, useCardLook, usePageGutter } from "@/ui";

export function ChoiceChips<T extends string>({ label, options, value, onChange }: { label: string; options: readonly { value: T; label: string }[]; value: T | ""; onChange: (v: T) => void }) {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  return (
    <View style={{ gap: spacing.md }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <GroupHeading label={label} />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={{ marginHorizontal: -gutter }}
        contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm, alignItems: "center", paddingVertical: spacing.xxs }}
      >
        {options.map((o) => (
          <Chip key={o.value} label={o.label} active={o.value === value} onPress={() => onChange(o.value)} />
        ))}
      </ScrollView>
    </View>
  );
}

export function MoreDetails({ title, hint, open, onToggle, children }: { title: string; hint?: string; open: boolean; onToggle: () => void; children: ReactNode }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  return (
    <View style={{ gap: spacing.md }}>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={hint ? `${title}. ${hint}` : title}
        style={({ pressed }) => ({ ...card, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm + 2, opacity: pressed ? 0.8 : 1 })}
      >
        <Icon name="tune" size={20} color={gold} />
        <View style={{ flex: 1, gap: 1 }}>
          <AppText variant="label">{title}</AppText>
          {hint ? (
            <AppText variant="caption" tone="muted">
              {hint}
            </AppText>
          ) : null}
        </View>
        <Icon name={open ? "expand-less" : "expand-more"} size={18} color={colors.textMuted} />
      </Pressable>
      {open ? <View style={{ gap: spacing.md }}>{children}</View> : null}
    </View>
  );
}
