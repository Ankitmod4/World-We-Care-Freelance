import { Pressable, View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

export interface Segment<T extends string> {
  value: T;
  label: string;
}

/** Glass track with a solid selected thumb (Appearance, Direct | Rooms, Posts | Saved). */
export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
}: {
  segments: Segment<T>[];
  value: T;
  onChange: (v: T) => void;
}) {
  const { colors, glass, shadow, reduceTransparency } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      style={{
        flexDirection: "row",
        padding: 4,
        gap: 4,
        borderRadius: 14,
        borderWidth: 1,
        borderColor: reduceTransparency ? colors.border : glass.edge,
        backgroundColor: reduceTransparency ? colors.surfaceMuted : glass.card,
      }}
    >
      {segments.map((s) => {
        const selected = s.value === value;
        return (
          <Pressable
            key={s.value}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            onPress={() => onChange(s.value)}
            style={{
              flex: 1,
              minHeight: 38,
              borderRadius: 10,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: selected ? colors.surface : "transparent",
              boxShadow: selected ? shadow.card : undefined,
            }}
          >
            <AppText variant="label" style={{ color: selected ? colors.text : colors.textMuted, fontSize: 13.5 }}>
              {s.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}
