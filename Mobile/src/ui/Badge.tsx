import { View } from "react-native";
import { useTheme } from "@/theme";
import { AppText } from "./AppText";

/** Unread count bubble, capped at "9+" (the web's bottom-nav badge). Renders nothing at 0. */
export function Badge({ count }: { count: number }) {
  const { colors } = useTheme();
  if (count <= 0) return null;
  return (
    <View
      style={{
        minWidth: 17,
        height: 17,
        borderRadius: 9,
        paddingHorizontal: 4,
        backgroundColor: colors.danger,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <AppText numeric style={{ color: colors.onDanger, fontSize: 10, lineHeight: 13, fontWeight: "700" }}>
        {count > 9 ? "9+" : String(count)}
      </AppText>
    </View>
  );
}

/** A small dot (unread marker on rows). */
export function Dot({ color, size = 8 }: { color?: string; size?: number }) {
  const { colors } = useTheme();
  return <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color ?? colors.brand }} />;
}
