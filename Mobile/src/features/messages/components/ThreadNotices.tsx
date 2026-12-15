import { ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { usePublicProfile } from "@/features/profile";
import { msg, useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, Chip, Icon, IconButton, useBottomSpace, useCardLook, usePageGutter } from "@/ui";
import type { MessagingLive as ML } from "@/types/api-types";
import { BubbleText } from "./MessageBubble";

export interface RequestViewProps {
  userId: string;
  name: string;
  avatar: string | null;
  /** Their messages so far (oldest first). */
  messages: ML.DmMessage[];
  busy: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onBlock: () => void;
}

/** Incoming message request from the designs: big avatar, serif name, who they are, their note, Accept / Decline / Block. */
export function RequestView({ userId, name, avatar, messages, busy, onAccept, onDecline, onBlock }: RequestViewProps) {
  const { colors, spacing, typography } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const bottom = useBottomSpace();
  const gutter = usePageGutter();
  const card = useCardLook();
  const profile = usePublicProfile(userId);
  const p = profile.data;

  const meta = p
    ? [
        t("mobile.messages.memberSince", "Member since {year}", { year: new Date(p.profile.createdAt).getFullYear() }),
        p.profile.location,
        p.followsYou ? t("mobile.messages.followsYou", "Inspired by you") : null,
      ]
        .filter(Boolean)
        .join(" · ")
    : null;
  const theirs = messages.filter((m) => !m.isOwn && !m.deleted);

  return (
    <ScrollView
      contentContainerStyle={{ paddingTop: insets.top + spacing.lg, paddingBottom: bottom + spacing.xl, paddingHorizontal: gutter, gap: spacing.lg }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={{ flexDirection: "row" }}>
        <IconButton
          icon="chevron-left"
          label={t("mobile.messages.goBack", "Go back")}
          tone="glass"
          onPress={() => (router.canGoBack() ? router.back() : router.replace("/messages"))}
        />
      </View>
      <View style={{ alignItems: "center", gap: spacing.xs }}>
        <Avatar uri={avatar} name={name} size={90} />
        <AppText style={[typography.page, { marginTop: spacing.md }]} align="center" accessibilityRole="header">
          {name}
        </AppText>
        {meta ? (
          <AppText tone="muted" align="center" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {meta}
          </AppText>
        ) : null}
      </View>

      {theirs.map((m) => (
        <View key={m.id} style={[card, { paddingHorizontal: spacing.lg, paddingVertical: 14, gap: spacing.sm, borderRadius: 18 }]}>
          {m.imageUrl ? (
            <Image source={mediaUrl(m.imageUrl)} style={{ width: "100%", aspectRatio: 1, borderRadius: 12, backgroundColor: colors.surfaceMuted }} contentFit="cover" />
          ) : null}
          {m.body ? <BubbleText text={m.body} color={colors.text} /> : null}
        </View>
      ))}

      <View style={{ gap: spacing.md, marginTop: spacing.xs }}>
        <Button title={t("mobile.messages.accept", "Accept")} onPress={onAccept} disabled={busy} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
          <View style={{ flexGrow: 1, flexBasis: 130 }}>
            <Button title={t("mobile.messages.decline", "Decline")} variant="secondary" onPress={onDecline} disabled={busy} />
          </View>
          <View style={{ flexGrow: 1, flexBasis: 130 }}>
            <Button title={t("mobile.messages.block", "Block")} variant="danger" onPress={onBlock} disabled={busy} />
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

/** Outgoing first contact: explain the request box so silence isn't confusing. */
export function PendingRequestNotice({ name }: { name: string }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const gutter = usePageGutter();
  const first = name.split(" ")[0] ?? name;
  return (
    <View style={{ paddingHorizontal: gutter, paddingTop: spacing.xs }}>
      <View style={[card, { flexDirection: "row", gap: spacing.md, alignItems: "center", padding: spacing.md, borderRadius: 16 }]}>
        <Icon name="hourglass-top" size={20} color={gold} />
        <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
          {t(
            "mobile.messages.pendingNotice",
            "If {first} isn't inspired by you, your message waits in their requests until they accept or reply. They won't get a notification.",
            { first },
          )}
        </AppText>
      </View>
    </View>
  );
}

/** Blocked either way: no composer. */
export function BlockedNotice() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const insets = useSafeAreaInsets();
  const t = useT();
  const gutter = usePageGutter();
  return (
    <View style={{ paddingHorizontal: gutter, paddingTop: spacing.sm, paddingBottom: Math.max(insets.bottom, spacing.md) }}>
      <View style={[card, { padding: spacing.md, gap: 2, borderRadius: 18 }]}>
        <AppText variant="label" align="center">
          {t("mobile.messages.blockedTitle", "You can't message this member.")}
        </AppText>
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.messages.earlierMessagesStay", "Earlier messages stay here.")}
        </AppText>
      </View>
    </View>
  );
}

/** One-tap openers; the translated text is what goes into the composer. */
const OPENERS = [
  msg("mobile.messages.openerHi", "Hi!"),
  msg("mobile.messages.openerHowAreYou", "How are you doing today?"),
  msg("mobile.messages.openerThanks", "Thanks for sharing your story"),
] as const;

/** Empty thread: a warm hello and three one-tap openers. */
export function ThreadOpeners({ name, onPick }: { name: string; onPick: (text: string) => void }) {
  const { spacing, typography, gold } = useTheme();
  const t = useT();
  return (
    <View style={{ alignItems: "center", gap: spacing.md, paddingVertical: spacing.xxl }}>
      <Icon name="emoji-people" size={34} color={gold} />
      <AppText style={typography.emptyTitle} align="center" accessibilityRole="header">
        {t("mobile.messages.openersTitle", "Start a kind conversation with {name}", { name })}
      </AppText>
      <AppText tone="muted" align="center">
        {t("mobile.messages.openersHint", "Pick an opener or write your own.")}
      </AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: spacing.sm }}>
        {OPENERS.map((m) => t.msg(m)).map((o) => (
          <Chip key={o} label={o} onPress={() => onPick(o)} />
        ))}
      </View>
    </View>
  );
}
