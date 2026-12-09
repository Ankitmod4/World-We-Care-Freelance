/** Pieces shared by LivePlayer(.web) and the studio stage — kept platform-neutral. */
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme, useStatusColors } from "@/theme";
import { AppText, Emoji, Icon, StatusPill, type IconName } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

export interface LivePlayerProps {
  stream: L.LiveStreamCard;
  /** HLS manifest; non-null only while LIVE. */
  watchUrl: string | null;
  viewers?: number;
  /** Player failed (e.g. HLS 404 right after the end) — refetch the stream. */
  onPlaybackError?: () => void;
  /** Corner radius; 0 for the full-bleed watching page. */
  rounded?: number;
}

/** Centred message over the art for IDLE / ENDED. */
export function StageNote({ emoji, title, message }: { emoji: string; title: string; message?: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.lg, backgroundColor: colors.scrim, maxWidth: 420 }}>
      <Emoji size="lg">{emoji}</Emoji>
      <AppText variant="cardTitle" align="center" style={{ color: colors.onHero }}>
        {title}
      </AppText>
      {message ? (
        <AppText variant="caption" align="center" style={{ color: colors.onHeroMuted }}>
          {message}
        </AppText>
      ) : null}
    </View>
  );
}

/** "Ready when you are" + the microphone pill (mint "Working" / amber "Muted"), then a muted note. */
export function ReadyRow({ micOn, hasMic, note }: { micOn: boolean; hasMic: boolean; note?: string }) {
  const { spacing } = useTheme();
  const { fill } = useStatusColors();
  const t = useT();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.sm }}>
        <AppText style={{ fontSize: 17, lineHeight: 22, fontWeight: "700", flexShrink: 1 }} accessibilityRole="header">
          {t("mobile.live.readyWhenYouAre", "Ready when you are")}
        </AppText>
        {hasMic ? (
          <StatusPill
            label={micOn ? t("mobile.live.micWorking", "Microphone · Working") : t("mobile.live.micMuted", "Microphone · Muted")}
            color={micOn ? fill.success : fill.warning}
          />
        ) : null}
      </View>
      {note ? (
        <AppText variant="caption" tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
          {note}
        </AppText>
      ) : null}
    </View>
  );
}

/** Big round "Watch" button over media. */
export function WatchButton({ label, onPress, icon = "play-arrow" }: { label: string; onPress: () => void; icon?: IconName }) {
  const { colors, spacing, radius, gradients } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 48, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: gradients.gold[1], transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <Icon name={icon} size={icon === "play-arrow" ? 26 : 20} color={colors.onAccent} />
      <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700", color: colors.onAccent }}>{label}</AppText>
    </Pressable>
  );
}

/** The IDLE / ENDED note over the stage (a component, so it re-renders with the app language). */
export function IdleOrEndedNote({ stream }: { stream: L.LiveStreamCard }) {
  const t = useT();
  return stream.status === "IDLE" ? (
    <StageNote emoji="⏳" title={t("mobile.live.startingSoon", "Starting soon")} message={t("mobile.live.idleNote", "{name} hasn't gone live yet. This page updates by itself.", { name: stream.ownerName })} />
  ) : (
    <StageNote emoji="🎬" title={t("mobile.live.broadcastHasEnded", "This broadcast has ended")} message={t("mobile.live.endedNote", "The chat stays open to read.")} />
  );
}

export function idleOrEndedNote(stream: L.LiveStreamCard) {
  return <IdleOrEndedNote stream={stream} />;
}
