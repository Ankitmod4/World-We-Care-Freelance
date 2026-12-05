/**
 * Browser broadcaster (mirrors the website's broadcast-client.tsx).
 *
 * The camera preview starts immediately; publishing is a deliberate second
 * step: Go live → POST /start (publish ticket) → WHIP publish → poll
 * POST /live (6 × 1.2 s) until MediaMTX sees playable video. Only then is
 * the stream announced as live. Closing the page tears down WHIP + camera.
 */
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, Icon, type IconName } from "@/ui";
import { confirmGoLive, liveApi, NO_VIDEO_MESSAGE } from "../api";
import { canSendH264, capHeight, getLocalMedia, publish, StreamError, type StreamHandle } from "../whip";
import type { WhipBroadcasterProps } from "./broadcaster-types";
import { LivePill, MediaPill, RecordingPill, ViewerPill } from "./LiveBadges";

export type { BroadcasterHandle, WhipBroadcasterProps } from "./broadcaster-types";

type Phase = "opening" | "preview" | "starting" | "live" | "error";

function CircleButton({ icon, label, onPress, pressed, disabled }: { icon: IconName; label: string; onPress: () => void; pressed?: boolean; disabled?: boolean }) {
  const { colors, radius } = useTheme();
  const a = useArea("live");
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!pressed, disabled: !!disabled }}
      style={({ pressed: p }) => ({ width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? a.strong : colors.onHeroSoft, opacity: disabled ? 0.5 : 1, transform: [{ scale: p ? 0.94 : 1 }] })}
    >
      <Icon name={icon} size={22} color={colors.onHero} />
    </Pressable>
  );
}

export function WhipBroadcaster({ stream, viewers, recording, onLive, overlay, ref }: WhipBroadcasterProps) {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("live");
  const t = useT();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaRef = useRef<MediaStream | null>(null);
  const handleRef = useRef<StreamHandle | null>(null);
  const [phase, setPhase] = useState<Phase>("opening");
  const [error, setError] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [h264, setH264] = useState(true);

  const closeWhip = useCallback(async () => {
    await handleRef.current?.close().catch(() => undefined);
    handleRef.current = null;
  }, []);

  const teardown = useCallback(async () => {
    await closeWhip();
    mediaRef.current?.getTracks().forEach((tr) => tr.stop());
    mediaRef.current = null;
  }, [closeWhip]);

  useImperativeHandle(ref, () => ({ stop: teardown }), [teardown]);

  const attach = (el: HTMLVideoElement | null) => {
    videoRef.current = el;
    if (el && mediaRef.current && el.srcObject !== mediaRef.current) el.srcObject = mediaRef.current;
  };

  const openCamera = useCallback(async () => {
    setError(null);
    setPhase("opening");
    try {
      const media = await getLocalMedia();
      mediaRef.current = media;
      if (videoRef.current) videoRef.current.srcObject = media;
      setMicOn(true);
      setCamOn(true);
      setPhase("preview");
    } catch (err) {
      setError(err instanceof StreamError ? err.message : getT()("mobile.live.cameraStartFailed", "Couldn't start your camera."));
      setPhase("error");
    }
  }, []);

  useEffect(() => {
    setH264(canSendH264());
    void openCamera();
    const bye = () => void teardown();
    window.addEventListener("pagehide", bye);
    return () => {
      window.removeEventListener("pagehide", bye);
      void teardown();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once; retrying is a button

  // The stream was ended elsewhere (My streams, admin): stop sending.
  useEffect(() => {
    if (stream.status === "ENDED") void teardown();
  }, [stream.status, teardown]);

  const goLive = async () => {
    const media = mediaRef.current;
    if (!media) {
      await openCamera();
      return;
    }
    setPhase("starting");
    setError(null);
    let ticket;
    try {
      ticket = await liveApi.start(stream.slug);
    } catch (err) {
      setError(errorMessage(err));
      setPhase("preview");
      return;
    }
    try {
      await capHeight(media, ticket.maxHeight);
      handleRef.current = await publish(ticket.publishUrl, ticket.token, media);
    } catch (err) {
      setError(err instanceof StreamError ? err.message : getT()("mobile.live.serverUnreachableShort", "Couldn't reach the streaming server."));
      setPhase("preview");
      return;
    }
    // The WHIP POST succeeding isn't media arriving: confirm with the server first.
    let confirmed: { live: boolean; problem?: string };
    try {
      confirmed = await confirmGoLive(stream.slug);
    } catch (err) {
      confirmed = { live: false, problem: errorMessage(err) };
    }
    if (!confirmed.live) {
      await closeWhip();
      setError(confirmed.problem ? getT().server(confirmed.problem) : getT().msg(NO_VIDEO_MESSAGE));
      setPhase("preview");
      return;
    }
    setPhase("live");
    onLive(ticket);
  };

  const toggleMic = () => {
    const on = !micOn;
    mediaRef.current?.getAudioTracks().forEach((tr) => (tr.enabled = on));
    setMicOn(on);
  };
  const toggleCam = () => {
    const on = !camOn;
    mediaRef.current?.getVideoTracks().forEach((tr) => (tr.enabled = on));
    setCamOn(on);
  };

  const liveNow = phase === "live";
  const resuming = stream.status === "LIVE" && !liveNow;

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: 620, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.text }}>
        <video ref={attach} autoPlay playsInline muted aria-label={t("mobile.live.cameraPreview", "Your camera preview")} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", opacity: camOn ? 1 : 0, background: colors.text }} />

        {!camOn || phase === "opening" || phase === "error" ? (
          <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", gap: spacing.sm }}>
            {phase === "opening" ? (
              <ActivityIndicator color={colors.onHero} />
            ) : (
              <>
                <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: colors.onHeroSoft }}>
                  <AppText style={{ fontSize: 26, lineHeight: 32, fontWeight: "700", color: colors.onHero }}>{stream.title.trim().charAt(0).toUpperCase() || "?"}</AppText>
                </View>
                <AppText variant="caption" style={{ color: colors.onHeroMuted }}>
                  {phase === "error" ? t("mobile.live.cameraUnavailable", "Camera unavailable") : t("mobile.live.cameraIsOff", "Your camera is off")}
                </AppText>
              </>
            )}
          </View>
        ) : null}

        <View pointerEvents="none" style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
          {liveNow ? (
            <>
              <LivePill small />
              <ViewerPill count={viewers ?? 0} />
              {recording ? <RecordingPill /> : null}
            </>
          ) : (
            <MediaPill label={phase === "starting" ? t("mobile.live.connecting", "Connecting…") : t("mobile.live.previewPill", "Preview — nobody can see this yet")} />
          )}
        </View>

        {overlay ? (
          <View pointerEvents="none" style={{ position: "absolute", left: spacing.sm, right: spacing.sm, bottom: 64 }}>
            {overlay}
          </View>
        ) : null}

        <View style={{ position: "absolute", left: 0, right: 0, bottom: spacing.sm, alignItems: "center" }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs + spacing.xxs, padding: spacing.xs + spacing.xxs, borderRadius: radius.pill, backgroundColor: colors.scrim }}>
            <CircleButton icon={micOn ? "mic" : "mic-off"} label={micOn ? t("mobile.live.micMute", "Mute your microphone") : t("mobile.live.micUnmute", "Unmute your microphone")} pressed={!micOn} onPress={toggleMic} disabled={phase === "error" || phase === "opening"} />
            <CircleButton icon={camOn ? "videocam" : "videocam-off"} label={camOn ? t("mobile.live.camOff", "Turn your camera off") : t("mobile.live.camOn", "Turn your camera on")} pressed={!camOn} onPress={toggleCam} disabled={phase === "error" || phase === "opening"} />
            {phase === "error" ? (
              <Pressable onPress={() => void openCamera()} accessibilityRole="button" accessibilityLabel={t("mobile.live.tryCameraAgain", "Try the camera again")} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: colors.onHeroSoft }}>
                <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: colors.onHero }}>{t("mobile.live.tryAgain", "Try again")}</AppText>
              </Pressable>
            ) : !liveNow && stream.status !== "ENDED" ? (
              <Pressable
                onPress={() => void goLive()}
                disabled={phase !== "preview"}
                accessibilityRole="button"
                accessibilityLabel={resuming ? t("mobile.live.reconnectA11y", "Reconnect your camera to the broadcast") : t("mobile.live.goLive", "Go live")}
                accessibilityState={{ disabled: phase !== "preview", busy: phase === "starting" }}
                style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: a.strong, opacity: phase !== "preview" ? 0.7 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}
              >
                {phase === "starting" ? <ActivityIndicator size="small" color={colors.onHero} /> : <Icon name="sensors" size={18} color={colors.onHero} />}
                <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: colors.onHero }}>{phase === "starting" ? t("mobile.live.connecting", "Connecting…") : resuming ? t("mobile.live.reconnect", "Reconnect") : t("mobile.live.goLive", "Go live")}</AppText>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>

      {error ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.dangerSoft }}>
          <Icon name="error-outline" size={18} color={colors.danger} />
          <AppText variant="caption" style={{ flex: 1, color: colors.dangerInk }}>
            {error}
          </AppText>
        </View>
      ) : null}
      {!h264 ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.live.noH264", "This browser can't send H.264 video, so viewers may see a black picture. Chrome, Edge or Safari work best.")}
        </AppText>
      ) : null}
    </View>
  );
}
