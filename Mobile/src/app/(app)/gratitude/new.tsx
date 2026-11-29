/**
 * Compose a gratitude entry (feed.md → Gratitude → Create entry): POST /api/user/gratitude.
 * Body 1–1000 chars; category required when any active category exists;
 * a photo (POST /api/user/upload) OR a READY video (videoAssetId), never both;
 * optional anonymous. New entries are PENDING until a moderator approves them.
 */
import { useCallback, useRef, useState } from "react";
import { Switch, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageField } from "@/features/admin";
import { gratitudeApi } from "@/features/feed/api/feed-api";
import { GratitudeVideoField } from "@/features/feed/components/GratitudeVideoField";
import { feedKeys, useGratitudeCategories } from "@/features/feed/hooks/use-feed";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, FormSection, GradientButton, Page, SegmentedControl, SelectField, StickyBar, TextField, toast } from "@/ui";
import type { Feed as F } from "@/types/api-types";

const BODY_MAX = 1000;
type MediaKind = "photo" | "video";

export default function NewGratitudeScreen() {
  const { colors, spacing, radius } = useTheme();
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
  const [anonymous, setAnonymous] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const sharedRef = useRef(false);

  const trimmed = body.trim();
  const categories = cats.data ?? [];
  const needsCategory = categories.length > 0;
  const dirty = !!(body || categoryId || imageUrl || videoId || videoBusy || anonymous);

  const blocker = cats.isPending
    ? "Loading categories…"
    : !trimmed
      ? "Write something you're grateful for."
      : trimmed.length > BODY_MAX
        ? `Keep it under ${BODY_MAX} characters.`
        : needsCategory && !categoryId
          ? "Choose a category before sharing."
          : videoBusy
            ? "Your video is still processing — wait for it to finish."
            : null;

  const create = useMutation({
    mutationFn: (b: F.FeedCreateGratitudeRequest) => gratitudeApi.create(b),
    onSuccess: () => {
      sharedRef.current = true;
      setShared(true);
      void qc.invalidateQueries({ queryKey: feedKeys.gratitude.all });
      toast("Submitted for review 🙏", "success");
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
        title: media === "photo" ? "Swap the photo for a video?" : "Swap the video for a photo?",
        message: "An entry can have one photo or one video, not both. The current one will be removed.",
        confirmText: "Swap",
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

  const leave = async () => {
    if (dirty && !shared && !(await confirmAction({ title: "Discard your gratitude post?", message: "What you've written will be lost.", confirmText: "Discard", destructive: true }))) return;
    if (router.canGoBack()) router.back();
    else router.replace("/gratitude");
  };

  const onBusy = useCallback((b: boolean) => setVideoBusy(b), []);
  const isCommitted = useCallback(() => sharedRef.current, []);
  const status = serverError ?? blocker ?? "Ready to share ✨";

  return (
    <Page
      area="gratitude"
      title="Share gratitude 🌻"
      subtitle="What lifted you today? Big or small, it counts."
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={status} statusTone={serverError ? "danger" : blocker ? (dirty && trimmed ? "danger" : "muted") : "success"}>
          <GradientButton title="Share" icon="send" loading={create.isPending} loadingTitle="Sharing…" disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(a.color, "14"), borderWidth: 1, borderColor: alpha(a.color, "40") }}>
        <AppText accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          🛡️
        </AppText>
        <AppText variant="caption" style={{ flex: 1 }}>
          Every post is reviewed by a moderator before it appears on the wall. You'll see it straight away marked "Waiting for review", and we'll let you know when it's approved.
        </AppText>
      </View>

      <FormSection step={1} title="Your gratitude" color={a.strong}>
        <TextField
          label="What are you grateful for?"
          value={body}
          onChangeText={(t) => setBody(t.slice(0, BODY_MAX))}
          multiline
          autoFocus
          placeholder="Grateful for my morning walk and the friend who joined me…"
          hint={`${trimmed.length}/${BODY_MAX} · **bold** and *italic* work`}
          style={{ minHeight: 150, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
        {needsCategory || cats.isPending || cats.isError ? (
          <SelectField
            label="Category"
            value={categoryId}
            options={categories.map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
            onChange={setCategoryId}
            placeholder={cats.isPending ? "Loading…" : "Choose a category"}
            error={cats.isError ? "Couldn't load the categories. Go back and try again." : undefined}
          />
        ) : null}
      </FormSection>

      <FormSection step={2} title="Add a photo or video" hint="Optional — one photo or one video." color={a.strong}>
        <SegmentedControl<MediaKind>
          options={[
            { value: "photo", label: "📷 Photo" },
            { value: "video", label: "🎬 Video" },
          ]}
          value={media}
          onChange={(k) => void switchMedia(k)}
          color={a.strong}
          accessibilityLabel="Attach a photo or a video"
        />
        {media === "photo" ? (
          <ImageField label="Photo" value={imageUrl} onChange={setImageUrl} color={a.color} aspect={[4, 3]} hint="JPEG, PNG, WebP or GIF up to 8 MB." />
        ) : (
          <GratitudeVideoField key={videoKey} onChange={setVideoId} onBusyChange={onBusy} isCommitted={isCommitted} color={a.strong} textColor={a.text} />
        )}
      </FormSection>

      <FormSection step={3} title="Who it's from" color={a.strong}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 44 }}>
          <View style={{ flex: 1, gap: spacing.xxs }}>
            <AppText variant="label">Share anonymously</AppText>
            <AppText variant="caption" tone="muted">
              {anonymous ? "Shown as “Anonymous” — no name or photo." : "Your name and photo are shown."}
            </AppText>
          </View>
          <Switch
            value={anonymous}
            onValueChange={setAnonymous}
            accessibilityRole="switch"
            accessibilityLabel="Share anonymously"
            trackColor={{ false: colors.border, true: a.strong }}
            thumbColor={colors.surface}
            ios_backgroundColor={colors.border}
          />
        </View>
      </FormSection>
    </Page>
  );
}
