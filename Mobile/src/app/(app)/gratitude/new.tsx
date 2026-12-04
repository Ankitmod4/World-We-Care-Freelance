/**
 * Compose a gratitude entry (feed.md → Gratitude → Create entry): POST /api/user/gratitude.
 * Body 1–1000 chars; category required when any active category exists;
 * a photo (POST /api/user/upload) OR a READY video (videoAssetId), never both;
 * optional anonymous. New entries are PENDING until a moderator approves them.
 */
import { useCallback, useRef, useState } from "react";
import { Switch, View } from "react-native";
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
import { alpha, useArea, useTheme, useTintedFill } from "@/theme";
import { Emoji, AppText, FormSection, GradientButton, Page, SegmentedControl, SelectField, StickyBar, TextField, toast } from "@/ui";
import type { Feed as F } from "@/types/api-types";

const BODY_MAX = 1000;
type MediaKind = "photo" | "video";

export default function NewGratitudeScreen() {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const t = useT();
  const a = useArea("gratitude");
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
  const status = serverError ?? blocker ?? t("mobile.post.ready", "Ready to share");

  return (
    <Page
      area="gratitude"
      title={t("mobile.gratitude.newTitle", "Share gratitude")}
      subtitle={t("mobile.gratitude.newSubtitle", "What lifted you today? Big or small, it counts.")}
      back
      onBack={leave}
      footer={
        <StickyBar status={status} statusTone={serverError ? "danger" : blocker ? (dirty && trimmed ? "danger" : "muted") : "success"}>
          <GradientButton title={t("mobile.gratitude.share", "Share")} icon="send" loading={create.isPending} loadingTitle={t("mobile.post.sharing", "Sharing…")} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: tinted(a.color, "14"), borderWidth: 1, borderColor: alpha(a.color, "40") }}>
        <Emoji size={18}>🛡️</Emoji>
        <AppText variant="caption" style={{ flex: 1 }}>
          {t(
            "mobile.gratitude.reviewNotice",
            "Every post is reviewed by a moderator before it appears on the wall. You'll see it straight away marked \"Waiting for review\", and we'll let you know when it's approved.",
          )}
        </AppText>
      </View>

      <FormSection step={1} title={t("mobile.gratitude.stepBody", "Your gratitude")} color={a.strong}>
        <TextField
          label={t("mobile.gratitude.bodyLabel", "What are you grateful for?")}
          value={body}
          onChangeText={(v) => setBody(v.slice(0, BODY_MAX))}
          multiline
          autoFocus
          placeholder={t("mobile.gratitude.bodyPlaceholder", "Grateful for my morning walk and the friend who joined me…")}
          hint={t("mobile.gratitude.bodyHint", "{count}/{max} · **bold** and *italic* work", { count: t.number(trimmed.length), max: t.number(BODY_MAX) })}
          style={{ minHeight: 150, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
        {needsCategory || cats.isPending || cats.isError ? (
          <SelectField
            label={t("mobile.gratitude.category", "Category")}
            value={categoryId}
            options={categories.map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
            onChange={setCategoryId}
            placeholder={cats.isPending ? t("mobile.gratitude.loading", "Loading…") : t("mobile.gratitude.chooseCategory", "Choose a category")}
            error={cats.isError ? t("mobile.gratitude.categoriesError", "Couldn't load the categories. Go back and try again.") : undefined}
          />
        ) : null}
      </FormSection>

      <FormSection step={2} title={t("mobile.gratitude.stepMedia", "Add a photo or video")} hint={t("mobile.gratitude.stepMediaHint", "Optional — one photo or one video.")} color={a.strong}>
        <SegmentedControl<MediaKind>
          options={[
            { value: "photo", emoji: "📷", label: t("mobile.gratitude.mediaPhoto", "Photo") },
            { value: "video", emoji: "🎬", label: t("mobile.gratitude.mediaVideo", "Video") },
          ]}
          value={media}
          onChange={(k) => void switchMedia(k)}
          color={a.strong}
          accessibilityLabel={t("mobile.gratitude.mediaA11y", "Attach a photo or a video")}
        />
        {media === "photo" ? (
          <ImageField
            label={t("mobile.gratitude.photo", "Photo")}
            value={imageUrl}
            onChange={setImageUrl}
            color={a.color}
            aspect={[4, 3]}
            hint={t("mobile.gratitude.photoHint", "JPEG, PNG, WebP or GIF up to 8 MB.")}
          />
        ) : (
          <GratitudeVideoField key={videoKey} onChange={setVideoId} onBusyChange={onBusy} isCommitted={isCommitted} color={a.strong} textColor={a.text} />
        )}
      </FormSection>

      <FormSection step={3} title={t("mobile.gratitude.stepWho", "Who it's from")} color={a.strong}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}>
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText variant="label">{t("mobile.gratitude.shareAnonymously", "Share anonymously")}</AppText>
            <AppText variant="caption" tone="muted">
              {anonymous ? t("mobile.gratitude.anonOn", "Shown as “Anonymous” — no name or photo.") : t("mobile.gratitude.anonOff", "Your name and photo are shown.")}
            </AppText>
          </View>
          <Switch
            value={anonymous}
            onValueChange={setAnonymous}
            accessibilityRole="switch"
            accessibilityLabel={t("mobile.gratitude.shareAnonymously", "Share anonymously")}
            trackColor={{ false: colors.border, true: a.strong }}
            thumbColor={colors.onHero}
            ios_backgroundColor={colors.border}
          />
        </View>
      </FormSection>
    </Page>
  );
}
