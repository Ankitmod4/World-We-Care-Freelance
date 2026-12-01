import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";
import { Icon } from "./Icon";

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Plain text or rich content (e.g. text with links). */
  label: ReactNode;
  /** Spoken label when `label` is not plain text. */
  accessibilityLabel?: string;
  error?: string;
}

export function Checkbox({ checked, onChange, label, accessibilityLabel, error }: CheckboxProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Pressable
        onPress={() => onChange(!checked)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        accessibilityLabel={accessibilityLabel ?? (typeof label === "string" ? label : undefined)}
        hitSlop={spacing.xs}
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44 }}
      >
        <Icon
          name={checked ? "check-box" : "check-box-outline-blank"}
          size={24}
          color={error ? colors.danger : checked ? colors.brand : colors.textMuted}
        />
        <View style={{ flex: 1 }}>{typeof label === "string" ? <AppText>{label}</AppText> : label}</View>
      </Pressable>
      {error ? (
        <AppText variant="caption" tone="danger">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}
