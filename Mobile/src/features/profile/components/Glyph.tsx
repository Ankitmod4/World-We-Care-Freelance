/**
 * Icons the "Me" pages need that have no `IconName` yet (flame, notebook,
 * moon, phone…): drawn straight from the Phosphor shapes in icons.generated.ts.
 */
import { View } from "react-native";
import { useTheme } from "@/theme";
import { Icon, type IconName } from "@/ui";
import { IconShape } from "@/ui/Icon";

/** A Phosphor shape id from icons.generated.ts ("fire", "notebook", "plus:bold"…). */
export type GlyphShape =
  | "fire"
  | "notebook"
  | "bookmark-simple"
  | "wallet"
  | "plus:bold"
  | "video-camera"
  | "calendar-blank"
  | "scroll"
  | "megaphone"
  | "users"
  | "gear-six"
  | "phone"
  | "sun"
  | "moon-stars"
  | "device-mobile"
  | "palette"
  | "star"
  | "lock-key"
  | "map-pin"
  | "play:fill"
  | "heart:fill"
  | "book-open"
  | "file-text"
  | "chat-circle"
  | "bell"
  | "prohibit"
  | "archive"
  | "shield-warning"
  | "question"
  | "signpost"
  | "headset";

/** One Phosphor drawing, or an app `IconName`. */
export function Glyph({ shape, icon, size = 22, color }: { shape?: GlyphShape; icon?: IconName; size?: number; color?: string }) {
  const { gold } = useTheme();
  if (icon) return <Icon name={icon} size={size} color={color ?? gold} />;
  return <IconShape id={shape ?? "star"} size={size} color={color ?? gold} />;
}

/** Violet rounded tile with a gold drawing (the rows on the Me hub, Saved, Settings). */
export function GlyphTile({ shape, icon, size = 46, color }: { shape?: GlyphShape; icon?: IconName; size?: number; color?: string }) {
  const { scheme } = useTheme();
  const dark = scheme === "dark";
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.3),
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: dark ? "#2f2a55" : "#ece6fd",
        backgroundImage: dark ? "linear-gradient(135deg, #3a3168, #2a2550)" : undefined,
      }}
    >
      <Glyph shape={shape} icon={icon} size={Math.round(size * 0.46)} color={color} />
    </View>
  );
}
