/** Live UI badges: the red LIVE pill with a pulsing dot, viewer / recording pills, status pill. */
import { useEffect, useRef } from "react";
import { AccessibilityInfo, Animated, Platform, View } from "react-native";
import { msg, useT, type Msg } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Icon, StatusPill } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

/** Red "LIVE" pill; the dot pulses (static with Reduce Motion). */
export function LivePill({ small = false }: { small?: boolean }) {
  const { colors, radius, spacing } = useTheme();
  const t = useT();
  const a = useArea("live");
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let cancelled = false;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (reduce || cancelled) return;
      loop = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 0.25, duration: 700, useNativeDriver: Platform.OS !== "web" }),
          Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== "web" }),
        ]),
      );
      loop.start();
    });
    return () => {
      cancelled = true;
      loop?.stop();
    };
  }, [pulse]);

  return (
    <View
      accessible
      accessibilityLabel={t("mobile.live.statLiveNow", "Live now")}
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: spacing.xs + spacing.xxs,
        paddingHorizontal: small ? spacing.sm : spacing.sm + spacing.xxs,
        paddingVertical: small ? 2 : 4,
        borderRadius: radius.pill,
        backgroundColor: a.strong,
      }}
    >
      <Animated.View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.onHero, opacity: pulse }} />
      <AppText style={{ fontSize: small ? 10.5 : 11.5, lineHeight: 14, fontWeight: "800", letterSpacing: 0.8, color: colors.onHero }}>{t("mobile.live.livePill", "LIVE")}</AppText>
    </View>
  );
}

/** Frosted pill for use over media (viewers, recording, "Starting soon"). */
export function MediaPill({ icon, label, tint }: { icon?: "visibility" | "fiber-manual-record" | "schedule" | "stop-circle"; label: string; tint?: string }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: colors.scrim }}
    >
      {icon ? <Icon name={icon} size={13} color={tint ?? colors.onHero} /> : null}
      <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: tint ?? colors.onHero, fontVariant: ["tabular-nums"] }}>{label}</AppText>
    </View>
  );
}

export function ViewerPill({ count }: { count: number }) {
  const t = useT();
  return <MediaPill icon="visibility" label={t("mobile.live.watchingCount", "{count} watching", { count: t.number(count) })} />;
}

export function RecordingPill() {
  const a = useArea("live");
  const t = useT();
  return <MediaPill icon="fiber-manual-record" label={t("mobile.live.recording", "Recording")} tint={a.color} />;
}

const STATUS: Record<L.LiveStreamStatus, { label: Msg; color: string }> = {
  LIVE: { label: msg("mobile.live.live", "Live"), color: statusColors.danger },
  IDLE: { label: msg("mobile.live.notStarted", "Not started"), color: statusColors.warning },
  ENDED: { label: msg("mobile.live.ended", "Ended"), color: statusColors.neutral },
};

/** Status chip for "My streams" and the studio: Live / Not started / Ended. */
export function StreamStatusPill({ status }: { status: L.LiveStreamStatus }) {
  const t = useT();
  const s = STATUS[status];
  return <StatusPill label={t.msg(s.label)} color={s.color} />;
}
