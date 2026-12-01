/** Shared by LivePlayer (native, expo-video) and LivePlayer.web (HLS <video>). */
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Icon, type IconName } from "@/ui";

export type LivePhase = "connecting" | "playing" | "offline";

const BASE_MS = 2000;
const MAX_MS = 30000;

/**
 * Connection state with exponential-backoff retry (2 s, 4 s, 8 s… capped at
 * 30 s). `attempt` bumps on every retry — players reload their source when it
 * changes. `fail()` is idempotent while a retry is already scheduled.
 */
export function useLiveRetry(url: string | null) {
  const [phase, setPhase] = useState<LivePhase>("connecting");
  const [attempt, setAttempt] = useState(0);
  const failures = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clear = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  };

  useEffect(() => {
    clear();
    failures.current = 0;
    setPhase("connecting");
    return clear;
  }, [url]);

  const fail = useCallback(() => {
    if (timer.current) return;
    setPhase("offline");
    const delay = Math.min(MAX_MS, BASE_MS * 2 ** failures.current);
    failures.current += 1;
    timer.current = setTimeout(() => {
      timer.current = null;
      setPhase("connecting");
      setAttempt((n) => n + 1);
    }, delay);
  }, []);

  const playing = useCallback(() => {
    clear();
    failures.current = 0;
    setPhase("playing");
  }, []);

  return { phase, attempt, fail, playing };
}

/** "Connecting…" / "Stream offline — retrying" over the video. */
export function LivePhaseOverlay({ phase }: { phase: LivePhase }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  if (phase === "playing") return null;
  const offline = phase === "offline";
  return (
    <View pointerEvents="none" style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>
      <View
        accessible
        accessibilityRole="text"
        accessibilityLiveRegion="polite"
        accessibilityLabel={offline ? t("mobile.live.offlineA11y", "Stream offline, retrying") : t("mobile.live.connectingA11y", "Connecting to the stream")}
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: spacing.md, borderRadius: radius.pill, backgroundColor: colors.scrim }}
      >
        {offline ? <Icon name="wifi-off" size={18} color={colors.onHero} /> : <ActivityIndicator size="small" color={colors.onHero} />}
        <AppText variant="label" style={{ color: colors.onHero }}>
          {offline ? t("mobile.live.offline", "Stream offline — retrying") : t("mobile.live.connecting", "Connecting…")}
        </AppText>
      </View>
    </View>
  );
}

/** 44 pt round control on top of video. */
export function MediaControl({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={4}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: colors.scrim, opacity: pressed ? 0.8 : 1 })}
    >
      <Icon name={icon} size={24} color={colors.onHero} />
    </Pressable>
  );
}
