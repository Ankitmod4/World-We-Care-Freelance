import { View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

/** A hairline rule, optionally with a centred label ("New to World We Care?"). */
export function Divider({ label }: { label?: string }) {
  const { colors, spacing } = useTheme();
  const line = <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />;
  if (!label) return line;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} accessibilityRole="text">
      {line}
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
      {line}
    </View>
  );
}
