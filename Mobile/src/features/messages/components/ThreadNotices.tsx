import { Pressable, View } from "react-native";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, usePageGutter } from "@/ui";

/** Incoming request: "<name> wants to message you" with Accept / Decline. */
export function RequestBanner({ name, onAccept, onDecline, busy }: { name: string; onAccept: () => void; onDecline: () => void; busy: boolean }) {
  const { spacing, radius } = useTheme();
  const a = useArea("messages");
  const gutter = usePageGutter();
  return (
    <View style={{ paddingHorizontal: gutter, paddingTop: spacing.sm }}>
      <View
        style={{
          gap: spacing.sm,
          padding: spacing.md,
          borderRadius: radius.xl - 2,
          borderWidth: 1,
          borderColor: alpha(a.color, "55"),
          backgroundColor: alpha(a.color, "14"),
        }}
        accessibilityLiveRegion="polite"
      >
        <AppText variant="cardTitle">{name} wants to message you 💌</AppText>
        <AppText variant="caption" tone="muted">
          You don't follow {name.split(" ")[0]} yet, so this landed in your requests. Accept to move it to your chats — or just reply. Declining deletes the conversation for both of you.
        </AppText>
        <View style={{ flexDirection: "row", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <Button title="Accept" icon="check" color={a.strong} onPress={onAccept} disabled={busy} size="sm" />
          </View>
          <View style={{ flex: 1 }}>
            <Button title="Decline" icon="close" variant="danger" onPress={onDecline} disabled={busy} size="sm" />
          </View>
        </View>
      </View>
    </View>
  );
}

/** Outgoing first contact: explain the request box so silence isn't confusing. */
export function PendingRequestNotice({ name }: { name: string }) {
  const { spacing, radius } = useTheme();
  const gutter = usePageGutter();
  const first = name.split(" ")[0] ?? name;
  return (
    <View style={{ paddingHorizontal: gutter, paddingTop: spacing.sm }}>
      <View
        style={{
          flexDirection: "row",
          gap: spacing.sm,
          alignItems: "center",
          padding: spacing.md,
          borderRadius: radius.lg,
          backgroundColor: alpha(statusColors.warning, "1A"),
        }}
      >
        <AppText style={{ fontSize: 20, lineHeight: 26 }} accessibilityElementsHidden importantForAccessibility="no">
          ⏳
        </AppText>
        <AppText variant="caption" style={{ flex: 1 }}>
          If {first} doesn't follow you, your message waits in their requests until they accept or reply. They won't get a notification.
        </AppText>
      </View>
    </View>
  );
}

/** Blocked either way: no composer. */
export function BlockedNotice() {
  const { colors, spacing, radius } = useTheme();
  const gutter = usePageGutter();
  return (
    <View style={{ paddingHorizontal: gutter, paddingVertical: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
      <View style={{ padding: spacing.md, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.border }}>
        <AppText variant="label" align="center">
          You can't message this member. 🚫
        </AppText>
        <AppText variant="caption" tone="muted" align="center">
          One of you has blocked the other. Earlier messages stay here.
        </AppText>
      </View>
    </View>
  );
}

const OPENERS = ["Hi! 👋", "How are you doing today? 🌤️", "Thanks for sharing your story 💛"] as const;

/** Empty thread: a warm hello and three one-tap openers (Design.md §9). */
export function ThreadOpeners({ name, onPick }: { name: string; onPick: (text: string) => void }) {
  const { spacing, radius } = useTheme();
  const a = useArea("messages");
  return (
    <View style={{ alignItems: "center", gap: spacing.md, paddingVertical: spacing.xxl }}>
      <AppText style={{ fontSize: 40, lineHeight: 48 }} accessibilityElementsHidden importantForAccessibility="no">
        💬
      </AppText>
      <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700" }} align="center">
        Start a kind conversation with {name}
      </AppText>
      <AppText tone="muted" align="center">
        Pick an opener or write your own.
      </AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm }}>
        {OPENERS.map((o) => (
          <Pressable
            key={o}
            onPress={() => onPick(o)}
            accessibilityRole="button"
            accessibilityLabel={`Use opener: ${o}`}
            style={({ pressed }) => ({
              minHeight: 44,
              justifyContent: "center",
              paddingHorizontal: spacing.md,
              borderRadius: radius.pill,
              borderWidth: 1,
              borderColor: alpha(a.color, "55"),
              backgroundColor: alpha(a.color, pressed ? "26" : "12"),
            })}
          >
            <AppText style={{ fontSize: 13, lineHeight: 18, fontWeight: "700", color: a.text }}>{o}</AppText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
