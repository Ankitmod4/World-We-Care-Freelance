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
import { checkVideoLimits, pickImage, pickMemberVideo, uploadImage, uploadMemberVideo, videoApi, waitForMemberVideo } from "@/features/media";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, GradientButton, Icon, Page, StickyBar, toast, type IconName } from "@/ui";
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
  | { phase: "uploading"; name: string }
  | { phase: "processing"; id: string; status: Feed.FeedVideoStatusResponse | null }
  | { phase: "ready"; id: string; status: Feed.FeedVideoStatusResponse }
  | { phase: "failed"; id: string | null; error: string };

const MARKERS: { marker: string; icon: IconName; label: string }[] = [
  { marker: "**", icon: "format-bold", label: "Bold" },
  { marker: "*", icon: "format-italic", label: "Italic" },
  { marker: "~~", icon: "strikethrough-s", label: "Strikethrough" },
];

const verifyMessage = (e: unknown) => (isApiError(e) && e.status === 403 ? "Verify your email to upload video." : errorMessage(e));

export default function NewPostScreen() {
  const { colors, spacing, radius, typography } = useTheme();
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
  const [anon, setAnon] = useState(false);
  const [countryId, setCountryId] = useState("");
  const [sending, setSending] = useState(false);

  const limits = useQuery({ queryKey: ["video", "limits"], queryFn: videoApi.limits, staleTime: HOUR });

  /* video lifecycle: stop polling and free server files if the screen closes */
  const poll = useRef<{ cancelled: boolean }>({ cancelled: false });
  const gen = useRef(0);
  const videoId = useRef<string | null>(null);
  const posted = useRef(false);
  useEffect(
    () => () => {
      poll.current.cancelled = true;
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
      ? `${(trimmed.length - BODY_MAX).toLocaleString()} characters over the limit`
      : !trimmed && !hasMedia
        ? "Write something, or add a photo or video."
        : uploadingPhotos
          ? "Photos are still uploading…"
          : video.phase === "uploading"
            ? "Your video is still uploading…"
            : video.phase === "processing"
              ? "Your video is still processing — wait for it to finish."
              : video.phase === "failed"
                ? "Remove the video that didn't work to continue."
                : null;
  const dirty = !!trimmed || hasMedia;

  const disablePrevention = usePreventRemove(dirty && !posted.current, ({ repeat }) => {
    void confirmAction({ title: "Discard this post?", message: "Your text, photos and video will be lost.", confirmText: "Discard", cancelText: "Keep editing", destructive: true }).then((ok) => {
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
    if (photos.length >= MAX_IMAGES) return toast(`Up to ${MAX_IMAGES} photos per post.`, "info");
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
  }, [photos.length]);

  /* video */
  const removeVideo = useCallback(() => {
    gen.current += 1;
    poll.current.cancelled = true;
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
    setVideo({ phase: "uploading", name: picked.name });
    let id: string;
    try {
      id = await uploadMemberVideo(picked);
    } catch (e) {
      if (gen.current === mine) setVideo({ phase: "failed", id: null, error: verifyMessage(e) });
      return;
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
      else setVideo({ phase: "failed", id, error: done.error ?? "Couldn't convert this video. Try another one." });
    } catch {
      // Cancelled (screen closed or removed).
    }
  }, [limits.data, qc, video.phase]);

  /* "Photo" / "Video" quick buttons on the feed open the picker straight away */
  const pickers = useRef({ addPhoto, addVideo });
  pickers.current = { addPhoto, addVideo };
  useEffect(() => {
    if (attach !== "photo" && attach !== "video") return;
    // Let the modal finish presenting before the system picker opens on top of it.
    const t = setTimeout(() => void (attach === "photo" ? pickers.current.addPhoto() : pickers.current.addVideo()), 450);
    return () => clearTimeout(t);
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
      toast(anon ? "Shared anonymously 🎉" : "Posted to the community 🎉", "success");
      router.back();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSending(false);
    }
  };

  const status = blocker ?? (anon ? "Ready to share anonymously ✨" : "Ready to share ✨");
  const tone = blocker ? (trimmed.length > BODY_MAX || video.phase === "failed" ? "danger" : "muted") : "success";
  const over = trimmed.length > BODY_MAX;

  return (
    <Page
      area="feed"
      title="Share a post ✍️"
      subtitle="Posts go live right away. Be kind 💛"
      back
      onBack={() => router.back()}
      footer={
        <StickyBar status={status} statusTone={tone}>
          <GradientButton title="Share" icon="send" loadingTitle="Sharing…" loading={sending} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
        </StickyBar>
      }
    >
      {/* who it's from */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar uri={user?.avatarUrl} name={user?.displayName} anonymous={anon} size={44} color={a.color} />
        <View style={{ flex: 1 }}>
          <AppText variant="label">{anon ? "Anonymous member" : user?.displayName ?? "You"}</AppText>
          <AppText variant="caption" tone="muted">
            {anon ? "Your name and photo are hidden on this post." : "Posting to the community feed"}
          </AppText>
        </View>
      </View>

      {/* text + toolbar */}
      <Card padding={spacing.md} style={{ gap: spacing.sm, borderColor: over ? colors.danger : alpha(a.color, "40") }}>
        <TextInput
          ref={inputRef}
          value={body}
          onChangeText={(t) => setBody(t.slice(0, BODY_MAX + 200))}
          onSelectionChange={onSelectionChange}
          selection={forcedSel}
          multiline
          autoFocus={!attach}
          placeholder="What's on your mind? Share a win, a worry or a thank-you…"
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel="Post text"
          style={[typography.body, { minHeight: 180, fontSize: 17, lineHeight: 25, color: colors.text, textAlignVertical: "top" }]}
        />
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.sm }}>
          {MARKERS.map((m) => (
            <Pressable
              key={m.marker}
              onPress={() => format(m.marker)}
              accessibilityRole="button"
              accessibilityLabel={`${m.label}: wrap the selected text`}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? alpha(a.color, "26") : alpha(a.color, "12") })}
            >
              <Icon name={m.icon} size={22} color={a.text} />
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          <AppText variant="caption" style={{ color: over ? colors.danger : trimmed.length > BODY_MAX * 0.9 ? statusColors.warning : colors.textMuted, fontWeight: "600" }} accessibilityLiveRegion="polite">
            {`${trimmed.length.toLocaleString()}/${BODY_MAX.toLocaleString()}`}
          </AppText>
        </View>
      </Card>

      {/* photos */}
      <View style={{ gap: spacing.sm }}>
        <AppText variant="label" tone="muted">
          {`Photos · ${photos.length}/${MAX_IMAGES}`}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {photos.map((p, i) => (
            <View key={p.key} style={{ width: 96, height: 96, borderRadius: radius.md, overflow: "hidden", backgroundColor: colors.surfaceMuted }}>
              <Image source={p.url ? mediaUrl(p.url) : p.uri} style={{ width: "100%", height: "100%" }} contentFit="cover" accessibilityLabel={`Photo ${i + 1}`} />
              {!p.url ? (
                <View style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0, alignItems: "center", justifyContent: "center", backgroundColor: colors.scrim }}>
                  <ActivityIndicator color={colors.onHero} />
                </View>
              ) : null}
              <Pressable
                onPress={() => setPhotos((list) => list.filter((x) => x.key !== p.key))}
                accessibilityRole="button"
                accessibilityLabel={`Remove photo ${i + 1}`}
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
              accessibilityLabel="Add a photo"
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
                Add photo
              </AppText>
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* video */}
      <View style={{ gap: spacing.sm }}>
        <AppText variant="label" tone="muted">
          Video
        </AppText>
        {video.phase === "idle" ? (
          <Pressable
            onPress={() => void addVideo()}
            accessibilityRole="button"
            accessibilityLabel="Add a video"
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
              <AppText variant="label">Add a video 🎬</AppText>
              <AppText variant="caption" tone="muted">
                {limits.data ? `One video, up to ${limits.data.maxMB} MB${limits.data.maxSeconds ? ` · ${Math.round(limits.data.maxSeconds / 60) || 1} min` : ""}` : "One video per post"}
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
          <AppText style={{ fontSize: 22 }} accessibilityElementsHidden importantForAccessibility="no">
            🕶️
          </AppText>
          <View style={{ flex: 1 }}>
            <AppText variant="label">Post anonymously</AppText>
            <AppText variant="caption" tone="muted">
              Shows as "Anonymous member" with no photo or profile link.
            </AppText>
          </View>
          <Switch
            value={anon}
            onValueChange={setAnon}
            accessibilityLabel="Post anonymously"
            trackColor={{ false: colors.borderStrong, true: a.strong }}
            thumbColor={colors.surface}
          />
        </View>
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? (
          <Button title="No country" variant="ghost" size="sm" color={colors.textMuted} icon="close" onPress={() => setCountryId("")} />
        ) : (
          <AppText variant="caption" tone="muted">
            Optional — lets people find posts from their country.
          </AppText>
        )}
      </Card>
    </Page>
  );
}

function VideoPanel({ video, onRemove }: { video: Exclude<VideoState, { phase: "idle" }>; onRemove: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const live = useArea("live");
  const failed = video.phase === "failed";
  const ready = video.phase === "ready";
  const s = video.phase === "processing" ? video.status : video.phase === "ready" ? video.status : null;
  const percent = ready ? 100 : s ? Math.max(0, Math.min(99, s.percent)) : 0;
  const title = failed ? "That video didn't work" : ready ? "Video ready ✓" : video.phase === "uploading" ? "Uploading your video…" : s?.message || "Waiting for a slot…";
  const sub = failed
    ? video.error
    : ready
      ? "It will play on every device."
      : video.phase === "uploading"
        ? "Keep this screen open until it finishes."
        : `${percent}%${s?.etaSeconds ? ` · about ${s.etaSeconds < 60 ? `${s.etaSeconds}s` : `${Math.round(s.etaSeconds / 60)} min`} left` : ""}${s?.stage ? ` · ${s.stage}` : ""}`;
  const poster = ready ? mediaUrl(video.status.posterUrl) : undefined;
  const tint = failed ? colors.danger : ready ? statusColors.success : live.color;

  return (
    <View style={{ borderRadius: radius.lg, borderWidth: 1, borderColor: alpha(tint, "55"), backgroundColor: alpha(tint, "0F"), padding: spacing.md, gap: spacing.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        {poster ? (
          <Image source={poster} style={{ width: 72, height: 54, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted }} contentFit="cover" accessibilityLabel="Video poster" />
        ) : (
          <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: alpha(tint, "26") }}>
            {failed ? <Icon name="error-outline" size={22} color={colors.danger} /> : ready ? <Icon name="check-circle" size={22} color={tint} /> : <ActivityIndicator color={live.color} />}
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
          accessibilityValue={video.phase === "uploading" ? undefined : { min: 0, max: 100, now: percent }}
          accessibilityLabel="Video progress"
          style={{ height: 8, borderRadius: 4, backgroundColor: colors.surfaceHover, overflow: "hidden" }}
        >
          <View style={{ width: video.phase === "uploading" ? "35%" : `${Math.max(4, percent)}%`, height: "100%", borderRadius: 4, backgroundColor: live.color }} />
        </View>
      ) : null}
      <Button title={failed ? "Remove and try another" : ready ? "Remove video" : "Cancel upload"} variant="secondary" size="sm" color={failed ? colors.danger : live.color} icon="delete-outline" onPress={onRemove} />
    </View>
  );
}
