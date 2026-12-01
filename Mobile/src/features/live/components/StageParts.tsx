/** Pieces shared by LivePlayer(.web) and the studio stage — kept platform-neutral. */
import { Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Icon, type IconName } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

export interface LivePlayerProps {
  stream: L.LiveStreamCard;
  /** HLS manifest; non-null only while LIVE. */
  watchUrl: string | null;
  viewers?: number;
  /** Player failed (e.g. HLS 404 right after the end) — refetch the stream. */
  onPlaybackError?: () => void;
}

/** Centred message over the art for IDLE / ENDED. */
export function StageNote({ emoji, title, message }: { emoji: string; title: string; message?: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <View style={{ alignItems: "center", gap: spacing.xs, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.lg, backgroundColor: colors.scrim, maxWidth: 420 }}>
      <AppText style={{ fontSize: 26, lineHeight: 32 }}>{emoji}</AppText>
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

/** Big round "Watch" button over media. */
export function WatchButton({ label, onPress, icon = "play-arrow" }: { label: string; onPress: () => void; icon?: IconName }) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("live");
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 48, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: a.strong, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      <Icon name={icon} size={icon === "play-arrow" ? 26 : 20} color={colors.onHero} />
      <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "800", color: colors.onHero }}>{label}</AppText>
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
