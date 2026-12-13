/**
 * Compose a post (feed.md → Feed → Create post; Uploads → Image / Video).
 *  - body: trimmed ≤ 5000; may be empty only with photos or a video
 *  - photos: ≤ 6, each POST /api/user/upload → url
 *  - video: one; limits from GET /api/user/upload/video, raw upload, poll until
 *    READY (videoAssetId is only sent once READY); Remove → DELETE
 *  - name / Anonymous chips, optional feeling (written as the first line,
 *    see features/feed/feelings), optional country → POST /api/user/posts
 * Laid out like the "New post" design: ✕, "Post as {name}", the text card,
 * Photo / Video / Feeling chips, then the gold Post button.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Pressable, TextInput, View, type TextInputInstance, type TextInputSelectionChangeEvent } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CountryPicker, useSession } from "@/features/auth";
import { feedApi } from "@/features/feed";
import { FEELINGS, feelingOf, joinFeeling } from "@/features/feed/feelings";
import { countryLabel } from "@/features/places/format";
import { checkVideoLimits, isUploadAborted, pickImage, pickMemberVideo, uploadImage, uploadMemberVideo, videoApi, waitForMemberVideo } from "@/features/media";
import { useAnonymousSwitch } from "@/features/settings";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { getT, msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, fonts, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, Chip, ContentWarningField, Icon, Page, toast, useCardLook, type IconName } from "@/ui";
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
  const { colors, spacing, radius, scheme } = useTheme();
  const card = useCardLook();
  const statusText = useStatusColors().text;
  const t = useT();
  const qc = useQueryClient();
  const user = useSession((s) => s.user);
  const { attach, feeling: feelingParam } = useLocalSearchParams<{ attach?: string; feeling?: string }>();
  const [feeling, setFeeling] = useState<string | null>(() => (feelingOf(feelingParam) ? (feelingParam ?? null) : null));
  const [feelingsOpen, setFeelingsOpen] = useState(false);

  const [body, setBody] = useState("");
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [forcedSel, setForcedSel] = useState<{ start: number; end: number } | undefined>(undefined);
  const inputRef = useRef<TextInputInstance>(null);
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [video, setVideo] = useState<VideoState>({ phase: "idle" });
  const { anonymous: anon, setAnonymous: setAnon, isPending: anonPending } = useAnonymousSwitch();
  const [countryId, setCountryId] = useState("");
  const [sensitive, setSensitive] = useState(false);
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
      : !trimmed && !hasMedia && !feeling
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
        body: joinFeeling(feeling, trimmed),
        ...(anon ? { isAnonymous: true } : {}),
        ...(images.length ? { images } : {}),
        ...(video.phase === "ready" ? { videoAssetId: video.id } : {}),
        ...(countryId ? { countryId } : {}),
        ...(sensitive ? { sensitive: true } : {}),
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

  const statusLine = blocker && (dirty || trimmed.length > BODY_MAX) ? blocker : null;
  const over = trimmed.length > BODY_MAX;
  const firstName = (user?.displayName ?? "").trim().split(/\s+/)[0] || t("mobile.post.you", "You");
  const dark = scheme === "dark";
  const chosenFeeling = feelingOf(feeling);

  return (
    <Page area="feed" title={t("mobile.post.newTitle", "New post")} close back onBack={() => router.back()}>
      {/* who it's from */}
      <View style={{ gap: spacing.md + 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Avatar uri={user?.avatarUrl} name={user?.displayName} anonymous={anon} size={44} />
          <View style={{ flex: 1 }}>
            <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
              {anon ? t("mobile.post.postAsAnonymous", "Post anonymously") : t("mobile.post.postAs", "Post as {name}", { name: firstName })}
            </AppText>
            <AppText variant="caption" tone="muted">
              {anon ? t("mobile.post.anonHidden", "Your name and photo are hidden on this post.") : t("mobile.post.shownWithName", "Shown with your name and photo.")}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="radiogroup">
          <Chip label={firstName} active={!anon} onPress={() => setAnon(false)} disabled={anonPending} />
          <Chip label={t("mobile.post.anonymousChip", "Anonymous")} active={anon} onPress={() => setAnon(true)} disabled={anonPending} />
          <CountryPicker
            value={countryId}
            onChange={setCountryId}
            renderTrigger={({ open, selected }) => (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
                <Chip label={selected ? countryLabel(selected, t.locale) : t("mobile.post.countryChip", "Country")} emoji={selected?.emojiFlag ?? "📍"} highlight active={!!selected} onPress={open} />
                {selected ? (
                  <Pressable
                    onPress={() => setCountryId("")}
                    accessibilityRole="button"
                    accessibilityLabel={t("mobile.post.noCountry", "No country")}
                    hitSlop={8}
                    style={{ width: 28, height: 36, alignItems: "center", justifyContent: "center" }}
                  >
                    <Icon name="close" size={16} color={colors.textMuted} />
                  </Pressable>
                ) : null}
              </View>
            )}
          />
        </View>
      </View>

      {/* text */}
      <View style={{ ...card, padding: spacing.lg - 2, paddingBottom: spacing.sm, gap: spacing.xs, ...(over ? { borderColor: colors.danger } : null) }}>
        <TextInput
          ref={inputRef}
          value={body}
          onChangeText={(v) => setBody(v.slice(0, BODY_MAX + 200))}
          onSelectionChange={onSelectionChange}
          selection={forcedSel}
          multiline
          autoFocus={!attach}
          placeholder={t("mobile.post.placeholder2", "What's on your mind? Share a win, a worry or a thank-you.")}
          placeholderTextColor={colors.textMuted}
          accessibilityLabel={t("mobile.feed.postTextA11y", "Post text")}
          style={{ minHeight: 120, fontFamily: fonts.regular, fontSize: 15.5, lineHeight: 20, color: colors.text, textAlignVertical: "top", paddingTop: 2 }}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xxs }}>
          {MARKERS.map((m) => (
            <Pressable
              key={m.marker}
              onPress={() => format(m.marker)}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.post.formatA11y", "{format}: wrap the selected text", { format: t.msg(m.label) })}
              hitSlop={6}
              style={({ pressed }) => ({ width: 34, height: 34, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? (dark ? "rgba(255,255,255,0.08)" : colors.surfaceHover) : "transparent" })}
            >
              <Icon name={m.icon} size={18} color={colors.textMuted} />
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          <AppText variant="caption" style={{ color: over ? colors.danger : trimmed.length > BODY_MAX * 0.9 ? statusText.warning : colors.textSubtle, fontWeight: "500" }} accessibilityLiveRegion="polite">
            {`${t.number(trimmed.length)}/${t.number(BODY_MAX)}`}
          </AppText>
        </View>
      </View>

      {/* attach: photo, video, feeling */}
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm + 2 }}>
          <AttachChip icon="photo" label={photos.length ? t("mobile.post.photoCount", "Photo {count}/{max}", { count: photos.length, max: MAX_IMAGES }) : t("mobile.feed.quickPhoto", "Photo")} onPress={() => void addPhoto()} disabled={photos.length >= MAX_IMAGES} />
          <AttachChip icon="videocam" label={t("mobile.feed.quickVideo", "Video")} onPress={() => void addVideo()} disabled={video.phase !== "idle"} />
          <Chip
            label={chosenFeeling ? t("mobile.post.feelingChosen", "Feeling {feeling}", { feeling: t.msg(chosenFeeling.label) }) : t("mobile.feed.quickFeeling", "Feeling")}
            active={!!chosenFeeling || feelingsOpen}
            onPress={() => setFeelingsOpen((o) => !o)}
          />
        </View>
        {feelingsOpen ? (
          <View style={{ gap: spacing.sm }}>
            <AppText variant="caption" tone="muted">
              {t("mobile.post.howFeeling", "How are you feeling?")}
            </AppText>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="radiogroup">
              {FEELINGS.map((f) => (
                <Chip
                  key={f.key}
                  label={t.msg(f.label)}
                  active={feeling === f.key}
                  highlight
                  onPress={() => {
                    setFeeling(feeling === f.key ? null : f.key);
                    setFeelingsOpen(false);
                  }}
                />
              ))}
            </View>
          </View>
        ) : null}

        {photos.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {photos.map((p, i) => (
              <View key={p.key} style={{ width: 96, height: 96, borderRadius: radius.lg, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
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
          </View>
        ) : null}

        {video.phase !== "idle" ? (
          <VideoPanel video={video} onRemove={removeVideo} />
        ) : limits.data ? (
          <AppText variant="caption" tone="muted">
            {limits.data.maxSeconds
              ? t("mobile.post.videoLimitsMin2", "Up to {max} photos, or one video up to {mb} MB · {min} min.", { max: MAX_IMAGES, mb: t.number(limits.data.maxMB), min: Math.round(limits.data.maxSeconds / 60) || 1 })
              : t("mobile.post.videoLimits2", "Up to {max} photos, or one video up to {mb} MB.", { max: MAX_IMAGES, mb: t.number(limits.data.maxMB) })}
          </AppText>
        ) : null}
      </View>

      <ContentWarningField value={sensitive} onChange={setSensitive} />

      <View style={{ gap: spacing.sm }}>
        <Button title={t("mobile.post.post", "Post")} loadingTitle={t("mobile.post.posting", "Posting…")} loading={sending} disabled={!!blocker} onPress={() => void submit()} />
        {statusLine ? (
          <AppText variant="caption" align="center" style={{ color: over || video.phase === "failed" ? colors.danger : colors.textMuted }} accessibilityLiveRegion="polite">
            {statusLine}
          </AppText>
        ) : null}
      </View>
    </Page>
  );
}

/** Glass chip with a leading icon (Photo, Video). */
function AttachChip({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled?: boolean }) {
  const { colors, spacing, radius, scheme, motion } = useTheme();
  const dark = scheme === "dark";
  const fg = dark ? "#b9b5d6" : colors.textMuted;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      hitSlop={{ top: 4, bottom: 4 }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.xs + 2,
        minHeight: 36,
        paddingHorizontal: spacing.md + 2,
        borderRadius: radius.pill,
        borderWidth: 1,
        borderColor: dark ? "rgba(255,255,255,0.1)" : colors.border,
        backgroundColor: dark ? "rgba(255,255,255,0.05)" : colors.surface,
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.pill : 1 }],
      })}
    >
      <Icon name={icon} size={17} color={fg} />
      <AppText style={{ fontSize: 14, lineHeight: 19, color: fg }}>{label}</AppText>
    </Pressable>
  );
}

function VideoPanel({ video, onRemove }: { video: Exclude<VideoState, { phase: "idle" }>; onRemove: () => void }) {
  const { colors, spacing, radius, gold } = useTheme();
  const card = useCardLook();
  const statusText = useStatusColors().text;
  const t = useT();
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
  const tint = failed ? colors.danger : ready ? statusColors.success : gold;

  return (
    <View style={{ ...card, ...(failed ? { borderColor: alpha(colors.danger, "66") } : null), padding: spacing.md, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        {poster ? (
          <Image source={poster} style={{ width: 72, height: 54, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted }} contentFit="cover" accessibilityLabel={t("mobile.post.videoPoster", "Video poster")} />
        ) : (
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(tint, "26") }}>
            {failed ? <Icon name="error-outline" size={22} color={colors.danger} /> : ready ? <Icon name="check-circle" size={22} color={statusText.success} /> : <ActivityIndicator color={gold} />}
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
          <View style={{ width: video.phase === "uploading" ? (sent !== null ? `${Math.max(4, sent)}%` : "35%") : `${Math.max(4, percent)}%`, height: "100%", borderRadius: 4, backgroundColor: colors.accent }} />
        </View>
      ) : null}
      <Button
        title={failed ? t("mobile.post.removeAndRetry", "Remove and try another") : ready ? t("mobile.media.removeVideo", "Remove video") : t("mobile.post.cancelUpload", "Cancel upload")}
        variant="secondary" size="sm" color={failed ? colors.danger : undefined} icon="delete-outline" onPress={onRemove} />
    </View>
  );
}
