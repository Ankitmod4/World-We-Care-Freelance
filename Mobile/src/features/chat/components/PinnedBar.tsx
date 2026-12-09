/** Up to 3 pinned messages (newest first). Tap to cycle through them. */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Icon, useCardLook } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

export function PinnedBar({ pinned }: { pinned: M.ChatPinnedPreview[] }) {
  const { spacing, gold, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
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
      accessibilityLabel={
        many
          ? t("mobile.chat.pinnedA11yMany", "Pinned {index} of {total}: {name}: {body}. Tap for the next one", { index: t.number(at + 1), total: t.number(pinned.length), name: p.authorName, body: p.body })
          : t("mobile.chat.pinnedA11y", "Pinned {index} of {total}: {name}: {body}", { index: t.number(at + 1), total: t.number(pinned.length), name: p.authorName, body: p.body })
      }
      style={({ pressed }) => ({
        ...card,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        minHeight: 44,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderRadius: 16,
        ...(pressed ? { borderColor: colors.borderStrong } : null),
      })}
    >
      <Icon name="push-pin" size={16} color={gold} />
      <View style={{ flex: 1 }}>
        <AppText variant="caption" numberOfLines={2}>
          <AppText variant="caption" style={{ fontWeight: "700", color: colors.text }}>
            {p.authorName}:{" "}
          </AppText>
          {p.body}
        </AppText>
      </View>
      {many ? (
        <AppText variant="micro" tone="muted" style={{ letterSpacing: 0 }}>
          {`${t.number(at + 1)}/${t.number(pinned.length)}`}
        </AppText>
      ) : null}
    </Pressable>
  );
}
