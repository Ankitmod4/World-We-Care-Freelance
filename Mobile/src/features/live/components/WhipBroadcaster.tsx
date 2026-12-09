/**
 * Native (iOS/Android) broadcaster — the twin of WhipBroadcaster.web.tsx,
 * built on react-native-webrtc (needs a development/store build; Expo Go
 * has no WebRTC module, so it shows a friendly note instead of crashing).
 *
 * Flow: explain + ask for camera/mic → front-camera preview (720p@30) →
 * Go live → POST /start (publish ticket) → WHIP publish (whip-native.ts) →
 * poll POST /live (6 × 1.2 s) until MediaMTX sees playable video. If the
 * peer connection fails while live, WHIP is torn down and Reconnect starts
 * the same flow again (/start re-mints the token and resumes the stream).
 * Leaving the screen sends the WHIP DELETE and stops the camera.
 */
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, AppState, Linking, Pressable, useWindowDimensions, View } from "react-native";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import { errorMessage } from "@/lib/api";
import { getT, msg, useT } from "@/lib/i18n";
import { openOnWeb } from "@/lib/utils/web-path";
import { useTheme } from "@/theme";
import { AppText, Button, Icon, type IconName } from "@/ui";
import { broadcastWebPath, confirmGoLive, liveApi, NO_VIDEO_MESSAGE } from "../api";
import { StreamError } from "../whip";
import {
  getNativeMedia,
  loadWebRTC,
  publishNative,
  queryAvPermissions,
  requestAvPermissions,
  stopMedia,
  switchFacing,
  capHeight,
  type Facing,
  type NativeMediaStream,
  type NativeStreamHandle,
  type PeerState,
} from "../whip-native";
import type { WhipBroadcasterProps } from "./broadcaster-types";
import { LivePill, MediaPill, RecordingPill, ViewerPill } from "./LiveBadges";
import { ReadyRow, StageNote } from "./StageParts";

export type { BroadcasterHandle, WhipBroadcasterProps } from "./broadcaster-types";

type Phase = "checking" | "permission" | "blocked" | "opening" | "preview" | "starting" | "live" | "error";

/** How long a "disconnected" peer may stay that way before we call it dropped. */
const DISCONNECT_GRACE_MS = 8000;
const DROPPED_MESSAGE = msg("mobile.live.connectionDropped", "Your connection to the streaming server dropped. Check your signal, then tap Reconnect.");

function CircleButton({ icon, label, onPress, pressed, disabled }: { icon: IconName; label: string; onPress: () => void; pressed?: boolean; disabled?: boolean }) {
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: !!pressed, disabled: !!disabled }}
      hitSlop={4}
      style={({ pressed: p }) => ({ width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? colors.danger : colors.onHeroSoft, opacity: disabled ? 0.5 : 1, transform: [{ scale: p ? 0.94 : 1 }] })}
    >
      <Icon name={icon} size={22} color={colors.onHero} />
    </Pressable>
  );
}

function PillButton({ label, a11y, icon, onPress, busy, disabled, strong }: { label: string; a11y: string; icon?: IconName; onPress: () => void; busy?: boolean; disabled?: boolean; strong?: boolean }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: !!disabled, busy: !!busy }}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.lg, borderRadius: radius.pill, backgroundColor: strong ? colors.brand : colors.onHeroSoft, opacity: disabled ? 0.7 : 1, transform: [{ scale: pressed ? 0.97 : 1 }] })}
    >
      {busy ? <ActivityIndicator size="small" color={colors.onHero} /> : icon ? <Icon name={icon} size={18} color={colors.onHero} /> : null}
      <AppText style={{ fontSize: 14, lineHeight: 18, fontWeight: "700", color: colors.onHero }}>{label}</AppText>
    </Pressable>
  );
}

/** Expo Go (or any build without react-native-webrtc): explain instead of crashing. */
function NeedsAppBuild({ stream }: Pick<WhipBroadcasterProps, "stream">) {
  const { colors, spacing, radius } = useTheme();
  const { height } = useWindowDimensions();
  const t = useT();
  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ height: Math.round(height * 0.32), borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.text, alignItems: "center", justifyContent: "center", padding: spacing.md }}>
        <StageNote
          emoji="📱"
          title={t("mobile.live.needsAppBuild", "Going live needs the World We Care app build (not Expo Go)")}
          message={t("mobile.live.needsAppBuildHint", "Everything else in the studio — recording, viewers, chat and End — works here.")}
        />
      </View>
      {stream.status !== "ENDED" ? (
        <View style={{ alignItems: "flex-start" }}>
          <Pressable
            onPress={() => openOnWeb(broadcastWebPath(stream.slug))}
            accessibilityRole="link"
            accessibilityLabel={t("mobile.live.openBroadcasterWebA11y", "Open the broadcaster on the website instead")}
            style={{ minHeight: 44, justifyContent: "center" }}
          >
            <AppText variant="label" style={{ color: colors.textMuted, textDecorationLine: "underline" }}>
              {t("mobile.live.openBroadcasterWeb", "Or open the broadcaster on the website")}
            </AppText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export function WhipBroadcaster(props: WhipBroadcasterProps) {
  const rtc = loadWebRTC();
  if (!rtc) return <NeedsAppBuild stream={props.stream} />;
  return <NativeStage {...props} />;
}

function NativeStage({ stream, viewers, recording, onLive, overlay, note, ref }: WhipBroadcasterProps) {
  const rtc = loadWebRTC();
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const { height: windowHeight } = useWindowDimensions();
  const mediaRef = useRef<NativeMediaStream | null>(null);
  const handleRef = useRef<NativeStreamHandle | null>(null);
  const dropTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(true);
  const [phase, setPhase] = useState<Phase>("checking");
  const [error, setError] = useState<string | null>(null);
  const [streamUrl, setStreamUrl] = useState<string | null>(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [facing, setFacing] = useState<Facing>("user");
  const [flipping, setFlipping] = useState(false);

  const clearDropTimer = () => {
    if (dropTimer.current) clearTimeout(dropTimer.current);
    dropTimer.current = null;
  };

  const closeWhip = useCallback(async () => {
    clearDropTimer();
    const h = handleRef.current;
    handleRef.current = null;
    await h?.close().catch(() => undefined);
  }, []);

  const teardown = useCallback(async () => {
    await closeWhip();
    stopMedia(mediaRef.current);
    mediaRef.current = null;
    if (mounted.current) setStreamUrl(null);
  }, [closeWhip]);

  useImperativeHandle(ref, () => ({ stop: teardown }), [teardown]);

  const openCamera = useCallback(async () => {
    if (!rtc) return;
    setError(null);
    setPhase("opening");
    try {
      stopMedia(mediaRef.current);
      const media = await getNativeMedia(rtc, "user");
      if (!mounted.current) {
        stopMedia(media);
        return;
      }
      mediaRef.current = media;
      setStreamUrl(media.toURL());
      setFacing("user");
      setMicOn(true);
      setCamOn(true);
      setPhase("preview");
    } catch (err) {
      if (!mounted.current) return;
      setError(err instanceof StreamError ? err.message : getT()("mobile.live.cameraStartFailed", "Couldn't start your camera."));
      setPhase("error");
    }
  }, [rtc]);

  /** Permission gate: granted → camera; never asked → explain first; refused → Settings. */
  const checkPermissions = useCallback(async () => {
    if (!rtc) return;
    const state = await queryAvPermissions(rtc);
    if (!mounted.current) return;
    if (state === "granted") void openCamera();
    else setPhase(state === "denied" ? "blocked" : "permission");
  }, [rtc, openCamera]);

  const askPermissions = async () => {
    if (!rtc) return;
    setPhase("checking");
    const ok = await requestAvPermissions(rtc);
    if (!mounted.current) return;
    if (ok) void openCamera();
    else setPhase("blocked");
  };

  useEffect(() => {
    mounted.current = true;
    if (stream.status !== "ENDED") void checkPermissions();
    return () => {
      mounted.current = false;
      void teardown();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- once; retrying is a button

  // Back from Settings: re-check so the preview starts without another tap.
  useEffect(() => {
    if (phase !== "blocked") return;
    const sub = AppState.addEventListener("change", (s) => {
      if (s === "active") void checkPermissions();
    });
    return () => sub.remove();
  }, [phase, checkPermissions]);

  // The stream was ended elsewhere (My streams, admin): stop sending.
  useEffect(() => {
    if (stream.status === "ENDED") void teardown();
  }, [stream.status, teardown]);

  const onPeerState = useCallback(
    (s: PeerState) => {
      if (!mounted.current) return;
      if (s === "connected") {
        clearDropTimer();
        return;
      }
      const dropped = () => {
        if (!mounted.current || !handleRef.current) return;
        void closeWhip();
        setError(getT().msg(DROPPED_MESSAGE));
        setPhase((p) => (p === "live" || p === "starting" ? "preview" : p));
      };
      if (s === "failed") dropped();
      else if (s === "disconnected" && !dropTimer.current) dropTimer.current = setTimeout(dropped, DISCONNECT_GRACE_MS);
    },
    [closeWhip],
  );

  const goLive = async () => {
    if (!rtc) return;
    const media = mediaRef.current;
    if (!media) {
      await openCamera();
      return;
    }
    setPhase("starting");
    setError(null);
    await closeWhip(); // a stale session from a dropped attempt
    let ticket;
    try {
      ticket = await liveApi.start(stream.slug);
    } catch (err) {
      if (!mounted.current) return;
      setError(errorMessage(err));
      setPhase("preview");
      return;
    }
    try {
      await capHeight(media, facing, ticket.maxHeight);
      const handle = await publishNative(rtc, ticket.publishUrl, ticket.token, media, onPeerState);
      if (!mounted.current) {
        await handle.close();
        return;
      }
      handleRef.current = handle;
    } catch (err) {
      if (!mounted.current) return;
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
    if (!mounted.current) return;
    if (!confirmed.live) {
      await closeWhip();
      setError(confirmed.problem ? getT().server(confirmed.problem) : getT().msg(NO_VIDEO_MESSAGE));
      setPhase("preview");
      return;
    }
    if (!handleRef.current) {
      // Dropped while confirming; the error is already showing.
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
  const flip = async () => {
    const media = mediaRef.current;
    if (!media || flipping) return;
    const next: Facing = facing === "user" ? "environment" : "user";
    setFlipping(true);
    try {
      await switchFacing(media, next);
      setFacing(next);
    } catch {
      setError(getT()("mobile.live.switchCameraFailed", "Couldn't switch cameras on this device."));
    } finally {
      if (mounted.current) setFlipping(false);
    }
  };

  const liveNow = phase === "live";
  // Keep the screen on while the camera is open (preview or live).
  const cameraOn = phase === "preview" || phase === "starting" || phase === "live";
  useEffect(() => {
    if (!cameraOn) return;
    const tag = "wwc-broadcast";
    void activateKeepAwakeAsync(tag).catch(() => undefined);
    return () => {
      void deactivateKeepAwake(tag);
    };
  }, [cameraOn]);
  const resuming = stream.status === "LIVE" && !liveNow;
  const dropped = error === t.msg(DROPPED_MESSAGE);
  const hasCamera = phase === "preview" || phase === "starting" || phase === "live";
  const stageHeight = Math.round(windowHeight * 0.42);
  const RTCView = rtc?.RTCView;

  let cover: ReactNode = null;
  if (phase === "checking" || phase === "opening") {
    cover = <ActivityIndicator color={colors.onHero} accessibilityLabel={phase === "opening" ? t("mobile.live.startingCamera", "Starting your camera") : t("mobile.live.checkingPermissions", "Checking permissions")} />;
  } else if (phase === "permission") {
    cover = (
      <View style={{ alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg }}>
        <StageNote
          emoji="🎥"
          title={t("mobile.live.permissionTitle", "Let's set up your camera")}
          message={t("mobile.live.permissionMessage", "To go live, World We Care needs your camera and microphone. Nothing is shared until you tap Go live.")}
        />
        <PillButton label={t("mobile.live.allowCamMic", "Allow camera & microphone")} a11y={t("mobile.live.allowCamMicA11y", "Allow camera and microphone")} icon="videocam" strong onPress={() => void askPermissions()} />
      </View>
    );
  } else if (phase === "blocked") {
    cover = (
      <View style={{ alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.lg }}>
        <StageNote
          emoji="🔒"
          title={t("mobile.live.blockedTitle", "Camera or microphone is turned off")}
          message={t("mobile.live.blockedMessage", "Turn on Camera and Microphone for World We Care in Settings, then come back here.")}
        />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap", justifyContent: "center" }}>
          <PillButton label={t("mobile.live.openSettings", "Open Settings")} a11y={t("mobile.live.openSettingsA11y", "Open Settings to allow camera and microphone")} icon="settings" strong onPress={() => void Linking.openSettings()} />
          <PillButton label={t("mobile.live.checkAgain", "Check again")} a11y={t("mobile.live.checkAgainA11y", "Check camera and microphone permission again")} icon="refresh" onPress={() => void checkPermissions()} />
        </View>
      </View>
    );
  } else if (phase === "error") {
    cover = <StageNote emoji="📷" title={t("mobile.live.cameraUnavailable", "Camera unavailable")} />;
  } else if (!camOn) {
    cover = (
      <View style={{ alignItems: "center", gap: spacing.sm }}>
        <View style={{ width: 72, height: 72, borderRadius: 36, alignItems: "center", justifyContent: "center", backgroundColor: colors.onHeroSoft }}>
          <AppText style={{ fontSize: 26, lineHeight: 32, fontWeight: "700", color: colors.onHero }}>{stream.title.trim().charAt(0).toUpperCase() || "?"}</AppText>
        </View>
        <AppText variant="caption" style={{ color: colors.onHeroMuted }}>
          {t("mobile.live.cameraIsOff", "Your camera is off")}
        </AppText>
      </View>
    );
  }

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ width: "100%", height: stageHeight, borderRadius: radius.card, overflow: "hidden", backgroundColor: "#0b0a14" }}>
        {RTCView && streamUrl && hasCamera ? (
          <RTCView
            streamURL={streamUrl}
            mirror={facing === "user"}
            objectFit="cover"
            zOrder={0}
            accessible
            accessibilityLabel={t("mobile.live.cameraPreview", "Your camera preview")}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, opacity: camOn ? 1 : 0 }}
          />
        ) : null}

        {cover ? <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center" }}>{cover}</View> : null}

        {hasCamera ? (
          <View pointerEvents="none" style={{ position: "absolute", top: spacing.sm, left: spacing.sm, right: spacing.sm, flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
            {liveNow ? (
              <>
                <LivePill small since={stream.startedAt} />
                <ViewerPill count={viewers ?? 0} />
                {recording ? <RecordingPill /> : null}
              </>
            ) : (
              <MediaPill label={phase === "starting" ? t("mobile.live.connecting", "Connecting…") : t("mobile.live.previewPill", "Preview — nobody can see this yet")} />
            )}
          </View>
        ) : null}

        {overlay && liveNow ? (
          <View pointerEvents="none" style={{ position: "absolute", left: spacing.sm, right: spacing.sm, bottom: 64 }}>
            {overlay}
          </View>
        ) : null}

        {hasCamera ? (
          <View style={{ position: "absolute", left: 0, right: 0, bottom: spacing.sm, alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs + spacing.xxs, padding: spacing.xs + spacing.xxs, borderRadius: radius.pill, backgroundColor: "rgba(20,18,30,0.6)" }}>
              <CircleButton icon={micOn ? "mic" : "mic-off"} label={micOn ? t("mobile.live.micMute", "Mute your microphone") : t("mobile.live.micUnmute", "Unmute your microphone")} pressed={!micOn} onPress={toggleMic} />
              <CircleButton icon={camOn ? "videocam" : "videocam-off"} label={camOn ? t("mobile.live.camOff", "Turn your camera off") : t("mobile.live.camOn", "Turn your camera on")} pressed={!camOn} onPress={toggleCam} />
              <CircleButton icon="cameraswitch" label={facing === "user" ? t("mobile.live.switchToBack", "Switch to the back camera") : t("mobile.live.switchToFront", "Switch to the front camera")} onPress={() => void flip()} disabled={flipping || !camOn} />
            </View>
          </View>
        ) : null}
      </View>

      {!liveNow && stream.status !== "ENDED" && (hasCamera || phase === "error") ? (
        <View style={{ gap: spacing.md }}>
          {phase === "error" ? (note ? <AppText variant="caption" tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>{note}</AppText> : null) : <ReadyRow micOn={micOn} hasMic={hasCamera} note={note} />}
          {phase === "error" ? (
            <Button title={t("mobile.live.tryAgain", "Try again")} variant="secondary" icon="refresh" onPress={() => void openCamera()} accessibilityLabel={t("mobile.live.tryCameraAgain", "Try the camera again")} />
          ) : (
            <Button
              title={resuming || dropped ? t("mobile.live.reconnect", "Reconnect") : t("mobile.live.goLive", "Go live")}
              icon="videocam"
              loading={phase === "starting"}
              loadingTitle={t("mobile.live.connecting", "Connecting…")}
              disabled={phase !== "preview"}
              onPress={() => void goLive()}
              accessibilityLabel={resuming || dropped ? t("mobile.live.reconnectA11y", "Reconnect your camera to the broadcast") : t("mobile.live.goLive", "Go live")}
            />
          )}
        </View>
      ) : null}

      {error ? (
        <View accessibilityRole="alert" accessibilityLiveRegion="assertive" style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.dangerSoft }}>
          <Icon name="error-outline" size={18} color={colors.danger} />
          <AppText variant="caption" style={{ flex: 1, color: colors.dangerInk }}>
            {error}
          </AppText>
        </View>
      ) : null}
      {phase === "live" ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.live.keepScreenOpen", "Keep this screen open while you're live — leaving it stops your camera.")}
        </AppText>
      ) : null}
    </View>
  );
}
