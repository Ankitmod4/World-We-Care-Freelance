import { View } from "react-native";
import { alpha } from "@/theme";
import { Emoji } from "./Emoji";

/** Large icon in a soft tinted circle: empty, error and "sent" states. */
export function IconBadge({ emoji, color, size = 72 }: { emoji: string; color: string; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, alignItems: "center", justifyContent: "center", backgroundColor: alpha(color, "1F") }}>
      <Emoji size={Math.round(size * 0.48)} color={color}>
        {emoji}
      </Emoji>
    </View>
  );
}
