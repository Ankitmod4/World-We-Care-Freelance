import { View } from "react-native";
import { useTheme } from "@/theme";
import { Emoji } from "./Emoji";

/** Large gold icon in a soft gold circle: sent, thank-you and error states. */
export function IconBadge({ emoji, color, size = 72 }: { emoji: string; color?: string; size?: number }) {
  const { gold, colors, scheme } = useTheme();
  void color;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: scheme === "dark" ? "rgba(240,203,130,0.12)" : colors.accentSoft,
        borderWidth: 1,
        borderColor: scheme === "dark" ? "rgba(240,203,130,0.35)" : "rgba(168,116,42,0.3)",
      }}
    >
      <Emoji size={Math.round(size * 0.44)} color={gold}>
        {emoji}
      </Emoji>
    </View>
  );
}
