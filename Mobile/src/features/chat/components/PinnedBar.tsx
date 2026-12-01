/** Up to 3 pinned messages (newest first). Tap to cycle through them. */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Icon } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

export function PinnedBar({ pinned }: { pinned: M.ChatPinnedPreview[] }) {
  const { spacing, radius } = useTheme();
  const a = useArea("chat");
  const [i, setI] = useState(0);
  if (!pinned.length) return null;
  const at = i % pinned.length;
  const p = pinned[at];
  if (!p) return null;
  const many = pinned.length > 1;

  return (
    <Pressable
      onPress={() => many && setI((n) => n + 1)}
      disabled={!many}
      accessibilityRole={many ? "button" : "text"}
      accessibilityLabel={`Pinned ${at + 1} of ${pinned.length}: ${p.authorName}: ${p.body}${many ? ". Tap for the next one" : ""}`}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        minHeight: 44,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: alpha(a.color, "40"),
        backgroundColor: alpha(a.color, pressed ? "1F" : "12"),
      })}
    >
      <Icon name="push-pin" size={16} color={a.text} />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" numberOfLines={2}>
          <AppText variant="caption" style={{ fontWeight: "700", color: a.text }}>
            {p.authorName}:{" "}
          </AppText>
          {p.body}
        </AppText>
      </View>
      {many ? (
        <AppText variant="micro" tone="muted" style={{ letterSpacing: 0 }}>
          {at + 1}/{pinned.length}
        </AppText>
      ) : null}
    </Pressable>
  );
}
