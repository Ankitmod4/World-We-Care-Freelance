/** Live UI badges: the LIVE pill with a pulsing dot (and running time), viewer / recording pills, status pill. */
import { useEffect, useRef, useState } from "react";
import { Animated, Platform, View } from "react-native";
import { msg, useT, type Msg } from "@/lib/i18n";
import { useReducedMotion, useStatusColors, useTheme, type statusColors } from "@/theme";
import { AppText, Icon, StatusPill } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";
import { ownerBadgeKind } from "../api";

/** The designs' live red (pill fills). */
export const LIVE_RED = "#E5344F";

/** "12:04" since `from`, ticking every second. */
function useElapsed(from: string | null | undefined): string | null {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!from) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [from]);
  if (!from) return null;
  const start = new Date(from).getTime();
  if (!Number.isFinite(start)) return null;
  const sec = Math.max(0, Math.floor((now - start) / 1000));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const ss = String(sec % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

/**
 * "● LIVE" pill; the dot pulses (static with Reduce Motion). Red by default
 * (Discover, watching); `glass` = dark see-through pill for photo cards.
 * `since` adds the running time ("LIVE 12:04").
 */
export function LivePill({ small = false, glass = false, since }: { small?: boolean; glass?: boolean; since?: string | null }) {
  const { colors, radius, spacing } = useTheme();
  const t = useT();
  const pulse = useRef(new Animated.Value(1)).current;
  const reduce = useReducedMotion();
  const elapsed = useElapsed(since);

  useEffect(() => {
    if (reduce) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 0.25, duration: 700, useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== "web" }),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(1);
    };
  }, [pulse, reduce]);

  return (
    <View
      accessible
      accessibilityLabel={elapsed ? t("mobile.live.liveForA11y", "Live, {time}", { time: elapsed }) : t("mobile.live.statLiveNow", "Live now")}
      style={{
        flexDirection: "row",
        alignItems: "center",
        alignSelf: "flex-start",
        gap: spacing.xs + spacing.xxs,
        paddingHorizontal: small ? spacing.sm + 2 : spacing.md - 2,
        paddingVertical: small ? 3 : 5,
        borderRadius: radius.pill,
        backgroundColor: glass ? "rgba(20,18,30,0.6)" : LIVE_RED,
      }}
    >
      <Animated.View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: glass ? LIVE_RED : colors.onHero, opacity: pulse }} />
      <AppText style={{ fontSize: small ? 12 : 13, lineHeight: small ? 16 : 17, fontWeight: "700", letterSpacing: 0.4, color: colors.onHero, fontVariant: ["tabular-nums"] }}>
        {elapsed ? `${t("mobile.live.livePill", "LIVE")} ${elapsed}` : t("mobile.live.livePill", "LIVE")}
      </AppText>
    </View>
  );
}

/** Dark see-through pill for use over media (viewers, recording, "Starting soon"). */
export function MediaPill({ icon, label, tint }: { icon?: "visibility" | "fiber-manual-record" | "schedule" | "stop-circle"; label: string; tint?: string }) {
  const { colors, radius, spacing } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={label}
      style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs, paddingHorizontal: spacing.sm + 2, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: "rgba(20,18,30,0.72)" }}
    >
      {icon ? <Icon name={icon} size={13} color={tint ?? colors.onHero} /> : null}
      <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: tint ?? colors.onHero, fontVariant: ["tabular-nums"] }}>{label}</AppText>
    </View>
  );
}

/** "148 watching" */
export function ViewerPill({ count }: { count: number }) {
  const t = useT();
  return <MediaPill label={t("mobile.live.watchingCount", "{count} watching", { count: t.number(count) })} />;
}

export function RecordingPill() {
  const t = useT();
  return <MediaPill icon="fiber-manual-record" label={t("mobile.live.recording", "Recording")} tint="#FF8DA0" />;
}

const STATUS: Record<L.LiveStreamStatus, { label: Msg; tone: keyof typeof statusColors }> = {
  LIVE: { label: msg("mobile.live.live", "Live"), tone: "danger" },
  IDLE: { label: msg("mobile.live.statusReady", "Ready to go live"), tone: "success" },
  ENDED: { label: msg("mobile.live.ended", "Ended"), tone: "neutral" },
};

/** Status chip for "My streams" and the studio: Live / Not started / Ended. */
export function StreamStatusPill({ status }: { status: L.LiveStreamStatus }) {
  const t = useT();
  const { fill } = useStatusColors();
  const s = STATUS[status];
  return <StatusPill label={t.msg(s.label)} color={fill[s.tone]} />;
}

/**
 * "Verified first responder" / "Verified organisation" by a stream owner's
 * name (Cavalry). Nothing when the owner has neither verification.
 * `compact` = the small line on a LiveCard.
 */
export function VerifiedOwnerBadge({ stream, compact = false }: { stream: Pick<L.LiveStreamCard, "ownerVerified">; compact?: boolean }) {
  const { spacing, gold } = useTheme();
  const t = useT();
  const kind = ownerBadgeKind(stream);
  if (!kind) return null;
  const label = kind === "RESPONDER" ? t("mobile.cavalry.verifiedResponder", "Verified first responder") : t("mobile.cavalry.verifiedOrganisation", "Verified organisation");
  const size = compact ? 12.5 : 13.5;
  return (
    <View accessible accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", alignSelf: "flex-start", gap: spacing.xs }}>
      <Icon name="verified" size={compact ? 14 : 16} color={gold} />
      <AppText style={{ fontSize: size, lineHeight: size + 4, fontWeight: "600", color: gold }}>{label}</AppText>
    </View>
  );
}
