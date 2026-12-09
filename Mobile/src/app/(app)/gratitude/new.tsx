/**
 * Compose a gratitude entry (feed.md → Gratitude → Create entry): POST /api/user/gratitude.
 * Body 1–1000 chars; category required when any active category exists;
 * a photo (POST /api/user/upload) OR a READY video (videoAssetId), never both;
 * optional anonymous. New entries are PENDING until a moderator approves them.
 */
import { useCallback, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { router, usePreventRemove } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageField } from "@/features/admin";
import { gratitudeApi } from "@/features/feed/api/feed-api";
import { GratitudeVideoField } from "@/features/feed/components/GratitudeVideoField";
import { feedKeys, useGratitudeCategories } from "@/features/feed/hooks/use-feed";
import { useAnonymousSwitch } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { fonts, useTheme } from "@/theme";
import { AppText, Button, Chip, GroupHeading, Icon, Page, SegmentedControl, Toggle, toast, useCardLook, useFieldLook } from "@/ui";
import type { Feed as F } from "@/types/api-types";

const BODY_MAX = 1000;
type MediaKind = "photo" | "video";

export default function NewGratitudeScreen() {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const [focused, setFocused] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const field = useFieldLook(focused);
  const t = useT();
  const qc = useQueryClient();
  const cats = useGratitudeCategories();

  const [body, setBody] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [media, setMedia] = useState<MediaKind>("photo");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoKey, setVideoKey] = useState(0);
  const { anonymous, setAnonymous, changed: anonChanged, isPending: anonPending } = useAnonymousSwitch();
  const [serverError, setServerError] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const sharedRef = useRef(false);

  const trimmed = body.trim();
  const categories = cats.data ?? [];
  const needsCategory = categories.length > 0;
  const dirty = !!(body || categoryId || imageUrl || videoId || videoBusy || anonChanged);

  const blocker = cats.isPending
    ? t("mobile.gratitude.loadingCategories", "Loading categories…")
    : !trimmed
      ? t("mobile.gratitude.needBody", "Write something you're grateful for.")
      : trimmed.length > BODY_MAX
        ? t("mobile.gratitude.tooLong", "Keep it under {max} characters.", { max: t.number(BODY_MAX) })
        : needsCategory && !categoryId
          ? t("mobile.gratitude.needCategory", "Choose a category before sharing.")
          : videoBusy
            ? t("mobile.post.videoProcessing", "Your video is still processing — wait for it to finish.")
            : anonPending
              ? t("mobile.post.loadingSettings", "Loading your settings…")
              : null;

  // Swipe-back, the Android back button and the header back all ask first.
  const disablePrevention = usePreventRemove(dirty && !shared, ({ repeat }) => {
    void confirmAction({
      title: t("mobile.gratitude.discardTitle", "Discard your gratitude post?"),
      message: t("mobile.gratitude.discardMessage", "What you've written will be lost."),
      confirmText: t("mobile.gratitude.discard", "Discard"),
      destructive: true,
    }).then((ok) => {
      if (ok) repeat();
    });
  });

  const create = useMutation({
    mutationFn: (b: F.FeedCreateGratitudeRequest) => gratitudeApi.create(b),
    onSuccess: () => {
      sharedRef.current = true;
      setShared(true);
      disablePrevention();
      void qc.invalidateQueries({ queryKey: feedKeys.gratitude.all });
      const tt = getT();
      toast(tt("mobile.gratitude.submitted", "Submitted for review"), "success");
      if (router.canGoBack()) router.back();
      else router.replace("/gratitude");
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const submit = () => {
    if (blocker || create.isPending) return;
    setServerError(null);
    create.mutate({
      body: trimmed,
      categoryId: categoryId || undefined,
      imageUrl: media === "photo" && imageUrl ? imageUrl : undefined,
      videoAssetId: media === "video" && videoId ? videoId : undefined,
      isAnonymous: anonymous || undefined,
    });
  };

  const switchMedia = async (next: MediaKind) => {
    if (next === media) return;
    const attached = media === "photo" ? !!imageUrl : !!videoId || videoBusy;
    if (attached) {
      const ok = await confirmAction({
        title: media === "photo" ? t("mobile.gratitude.swapPhotoTitle", "Swap the photo for a video?") : t("mobile.gratitude.swapVideoTitle", "Swap the video for a photo?"),
        message: t("mobile.gratitude.swapMessage", "An entry can have one photo or one video, not both. The current one will be removed."),
        confirmText: t("mobile.gratitude.swap", "Swap"),
      });
      if (!ok) return;
    }
    if (media === "photo") setImageUrl(null);
    else {
      setVideoId(null);
      setVideoBusy(false);
      setVideoKey((k) => k + 1); // unmounts the field, which discards the asset
    }
    setMedia(next);
  };

  /** The prevent-remove guard above asks before a dirty form is left. */
  const leave = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/gratitude");
  };

  const onBusy = useCallback((b: boolean) => setVideoBusy(b), []);
  const isCommitted = useCallback(() => sharedRef.current, []);

  const counter = `${t.number(body.length)} / ${t.number(BODY_MAX)}`;

  return (
    <Page area="gratitude" title={t("mobile.gratitude.newTitleShort", "New gratitude")} back close onBack={leave}>
      <AppText display style={{ fontSize: 27, lineHeight: 33, marginTop: -spacing.xs }}>
        {t("mobile.gratitude.question", "What made today a little better?")}
      </AppText>

      <View style={[field, { paddingHorizontal: spacing.lg - 2, paddingTop: spacing.md + 2, paddingBottom: spacing.md, gap: spacing.sm }]}>
        <TextInput
          value={body}
          onChangeText={(v) => setBody(v.slice(0, BODY_MAX))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline
          autoFocus
          placeholder={t("mobile.gratitude.bodyPlaceholder", "Grateful for my morning walk and the friend who joined me…")}
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel={t("mobile.gratitude.bodyLabel", "What are you grateful for?")}
          accessibilityHint={t("mobile.gratitude.formatHint", "**bold** and *italic* work")}
          style={{ minHeight: 76, color: colors.text, fontFamily: fonts.regular, fontSize: 15.5, lineHeight: 22, textAlignVertical: "top", padding: 0 }}
        />
        <AppText tone="muted" align="right" style={{ fontSize: 13, lineHeight: 17, fontVariant: ["tabular-nums"] }}>
          {counter}
        </AppText>
      </View>

      {needsCategory || cats.isPending || cats.isError ? (
        <View style={{ gap: spacing.sm + 2 }}>
          <GroupHeading label={t("mobile.gratitude.pickCategory", "Pick a category")} />
          {cats.isError ? (
            <AppText style={{ color: colors.danger, fontSize: 13.5, lineHeight: 18 }}>{t("mobile.gratitude.categoriesError", "Couldn't load the categories. Go back and try again.")}</AppText>
          ) : cats.isPending ? (
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
              {t("mobile.gratitude.loading", "Loading…")}
            </AppText>
          ) : (
            <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.gratitude.category", "Category")} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {categories.map((c) => (
                <Chip key={c.id} label={c.name} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
              ))}
            </View>
          )}
        </View>
      ) : null}

      {!showMedia ? (
        <Pressable
          onPress={() => setShowMedia(true)}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.gratitude.addMediaOptional", "Add a photo or video · optional")}
          style={({ pressed }) => [card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg - 2, opacity: pressed ? 0.8 : 1 }]}
        >
          <Icon name="add-photo-alternate" size={22} color={gold} />
          <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{t("mobile.gratitude.addMedia", "Add a photo or video")}</AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t("mobile.gratitude.optional", "Optional")}
          </AppText>
        </Pressable>
      ) : (
      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.gratitude.addMediaOptional", "Add a photo or video · optional")} />
        <SegmentedControl<MediaKind>
          options={[
            { value: "photo", label: t("mobile.gratitude.mediaPhoto", "Photo") },
            { value: "video", label: t("mobile.gratitude.mediaVideo", "Video") },
          ]}
          value={media}
          onChange={(k) => void switchMedia(k)}
          color={colors.brand}
          accessibilityLabel={t("mobile.gratitude.mediaA11y", "Attach a photo or a video")}
        />
        {media === "photo" ? (
          <ImageField
            label={t("mobile.gratitude.photo", "Photo")}
            value={imageUrl}
            onChange={setImageUrl}
            color={gold}
            aspect={[4, 3]}
            hint={t("mobile.gratitude.photoHint", "JPEG, PNG, WebP or GIF up to 8 MB.")}
          />
        ) : (
          <GratitudeVideoField key={videoKey} onChange={setVideoId} onBusyChange={onBusy} isCommitted={isCommitted} color={gold} textColor={gold} />
        )}
      </View>
      )}

      <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md + 2, paddingHorizontal: spacing.lg - 2 }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>{t("mobile.gratitude.shareAnonymously", "Share anonymously")}</AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {anonymous ? t("mobile.gratitude.anonOn", "Shown as “Anonymous” — no name or photo.") : t("mobile.gratitude.anonOff", "Your name and photo are shown.")}
          </AppText>
        </View>
        <Toggle value={anonymous} onValueChange={setAnonymous} accessibilityLabel={t("mobile.gratitude.shareAnonymously", "Share anonymously")} />
      </View>

      <Button title={t("mobile.gratitude.addToWall", "Add to the wall")} loading={create.isPending} loadingTitle={t("mobile.post.sharing", "Sharing…")} disabled={!!blocker} onPress={submit} />
      <AppText align="center" style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.sm, color: serverError ? colors.danger : colors.textMuted }} accessibilityLiveRegion="polite">
        {serverError ?? (blocker && trimmed ? blocker : t("mobile.gratitude.reviewShort", "A moderator reviews every post before it appears on the wall."))}
      </AppText>
    </Page>
  );
}
