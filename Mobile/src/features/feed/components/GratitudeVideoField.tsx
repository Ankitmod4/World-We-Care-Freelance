/**
 * One member video for a gratitude entry (feed.md → Uploads → Video upload / status / discard).
 * Pick → check limits (GET /api/user/upload/video) → POST raw body → poll every
 * 1.5 s until READY / FAILED → `onChange(assetId)` only once READY. Remove,
 * cancel and leaving the screen without sharing all DELETE the asset.
 */
import { useEffect, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { Image } from "expo-image";
import { checkVideoLimits, isUploadAborted, pickMemberVideo, uploadMemberVideo, videoApi, waitForMemberVideo } from "@/features/media";
import { errorMessage } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Icon } from "@/ui";
import type { Feed as F } from "@/types/api-types";

type Phase =
  | { kind: "idle" }
  | { kind: "uploading"; name: string; progress: number | null }
  | { kind: "processing"; id: string; status: F.FeedVideoStatusResponse | null }
  | { kind: "ready"; id: string; status: F.FeedVideoStatusResponse }
  | { kind: "failed"; id: string | null; error: string };

export interface GratitudeVideoFieldProps {
  /** Called with the asset id once it's READY, null when removed. */
  onChange: (assetId: string | null) => void;
  /** True while uploading / converting (the composer blocks Share). */
  onBusyChange: (busy: boolean) => void;
  /** True once the entry was shared — the asset then belongs to it and must not be discarded. */
  isCommitted: () => boolean;
  color: string;
  textColor: string;
}

const discard = (id: string) => void videoApi.discard(id).catch(() => undefined);

function converting(t: TFunction, s: number | null) {
  if (!s || s <= 0) return t("mobile.media.converting", "Converting so it plays everywhere");
  return s < 60
    ? t("mobile.media.convertingSec", "Converting so it plays everywhere · about {sec}s left", { sec: s })
    : t("mobile.media.convertingMin", "Converting so it plays everywhere · about {min} min left", { min: Math.ceil(s / 60) });
}

export function GratitudeVideoField({ onChange, onBusyChange, isCommitted, color, textColor }: GratitudeVideoFieldProps) {
  const { colors, spacing, radius } = useTheme();
  const statusText = useStatusColors().text;
  const t = useT();
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const poll = useRef<{ cancelled: boolean } | null>(null);
  const uploadAbort = useRef<AbortController | null>(null);
  const assetId = useRef<string | null>(null);
  const committedRef = useRef(isCommitted);
  const mounted = useRef(true);
  committedRef.current = isCommitted;

  // Leaving without sharing frees the server files; stop polling either way.
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (poll.current) poll.current.cancelled = true;
      uploadAbort.current?.abort();
      if (assetId.current && !committedRef.current()) discard(assetId.current);
    };
  }, []);

  const busy = phase.kind === "uploading" || phase.kind === "processing";
  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

  const reset = () => {
    if (poll.current) poll.current.cancelled = true;
    poll.current = null;
    uploadAbort.current?.abort();
    uploadAbort.current = null;
    if (assetId.current) discard(assetId.current);
    assetId.current = null;
    onChange(null);
    setPhase({ kind: "idle" });
  };

  const choose = async () => {
    const v = await pickMemberVideo().catch(() => null);
    if (!v || !mounted.current) return;
    try {
      const limits = await videoApi.limits();
      const tooBig = checkVideoLimits(v, limits);
      if (tooBig) return setPhase({ kind: "failed", id: null, error: tooBig });
    } catch {
      // Limits are a courtesy check; the server still enforces them.
    }
    setPhase({ kind: "uploading", name: v.name, progress: null });
    const abort = new AbortController();
    uploadAbort.current = abort;
    let id: string;
    try {
      id = await uploadMemberVideo(v, {
        signal: abort.signal,
        onProgress: (f) => {
          if (mounted.current && !abort.signal.aborted) setPhase({ kind: "uploading", name: v.name, progress: f });
        },
      });
    } catch (e) {
      // Cancel resets the field itself; anything else is a real failure.
      if (mounted.current && !isUploadAborted(e)) setPhase({ kind: "failed", id: null, error: errorMessage(e, t("mobile.media.uploadUnfinished", "The upload did not finish. Please try again.")) });
      return;
    } finally {
      if (uploadAbort.current === abort) uploadAbort.current = null;
    }
    assetId.current = id;
    if (!mounted.current) {
      if (!committedRef.current()) discard(id);
      return;
    }
    const signal = { cancelled: false };
    poll.current = signal;
    setPhase({ kind: "processing", id, status: null });
    try {
      const s = await waitForMemberVideo(id, (st) => !signal.cancelled && mounted.current && setPhase({ kind: "processing", id, status: st }), signal);
      if (signal.cancelled || !mounted.current) return;
      if (s.status === "READY") {
        setPhase({ kind: "ready", id, status: s });
        onChange(id);
      } else {
        setPhase({ kind: "failed", id, error: s.error ? t.server(s.error) : t("mobile.media.convertFailed", "Something went wrong while converting that video.") });
      }
    } catch (e) {
      // Cancelled — or the asset is gone (404): show that instead of spinning forever.
      if (!signal.cancelled && mounted.current) setPhase({ kind: "failed", id, error: errorMessage(e) });
    }
  };

  const box = { borderRadius: radius.lg, overflow: "hidden" as const, borderWidth: 1.5, borderColor: alpha(color, "66"), backgroundColor: alpha(color, "0F") };

  if (phase.kind === "idle") {
    return (
      <Pressable
        onPress={() => void choose()}
        accessibilityRole="button"
        accessibilityLabel={t("mobile.media.addVideo", "Add a video")}
        style={({ pressed }) => [box, { borderStyle: "dashed", aspectRatio: 16 / 9, maxHeight: 240, alignItems: "center", justifyContent: "center", gap: spacing.xs, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
      >
        <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(color, "26") }}>
          <Icon name="videocam" size={22} color={textColor} />
        </View>
        <AppText variant="label">{t("mobile.media.addVideo", "Add a video")}</AppText>
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.media.addVideoHint", "We convert it so it plays on every device.")}
        </AppText>
      </Pressable>
    );
  }

  if (phase.kind === "ready") {
    const poster = mediaUrl(phase.status.posterUrl);
    return (
      <View style={{ gap: spacing.xs }}>
        <View style={[box, { borderWidth: 0, aspectRatio: 16 / 9, maxHeight: 260, alignItems: "center", justifyContent: "center" }]}>
          {poster ? <Image source={poster} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" accessibilityLabel={t("mobile.media.videoThumbnail", "Video thumbnail")} /> : null}
          <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: "center", justifyContent: "center", backgroundColor: colors.glassOnMedia }}>
            <Icon name="play-arrow" size={30} color={colors.onHero} />
          </View>
          <View style={{ position: "absolute", top: spacing.sm, left: spacing.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xxs, borderRadius: radius.pill, backgroundColor: colors.surface }}>
            <AppText variant="caption" style={{ color: statusText.success, fontWeight: "700" }}>
              {t("mobile.media.ready", "✓ Ready")}
            </AppText>
          </View>
        </View>
        <Button title={t("mobile.media.removeVideo", "Remove video")} icon="delete-outline" variant="ghost" size="sm" color={colors.danger} onPress={reset} style={{ alignSelf: "flex-end" }} />
      </View>
    );
  }

  if (phase.kind === "failed") {
    return (
      <View style={[box, { padding: spacing.md, gap: spacing.sm, borderColor: alpha(statusColors.danger, "66"), backgroundColor: alpha(statusColors.danger, "0F") }]}>
        <AppText variant="label" style={{ color: statusText.danger, fontWeight: "700" }}>
          {t("mobile.media.videoFailedTitle", "That video didn't work")}
        </AppText>
        <AppText variant="caption">{phase.error}</AppText>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <Button
            title={t("mobile.media.tryAnotherVideo", "Try another video")}
            icon="refresh"
            size="sm"
            color={color}
            onPress={() => {
              reset();
              void choose();
            }}
          />
          <Button title={t("mobile.media.remove", "Remove")} variant="ghost" size="sm" color={colors.textMuted} onPress={reset} />
        </View>
      </View>
    );
  }

  // uploading / processing
  const st = phase.kind === "processing" ? phase.status : null;
  const percent = st ? Math.max(0, Math.min(100, st.percent)) : 0;
  const sent = phase.kind === "uploading" && phase.progress !== null ? Math.round(phase.progress * 100) : null;
  const label = phase.kind === "uploading" ? t("mobile.media.uploadingVideo", "Uploading your video…") : st?.message ? t.server(st.message) : t("mobile.media.waitingSlot", "Waiting for a slot…");
  return (
    <View style={[box, { padding: spacing.md, gap: spacing.sm }]} accessibilityLiveRegion="polite">
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name={phase.kind === "uploading" ? "cloud-upload" : "movie"} size={20} color={textColor} />
        <AppText variant="label" style={{ flex: 1 }} numberOfLines={2}>
          {label}
        </AppText>
        {phase.kind === "processing" || sent !== null ? (
          <AppText variant="caption" style={{ color: textColor, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
            {phase.kind === "processing" ? percent : sent}%
          </AppText>
        ) : null}
      </View>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={label}
        accessibilityValue={phase.kind === "processing" ? { min: 0, max: 100, now: percent } : sent !== null ? { min: 0, max: 100, now: sent } : undefined}
        style={{ height: 8, borderRadius: radius.pill, backgroundColor: alpha(color, "26"), overflow: "hidden" }}
      >
        <View style={{ height: 8, width: phase.kind === "uploading" ? (sent !== null ? `${Math.max(4, sent)}%` : "35%") : `${Math.max(4, percent)}%`, borderRadius: radius.pill, backgroundColor: color }} />
      </View>
      <AppText variant="caption" tone="muted">
        {phase.kind === "uploading" ? t("mobile.media.sendingFile", "Sending {name} — keep the app open.", { name: phase.name }) : converting(t, st?.etaSeconds ?? null)}
      </AppText>
      <Button title={t("mobile.common.cancel", "Cancel")} icon="close" variant="ghost" size="sm" color={colors.textMuted} onPress={reset} style={{ alignSelf: "flex-end" }} />
    </View>
  );
}
