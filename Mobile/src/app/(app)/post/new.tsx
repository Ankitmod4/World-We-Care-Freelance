/**
 * Compose a post (feed.md → Feed → Create post; Uploads → Image / Video).
 *  - body: trimmed ≤ 5000; may be empty only with photos or a video
 *  - photos: ≤ 6, each POST /api/user/upload → url
 *  - video: one; limits from GET /api/user/upload/video, raw upload, poll until
 *    READY (videoAssetId is only sent once READY); Remove → DELETE
 *  - anonymous switch, optional country → POST /api/user/posts
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, Switch, TextInput, View, type TextInputInstance, type TextInputSelectionChangeEvent } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CountryPicker, useSession } from "@/features/auth";
import { feedApi } from "@/features/feed";
import { checkVideoLimits, isUploadAborted, pickImage, pickMemberVideo, uploadImage, uploadMemberVideo, videoApi, waitForMemberVideo } from "@/features/media";
import { useAnonymousSwitch } from "@/features/settings";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { getT, msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, statusColors, useArea, useStatusColors, useTheme, useTintedFill } from "@/theme";
import { AppText, Avatar, Button, Card, Emoji, GradientButton, Icon, Page, StickyBar, toast, type IconName } from "@/ui";
import type { Feed } from "@/types/api-types";

const BODY_MAX = 5000;
const MAX_IMAGES = 6;
const HOUR = 60 * 60 * 1000;

interface Photo {
  key: string;
  uri: string;
  /** Set once uploaded. */
  url: string | null;
}

type VideoState =
  | { phase: "idle" }
  | { phase: "uploading"; name: string; progress: number | null }
  | { phase: "processing"; id: string; status: Feed.FeedVideoStatusResponse | null }
  | { phase: "ready"; id: string; status: Feed.FeedVideoStatusResponse }
  | { phase: "failed"; id: string | null; error: string };

const MARKERS: { marker: string; icon: IconName; label: Msg }[] = [
  { marker: "**", icon: "format-bold", label: msg("mobile.post.bold", "Bold") },
  { marker: "*", icon: "format-italic", label: msg("mobile.post.italic", "Italic") },
  { marker: "~~", icon: "strikethrough-s", label: msg("mobile.post.strikethrough", "Strikethrough") },
];

const verifyMessage = (e: unknown) => {
  const t = getT();
  return isApiError(e) && e.status === 403 ? t("mobile.post.verifyForVideo", "Verify your email to upload video.") : errorMessage(e);
};

export default function NewPostScreen() {
  const { colors, spacing, radius, typography } = useTheme();
  const statusText = useStatusColors().text;
  const t = useT();
  const a = useArea("feed");
  const live = useArea("live");
  const qc = useQueryClient();
  const user = useSession((s) => s.user);
  const { attach } = useLocalSearchParams<{ attach?: string }>();

  const [body, setBody] = useState("");
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [forcedSel, setForcedSel] = useState<{ start: number; end: number } | undefined>(undefined);
  const inputRef = useRef<TextInputInstance>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [video, setVideo] = useState<VideoState>({ phase: "idle" });
  const { anonymous: anon, setAnonymous: setAnon, isPending: anonPending } = useAnonymousSwitch();
  const [countryId, setCountryId] = useState("");
  const [sending, setSending] = useState(false);

  const limits = useQuery({ queryKey: ["video", "limits"], queryFn: videoApi.limits, staleTime: HOUR });

  /* video lifecycle: stop polling and free server files if the screen closes */
  const poll = useRef<{ cancelled: boolean }>({ cancelled: false });
  const uploadAbort = useRef<AbortController | null>(null);
  const gen = useRef(0);
  const videoId = useRef<string | null>(null);
  const posted = useRef(false);
  useEffect(
    () => () => {
      poll.current.cancelled = true;
      uploadAbort.current?.abort();
      if (videoId.current && !posted.current) void videoApi.discard(videoId.current).catch(() => undefined);
    },
    [],
  );

  /* validation (mirrors the server) */
  const trimmed = body.trim();
  const uploadingPhotos = photos.some((p) => !p.url);
  const hasMedia = photos.length > 0 || video.phase !== "idle";
  const blocker =
    trimmed.length > BODY_MAX
      ? t.plural("mobile.post.overLimit", trimmed.length - BODY_MAX, { one: "{count} character over the limit", other: "{count} characters over the limit" })
      : !trimmed && !hasMedia
        ? t("mobile.post.needContent", "Write something, or add a photo or video.")
        : uploadingPhotos
          ? t("mobile.post.photosUploading", "Photos are still uploading…")
          : video.phase === "uploading"
            ? t("mobile.post.videoUploading", "Your video is still uploading…")
            : video.phase === "processing"
              ? t("mobile.post.videoProcessing", "Your video is still processing — wait for it to finish.")
              : video.phase === "failed"
                ? t("mobile.post.videoFailedBlocker", "Remove the video that didn't work to continue.")
                : anonPending
                  ? t("mobile.post.loadingSettings", "Loading your settings…")
                  : null;
  const dirty = !!trimmed || hasMedia;

  const disablePrevention = usePreventRemove(dirty && !posted.current, ({ repeat }) => {
    void confirmAction({
      title: t("mobile.post.discardTitle", "Discard this post?"),
      message: t("mobile.post.discardMessage", "Your text, photos and video will be lost."),
      confirmText: t("mobile.post.discard", "Discard"),
      cancelText: t("mobile.post.keepEditing", "Keep editing"),
      destructive: true,
    }).then((ok) => {
      if (ok) repeat();
    });
  });

  /* formatting toolbar: wrap the selection, or insert a pair of markers */
  const format = (marker: string) => {
    const { start, end } = sel;
    const before = body.slice(0, start);
    const mid = body.slice(start, end);
    const after = body.slice(end);
    const next = mid ? `${before}${marker}${mid}${marker}${after}` : `${before}${marker}${marker}${after}`;
    const cursor = mid ? end + marker.length * 2 : start + marker.length;
    setBody(next.slice(0, BODY_MAX));
    setForcedSel({ start: cursor, end: cursor });
    setSel({ start: cursor, end: cursor });
    inputRef.current?.focus();
  };

  const onSelectionChange = (e: TextInputSelectionChangeEvent) => {
    setSel(e.nativeEvent.selection);
    if (forcedSel) setForcedSel(undefined);
  };

  /* photos */
  const addPhoto = useCallback(async () => {
    if (photos.length >= MAX_IMAGES) return toast(t("mobile.post.maxPhotos", "Up to {max} photos per post.", { max: MAX_IMAGES }), "info");
    const picked = await pickImage([4, 3]);
    if (!picked) return;
    const key = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    setPhotos((list) => [...list, { key, uri: picked.uri, url: null }].slice(0, MAX_IMAGES));
    try {
      const url = await uploadImage(picked);
      setPhotos((list) => list.map((p) => (p.key === key ? { ...p, url } : p)));
    } catch (e) {
      setPhotos((list) => list.filter((p) => p.key !== key));
      toast(errorMessage(e), "error");
    }
  }, [photos.length, t]);

  /* video */
  const removeVideo = useCallback(() => {
    gen.current += 1;
    poll.current.cancelled = true;
    uploadAbort.current?.abort();
    uploadAbort.current = null;
    const id = videoId.current;
    videoId.current = null;
    setVideo({ phase: "idle" });
    if (id) void videoApi.discard(id).catch(() => undefined);
  }, []);

  const addVideo = useCallback(async () => {
    if (video.phase !== "idle") return;
    let lim: Feed.FeedVideoLimitsResponse;
    try {
      lim = limits.data ?? (await qc.fetchQuery({ queryKey: ["video", "limits"], queryFn: videoApi.limits, staleTime: HOUR }));
    } catch (e) {
      return toast(verifyMessage(e), "error");
    }
    const picked = await pickMemberVideo();
    if (!picked) return;
    const tooBig = checkVideoLimits(picked, lim);
    if (tooBig) return toast(tooBig, "error");

    const mine = ++gen.current;
    const signal = { cancelled: false };
    poll.current = signal;
    setVideo({ phase: "uploading", name: picked.name, progress: null });
    const abort = new AbortController();
    uploadAbort.current = abort;
    let id: string;
    try {
      id = await uploadMemberVideo(picked, {
        signal: abort.signal,
        onProgress: (f) => {
          if (gen.current === mine) setVideo({ phase: "uploading", name: picked.name, progress: f });
        },
      });
    } catch (e) {
      if (gen.current === mine && !isUploadAborted(e)) setVideo({ phase: "failed", id: null, error: verifyMessage(e) });
      return;
    } finally {
      if (uploadAbort.current === abort) uploadAbort.current = null;
    }
    if (gen.current !== mine) {
      // Removed while the bytes were still going up.
      void videoApi.discard(id).catch(() => undefined);
      return;
    }
    videoId.current = id;
    setVideo({ phase: "processing", id, status: null });
    try {
      const done = await waitForMemberVideo(
        id,
        (s) => {
          if (gen.current === mine && s.status !== "READY" && s.status !== "FAILED") setVideo({ phase: "processing", id, status: s });
        },
        signal,
      );
      if (gen.current !== mine) return;
      if (done.status === "READY") setVideo({ phase: "ready", id, status: done });
      else setVideo({ phase: "failed", id, error: done.error ? t.server(done.error) : t("mobile.post.convertFailed", "Couldn't convert this video. Try another one.") });
    } catch (e) {
      // Cancelled (screen closed or removed) — or the asset is gone (404).
      if (gen.current === mine && !signal.cancelled) setVideo({ phase: "failed", id, error: errorMessage(e) });
    }
  }, [limits.data, qc, video.phase, t]);

  /* "Photo" / "Video" quick buttons on the feed open the picker straight away */
  const pickers = useRef({ addPhoto, addVideo });
  pickers.current = { addPhoto, addVideo };
  useEffect(() => {
    if (attach !== "photo" && attach !== "video") return;
    // Let the modal finish presenting before the system picker opens on top of it.
    const timer = setTimeout(() => void (attach === "photo" ? pickers.current.addPhoto() : pickers.current.addVideo()), 450);
    return () => clearTimeout(timer);
  }, [attach]);

  const submit = async () => {
    if (blocker || sending) return;
    setSending(true);
    try {
      const images = photos.flatMap((p) => (p.url ? [{ url: p.url }] : []));
      await feedApi.create({
        body: trimmed,
        ...(anon ? { isAnonymous: true } : {}),
        ...(images.length ? { images } : {}),
        ...(video.phase === "ready" ? { videoAssetId: video.id } : {}),
        ...(countryId ? { countryId } : {}),
      });
      posted.current = true;
      disablePrevention();
      void qc.invalidateQueries({ queryKey: queryKeys.feed.all });
      void qc.invalidateQueries({ queryKey: queryKeys.profile.myPosts });
      toast(anon ? t("mobile.post.sharedAnonymously", "Shared anonymously") : t("mobile.post.posted", "Posted to the community"), "success");
      router.back();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSending(false);
    }
  };

  const status = blocker ?? (anon ? t("mobile.post.readyAnonymous", "Ready to share anonymously") : t("mobile.post.ready", "Ready to share"));
  const tone = blocker ? (trimmed.length > BODY_MAX || video.phase === "failed" ? "danger" : "muted") : "success";
  const over = trimmed.length > BODY_MAX;

  return (
    <Page
      area="feed"
      title={t("mobile.post.title", "Share a post")}
      subtitle={t("mobile.post.subtitle", "Posts go live right away. Be kind")}
      back
      onBack={() => router.back()}
      footer={
        <StickyBar status={status} statusTone={tone}>
          <GradientButton title={t("mobile.post.share", "Share")} icon="send" loadingTitle={t("mobile.post.sharing", "Sharing…")} loading={sending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
        </StickyBar>
      }
    >
      {/* who it's from */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar uri={user?.avatarUrl} name={user?.displayName} anonymous={anon} size={44} color={a.color} />
        <View style={{ flex: 1 }}>
          <AppText variant="label">{anon ? t("mobile.feed.anonymousMember", "Anonymous member") : user?.displayName ?? t("mobile.post.you", "You")}</AppText>
          <AppText variant="caption" tone="muted">
            {anon ? t("mobile.post.anonHidden", "Your name and photo are hidden on this post.") : t("mobile.post.postingToFeed", "Posting to the community feed")}
          </AppText>
        </View>
      </View>

      {/* text + toolbar */}
      <Card padding={spacing.md} style={{ gap: spacing.sm, borderColor: over ? colors.danger : alpha(a.color, "40") }}>
        <TextInput
          ref={inputRef}
          value={body}
          onChangeText={(v) => setBody(v.slice(0, BODY_MAX + 200))}
          onSelectionChange={onSelectionChange}
          selection={forcedSel}
          multiline
          autoFocus={!attach}
          placeholder={t("mobile.post.placeholder", "What's on your mind? Share a win, a worry or a thank-you…")}
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel={t("mobile.feed.postTextA11y", "Post text")}
          style={[typography.lede, { minHeight: 180, fontStyle: "normal", color: colors.text, textAlignVertical: "top" }]}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }}>
          {MARKERS.map((m) => (
            <Pressable
              key={m.marker}
              onPress={() => format(m.marker)}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.post.formatA11y", "{format}: wrap the selected text", { format: t.msg(m.label) })}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? alpha(a.color, "26") : alpha(a.color, "12") })}
            >
              <Icon name={m.icon} size={22} color={a.text} />
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          <AppText variant="caption" style={{ color: over ? colors.danger : trimmed.length > BODY_MAX * 0.9 ? statusText.warning : colors.textMuted, fontWeight: "600" }} accessibilityLiveRegion="polite">
            {`${t.number(trimmed.length)}/${t.number(BODY_MAX)}`}
          </AppText>
        </View>
      </Card>

      {/* photos */}
      <View style={{ gap: spacing.sm }}>
        <AppText variant="label" tone="muted">
          {t("mobile.post.photosCount", "Photos · {count}/{max}", { count: photos.length, max: MAX_IMAGES })}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {photos.map((p, i) => (
            <View key={p.key} style={{ width: 96, height: 96, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
              <Image source={p.url ? mediaUrl(p.url) : p.uri} style={{ width: "100%", height: "100%" }} contentFit="cover" accessibilityLabel={t("mobile.post.photoN", "Photo {n}", { n: i + 1 })} />
              {!p.url ? (
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: colors.scrim }}>
                  <ActivityIndicator color={colors.onHero} />
                </View>
              ) : null}
              <Pressable
                onPress={() => setPhotos((list) => list.filter((x) => x.key !== p.key))}
                accessibilityRole="button"
                accessibilityLabel={t("mobile.post.removePhotoN", "Remove photo {n}", { n: i + 1 })}
                hitSlop={10}
                style={{ position: "absolute", top: 4, right: 4, width: 28, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center", backgroundColor: colors.glassOnMedia }}
              >
                <Icon name="close" size={16} color={colors.onHero} />
              </Pressable>
            </View>
          ))}
          {photos.length < MAX_IMAGES ? (
            <Pressable
              onPress={() => void addPhoto()}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.post.addPhotoA11y", "Add a photo")}
              style={({ pressed }) => ({
                width: 96,
                height: 96,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderStyle: "dashed",
                borderColor: alpha(a.color, "66"),
                backgroundColor: pressed ? alpha(a.color, "1F") : alpha(a.color, "0F"),
                alignItems: "center",
                justifyContent: "center",
                gap: spacing.xxs,
              })}
            >
              <Icon name="add-photo-alternate" size={26} color={a.text} />
              <AppText variant="caption" style={{ color: a.text, fontWeight: "600" }}>
                {t("mobile.post.addPhoto", "Add photo")}
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* video */}
      <View style={{ gap: spacing.sm }}>
        <AppText variant="label" tone="muted">
          {t("mobile.post.video", "Video")}
        </AppText>
        {video.phase === "idle" ? (
          <Pressable
            onPress={() => void addVideo()}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.media.addVideo", "Add a video")}
            style={({ pressed }) => ({
              flexDirection: "row",
              alignItems: "center",
              gap: spacing.md,
              minHeight: 64,
              padding: spacing.md,
              borderRadius: radius.lg,
              borderWidth: 1.5,
              borderStyle: "dashed",
              borderColor: alpha(live.color, "66"),
              backgroundColor: pressed ? alpha(live.color, "1F") : alpha(live.color, "0F"),
            })}
          >
            <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: alpha(live.color, "26") }}>
              <Icon name="videocam" size={22} color={live.text} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="label">{t("mobile.post.addVideoEmoji", "Add a video")}</AppText>
              <AppText variant="caption" tone="muted">
                {limits.data
                  ? limits.data.maxSeconds
                    ? t("mobile.post.videoLimitsMin", "One video, up to {mb} MB · {min} min", { mb: t.number(limits.data.maxMB), min: Math.round(limits.data.maxSeconds / 60) || 1 })
                    : t("mobile.post.videoLimits", "One video, up to {mb} MB", { mb: t.number(limits.data.maxMB) })
                  : t("mobile.post.oneVideo", "One video per post")}
              </AppText>
            </View>
          </Pressable>
        ) : (
          <VideoPanel video={video} onRemove={removeVideo} />
        )}
      </View>

      {/* options */}
      <Card padding={spacing.md} style={{ gap: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}>
          <Emoji size={22}>🕶️</Emoji>
          <View style={{ flex: 1 }}>
            <AppText variant="label">{t("mobile.post.anonymous", "Post anonymously")}</AppText>
            <AppText variant="caption" tone="muted">
              {t("mobile.post.anonymousHint", "Shows as \"Anonymous member\" with no photo or profile link.")}
            </AppText>
          </View>
          <Switch
            accessibilityRole="switch"
            value={anon}
            onValueChange={setAnon}
            accessibilityLabel={t("mobile.post.anonymous", "Post anonymously")}
            trackColor={{ false: colors.borderStrong, true: a.strong }}
            thumbColor={colors.onHero}
          />
        </View>
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? (
          <Button title={t("mobile.post.noCountry", "No country")} variant="ghost" size="sm" color={colors.textMuted} icon="close" onPress={() => setCountryId("")} />
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.post.countryHint", "Optional — lets people find posts from their country.")}
          </AppText>
        )}
      </Card>
    </Page>
  );
}

function VideoPanel({ video, onRemove }: { video: Exclude<VideoState, { phase: "idle" }>; onRemove: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const statusText = useStatusColors().text;
  const t = useT();
  const live = useArea("live");
  const failed = video.phase === "failed";
  const ready = video.phase === "ready";
  const s = video.phase === "processing" ? video.status : video.phase === "ready" ? video.status : null;
  const percent = ready ? 100 : s ? Math.max(0, Math.min(99, s.percent)) : 0;
  const sent = video.phase === "uploading" && video.progress !== null ? Math.round(video.progress * 100) : null;
  const title = failed
    ? t("mobile.media.videoFailedTitle", "That video didn't work")
    : ready
      ? t("mobile.post.videoReady", "Video ready")
      : video.phase === "uploading"
        ? t("mobile.media.uploadingVideo", "Uploading your video…")
        : s?.message
          ? t.server(s.message)
          : t("mobile.media.waitingSlot", "Waiting for a slot…");
  const eta = s?.etaSeconds
    ? s.etaSeconds < 60
      ? t("mobile.media.aboutSecLeft", "about {sec}s left", { sec: s.etaSeconds })
      : t("mobile.media.aboutMinLeft", "about {min} min left", { min: Math.round(s.etaSeconds / 60) })
    : null;
  const sub = failed
    ? video.error
    : ready
      ? t("mobile.post.videoReadyHint", "It will play on every device.")
      : video.phase === "uploading"
        ? sent !== null
          ? t("mobile.post.uploadedPercent", "{percent}% sent · keep this screen open", { percent: sent })
          : t("mobile.post.keepOpen", "Keep this screen open until it finishes.")
        : [`${t.number(percent)}%`, eta].filter(Boolean).join(" · "); // the stage is already the title (s.message)
  const poster = ready ? mediaUrl(video.status.posterUrl) : undefined;
  const tint = failed ? colors.danger : ready ? statusColors.success : live.color;

  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: alpha(tint, "55"), backgroundColor: tinted(tint, "0F"), padding: spacing.md, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        {poster ? (
          <Image source={poster} style={{ width: 72, height: 54, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted }} contentFit="cover" accessibilityLabel={t("mobile.post.videoPoster", "Video poster")} />
        ) : (
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(tint, "26") }}>
            {failed ? <Icon name="error-outline" size={22} color={colors.danger} /> : ready ? <Icon name="check-circle" size={22} color={statusText.success} /> : <ActivityIndicator color={live.color} />}
          </View>
        )}
        <View style={{ flex: 1 }} accessibilityLiveRegion="polite">
          <AppText variant="label" style={failed ? { color: colors.danger } : undefined}>
            {title}
          </AppText>
          <AppText variant="caption" tone="muted">
            {sub}
          </AppText>
        </View>
      </View>
      {!failed && !ready ? (
        <View
          accessibilityRole="progressbar"
          accessibilityValue={video.phase === "uploading" ? (sent !== null ? { min: 0, max: 100, now: sent } : undefined) : { min: 0, max: 100, now: percent }}
          accessibilityLabel={t("mobile.post.videoProgress", "Video progress")}
          style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceHover, overflow: "hidden" }}
        >
          <View style={{ width: video.phase === "uploading" ? (sent !== null ? `${Math.max(4, sent)}%` : "35%") : `${Math.max(4, percent)}%`, height: "100%", borderRadius: 4, backgroundColor: live.color }} />
        </View>
      ) : null}
      <Button
        title={failed ? t("mobile.post.removeAndRetry", "Remove and try another") : ready ? t("mobile.media.removeVideo", "Remove video") : t("mobile.post.cancelUpload", "Cancel upload")}
        variant="secondary" size="sm" color={failed ? colors.danger : live.color} icon="delete-outline" onPress={onRemove} />
    </View>
  );
}
