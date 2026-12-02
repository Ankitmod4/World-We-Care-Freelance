import { useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  adminKey,
  discardVideo,
  libraryAdmin,
  orNull,
  pickVideo,
  uploadAdminVideo,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
  waitForVideo,
} from "@/features/admin";
import { VideoPlayer } from "@/features/content";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  ErrorView,
  FormSection,
  GradientButton,
  Icon,
  LoadingView,
  Page,
  SegmentedControl,
  StickyBar,
  TextField,
  TitleInput,
  toast,
} from "@/ui";
import type { AdminContent } from "@/types/api-types";

interface Form {
  title: string;
  caption: string;
  kind: AdminContent.AdminClipKind;
  embedUrl: string;
  isPublished: boolean;
  videoAssetId: string;
}
const EMPTY: Form = { title: "", caption: "", kind: "EMBED", embedUrl: "", isPublished: true, videoAssetId: "" };

const EMBED_RE = /(youtube\.com|youtu\.be|vimeo\.com|loom\.com|dailymotion\.com|dai\.ly|spotify\.com|soundcloud\.com)/i;

export default function ClipEditor() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("saved");
  const { themeId = "", id } = useLocalSearchParams<{ themeId: string; id?: string }>();
  const isNew = !id;
  const theme = useAdminQuery(adminKey("library-theme", themeId), () => libraryAdmin.theme(themeId), !!themeId);
  const clip = theme.data?.clips.find((c) => c.id === id);
  const [upload, setUpload] = useState<{ percent: number; message: string } | null>(null);

  const loaded = useMemo<Form | undefined>(
    () => (clip ? { title: clip.title, caption: clip.caption ?? "", kind: clip.kind, embedUrl: clip.embedUrl ?? "", isPublished: clip.isPublished, videoAssetId: "" } : undefined),
    [clip],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);

  const invalidate = [["admin", "library"], ["admin", "library-theme", themeId]];
  const create = useAdminMutation(libraryAdmin.createClip, {
    success: t("mobile.admin.libraryClipAdded", "Clip added ✨"),
    invalidate,
    onSuccess: () => {
      markSaved();
      router.back();
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminClipUpdateRequest) => libraryAdmin.updateClip(id ?? "", b), {
    success: t("mobile.admin.libraryClipSaved", "Clip saved ✨"),
    invalidate,
    onSuccess: () => {
      markSaved();
      router.back();
    },
  });

  const chooseVideo = async () => {
    const video = await pickVideo();
    if (!video) return;
    let assetId = "";
    try {
      setUpload({ percent: 0, message: t("mobile.admin.libraryUploading", "Uploading…") });
      assetId = await uploadAdminVideo(video);
      const done = await waitForVideo(assetId, (s) => setUpload({ percent: s.percent, message: s.message || t("mobile.admin.libraryProcessing", "Processing…") }));
      if (done.status === "FAILED") {
        toast(done.error ?? t("mobile.admin.libraryVideoFailed", "That video couldn't be processed."), "error");
        set("videoAssetId", "");
      } else {
        set("videoAssetId", assetId);
        toast(t("mobile.admin.libraryVideoReady", "Video ready ✨"), "success");
      }
    } catch (e) {
      if (assetId) void discardVideo(assetId);
      toast(errorMessage(e), "error");
    } finally {
      setUpload(null);
    }
  };

  if (!themeId) return <ErrorView error={null} />;
  if (theme.isPending) return <LoadingView />;
  if (!isNew && !clip) return <ErrorView error={theme.error} onRetry={() => theme.refetch()} />;

  const replacingUpload = f.kind === "UPLOAD" && !!f.videoAssetId;
  const blocker = !f.title.trim()
    ? t("mobile.admin.libraryClipNeedTitle", "Add a title.")
    : f.kind === "EMBED" && !EMBED_RE.test(f.embedUrl)
      ? t("mobile.admin.libraryClipNeedLink", "Paste a YouTube, Vimeo, Loom, Dailymotion, Spotify or SoundCloud link.")
      : f.kind === "UPLOAD" && !f.videoAssetId && clip?.kind !== "UPLOAD"
        ? t("mobile.admin.libraryClipNeedUpload", "Upload a video first.")
        : upload
          ? t("mobile.admin.libraryClipWaitProcessing", "Wait for the video to finish processing.")
          : null;

  const save = () => {
    const common = {
      title: f.title.trim(),
      caption: orNull(f.caption),
      kind: f.kind,
      embedUrl: f.kind === "EMBED" ? f.embedUrl.trim() : null,
      isPublished: f.isPublished,
      ...(f.kind === "UPLOAD" && f.videoAssetId ? { videoAssetId: f.videoAssetId } : {}),
    };
    if (isNew) create.mutate({ themeId, ...common });
    else update.mutate(common);
  };

  return (
    <Page
      area="saved"
      title={isNew ? t("mobile.admin.libraryClipAddTitle", "Add a clip 🎞️") : t("mobile.admin.libraryClipEditTitle", "Edit clip ✏️")}
      subtitle={theme.data ? t("mobile.admin.libraryClipInTheme", "In {theme}", { theme: `${theme.data.theme.emoji ?? ""} ${theme.data.theme.name}`.trim() }) : undefined}
      back
      onBack={() => void leave()}
      footer={
        <StickyBar
          status={blocker ?? (dirty ? t("mobile.admin.libraryReadyToSave", "Ready to save ✨") : t("mobile.admin.libraryNoChanges", "No changes yet"))} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? t("mobile.admin.libraryAddClip", "Add clip") : t("mobile.admin.librarySaveClip", "Save clip")}
            loadingTitle={t("mobile.admin.librarySaving", "Saving…")} loading={create.isPending || update.isPending} disabled={!!blocker || !dirty} gradient={[a.strong, a.deep]} onPress={save} />
        </StickyBar>
      }
    >
      <FormSection step={1} title={t("mobile.admin.librarySectionClip", "The clip")} color={a.strong}>
        <TitleInput
          label={t("mobile.admin.libraryClipTitle", "Title")}
          placeholder={t("mobile.admin.libraryClipTitlePlaceholder", "Clip title")} value={f.title} onChangeText={(v) => set("title", v)} maxLength={200} color={a.color} />
        <TextField
          label={t("mobile.admin.libraryClipCaption", "Caption")}
          value={f.caption}
          onChangeText={(v) => set("caption", v)}
          maxLength={4000}
          multiline
          placeholder={t("mobile.admin.libraryOptional", "Optional")}
        />
        <Checkbox checked={f.isPublished} onChange={(c) => set("isPublished", c)} label={t("mobile.admin.libraryClipPublishedCheckbox", "Published (visible to members)")} />
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.librarySectionVideo", "The video")} color={a.strong}>
        {clip && !replacingUpload && f.kind === clip.kind && (f.kind === "UPLOAD" || f.embedUrl.trim() === (clip.embedUrl ?? "")) ? (
          <VideoPlayer
            videoUrl={clip.videoUrl}
            embedUrl={clip.embedUrl}
            posterUrl={clip.posterUrl}
            aspectRatio={clip.width && clip.height ? clip.width / clip.height : undefined}
            title={clip.title}
            color={a.color}
          />
        ) : null}
        <SegmentedControl<AdminContent.AdminClipKind>
          options={[
            { value: "EMBED", label: t("mobile.admin.libraryKindLink", "🔗 Link") },
            { value: "UPLOAD", label: t("mobile.admin.libraryKindUpload", "⬆️ Upload") },
          ]}
          value={f.kind}
          onChange={(k) => set("kind", k)}
          color={a.strong}
        />
        {f.kind === "EMBED" ? (
          <TextField
            label={t("mobile.admin.libraryVideoLink", "Video link")}
            value={f.embedUrl}
            onChangeText={(v) => set("embedUrl", v)}
            placeholder="https://www.youtube.com/watch?v=…"
            autoCapitalize="none"
            keyboardType="url"
            hint={t("mobile.admin.libraryVideoLinkHint", "YouTube, Vimeo, Loom, Dailymotion, Spotify or SoundCloud.")}
          />
        ) : (
          <View style={{ gap: spacing.sm }}>
            {clip?.kind === "UPLOAD" && clip.videoUrl && !replacingUpload ? (
              <AppText variant="caption" tone="muted">
                {clip.durationSec
                  ? t("mobile.admin.libraryCurrentVideoDuration", "Current video: {seconds}s. Upload a new one to replace it.", { seconds: Math.round(clip.durationSec) })
                  : t("mobile.admin.libraryCurrentVideo", "Current video: uploaded. Upload a new one to replace it.")}
              </AppText>
            ) : null}
            {upload ? (
              <Card color={a.color} tinted>
                <AppText variant="label">{upload.message}</AppText>
                <View style={{ height: 8, borderRadius: radius.pill, backgroundColor: colors.border, overflow: "hidden" }}>
                  <View style={{ width: `${Math.max(3, Math.min(100, upload.percent))}%`, height: "100%", backgroundColor: a.strong }} />
                </View>
                <AppText variant="caption" tone="muted">
                  {t("mobile.admin.libraryKeepOpen", "Keep this screen open — processing continues while it polls.")}
                </AppText>
              </Card>
            ) : f.videoAssetId ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <Icon name="check-circle" size={20} color={colors.success} />
                <AppText style={{ flex: 1 }}>{t("mobile.admin.libraryNewVideoReady", "New video uploaded and ready.")}</AppText>
              </View>
            ) : null}
            <Button
              title={f.videoAssetId ? t("mobile.admin.libraryChooseDifferentVideo", "Choose a different video") : t("mobile.admin.libraryChooseVideo", "Choose a video")} icon="video-library" variant="tonal" color={a.color} textColor={a.text} disabled={!!upload} onPress={() => void chooseVideo()} style={{ alignSelf: "flex-start" }} />
          </View>
        )}
      </FormSection>
    </Page>
  );
}
