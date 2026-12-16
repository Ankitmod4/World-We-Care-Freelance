/**
 * Lesson videos (worldwecare.com/src/lib/lesson-video.ts):
 *
 *  - LessonVideoPlayer: plays a VIDEO material in place. While it converts it
 *    shows how far along it is (the screen polls); a failed conversion says
 *    why. Once READY it asks for a signed address (valid a few hours, only
 *    for this member) and plays it with the shared VideoPlayer (expo-video),
 *    so no cookie is needed by the native player.
 *  - LessonVideoUpload: the teacher's "Upload a lesson video" on the
 *    materials page. Pick from the library, check the size (up to the
 *    server's limit, 500 MB), give it a title and optionally a class, then
 *    send it with progress and Cancel. The server converts it afterwards.
 */
import { useRef, useState } from "react";
import { View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { CavalryNotice } from "@/features/cavalry";
import { VideoPlayer } from "@/features/content";
import { isUploadAborted } from "@/features/media/api/xhr-upload";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, ProgressBar, SelectField, Skeleton, TextField, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { isConverting, pickLessonVideo, refreshAfterVideo, uploadLessonVideo, useLessonVideoLink, type PickedVideo } from "../curriculum-api";
import { classDay } from "../format";

/* ── playing ───────────────────────────────────────────────── */

export function LessonVideoPlayer({ courseId, material }: { courseId: string; material: Ed.Material }) {
  const { spacing, radius, gold } = useTheme();
  const t = useT();
  const v = material.video;
  const link = useLessonVideoLink(courseId, material);

  if (!v) return null;
  if (v.status === "FAILED") {
    return (
      <CavalryNotice tone="danger" icon="error-outline" title={t("mobile.edu.lessonVideo.failedTitle", "This video couldn't be prepared")}>
        {v.error ?? t("mobile.edu.lessonVideo.failed", "The teacher can remove it and upload it again.")}
      </CavalryNotice>
    );
  }
  if (isConverting(v)) {
    return (
      <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, borderWidth: 1, borderColor: gold }} accessibilityLiveRegion="polite">
        <AppText style={{ fontSize: 14.5, lineHeight: 20, fontWeight: "600" }}>{t("mobile.edu.lessonVideo.convertingTitle", "The video is being prepared")}</AppText>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {v.message || t("mobile.edu.lessonVideo.converting", "This can take a few minutes. It plays here once it's ready.")}
        </AppText>
        <ProgressBar value={Math.max(0.03, v.percent / 100)} accessibilityLabel={t("mobile.edu.lessonVideo.percentA11y", "{percent}% prepared", { percent: t.number(v.percent) })} />
      </View>
    );
  }

  const ratio = v.width && v.height ? v.width / v.height : 16 / 9;
  if (!link.data) {
    if (link.isError) {
      return (
        <CavalryNotice tone="warning" icon="error-outline" title={t("mobile.edu.lessonVideo.linkFailedTitle", "The video didn't load")}>
          {errorMessage(link.error, t("mobile.edu.lessonVideo.linkFailed", "Pull down to try again."))}
        </CavalryNotice>
      );
    }
    return (
      <View style={{ width: "100%", aspectRatio: Math.max(9 / 16, Math.min(ratio, 21 / 9)), maxHeight: 560 }}>
        <Skeleton rounded={radius.lg} style={{ height: "100%" }} />
      </View>
    );
  }
  return <VideoPlayer videoUrl={link.data.url} posterUrl={link.data.posterUrl ?? null} aspectRatio={ratio} title={material.title} color={gold} durationSec={v.durationSec} />;
}

/* ── uploading (the teacher) ───────────────────────────────── */

export interface LessonVideoUploadProps {
  /** The course's slug or id (the API takes either). */
  courseId: string;
  limits: Ed.MaterialLimits;
  /** The course's classes, for "Which class is it for?". */
  sessions: readonly Pick<Ed.Session, "id" | "title" | "startsAt" | "status">[];
  /** Another form is open, or the course has no room left. */
  disabled?: boolean;
}

export function LessonVideoUpload({ courseId, limits, sessions, disabled }: LessonVideoUploadProps) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const qc = useQueryClient();
  const [picked, setPicked] = useState<PickedVideo | null>(null);
  const [title, setTitle] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);
  const maxMb = limits.videoMaxMb || 500;
  const sending = progress !== null;

  const pick = async () => {
    let v: PickedVideo | null;
    try {
      v = await pickLessonVideo();
    } catch {
      toast(t("mobile.edu.materials.pickFailed", "Couldn't open the picker. Try again."), "error");
      return;
    }
    if (!v) return;
    if (v.sizeBytes && v.sizeBytes > maxMb * 1024 * 1024) {
      toast(t("mobile.edu.lessonVideo.tooBig", "That video is over {mb} MB. Pick a shorter one, or trim it first.", { mb: t.number(maxMb) }), "error");
      return;
    }
    setPicked(v);
    setTitle((cur) => cur || v.name.replace(/\.[^.]+$/, "").slice(0, limits.titleMax));
  };

  const reset = () => {
    setPicked(null);
    setTitle("");
    setSessionId("");
    setProgress(null);
    abort.current = null;
  };

  const send = async () => {
    if (!picked || sending) return;
    const ctrl = new AbortController();
    abort.current = ctrl;
    setProgress(0);
    try {
      await uploadLessonVideo(courseId, picked, { title, sessionId: sessionId || undefined }, { onProgress: setProgress, signal: ctrl.signal });
      toast(t("mobile.edu.lessonVideo.uploaded", "Uploaded. It's being prepared now, which can take a few minutes."), "success");
      reset();
      refreshAfterVideo(qc);
    } catch (err) {
      setProgress(null);
      if (isUploadAborted(err)) return;
      toast(errorMessage(err, t("mobile.edu.lessonVideo.uploadFailed", "The upload didn't finish. Try again.")), "error");
    }
  };

  const classOptions = sessions
    .filter((s) => s.status !== "CANCELLED")
    .map((s) => ({ value: s.id, label: `${s.title} · ${classDay(t, s.startsAt)}` }));

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <View style={{ gap: 2 }}>
        <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
          {t("mobile.edu.lessonVideo.heading", "Lesson video")}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
          {t("mobile.edu.lessonVideo.hint", "Up to {mb} MB. Only you, your enrolled students and the Education team can watch it.", { mb: t.number(maxMb) })}
        </AppText>
      </View>

      {picked ? (
        <View style={{ gap: spacing.md }}>
          <AppText style={{ fontSize: 13.5, lineHeight: 19 }} numberOfLines={2}>
            {picked.sizeBytes
              ? t("mobile.edu.lessonVideo.pickedSize", "{name} · {mb} MB", { name: picked.name, mb: t.number(picked.sizeBytes / (1024 * 1024), { maximumFractionDigits: 1 }) })
              : picked.name}
          </AppText>
          <TextField
            label={t("mobile.edu.lessonVideo.titleLabel", "Title")}
            value={title}
            onChangeText={(v) => setTitle(v.slice(0, limits.titleMax))}
            maxLength={limits.titleMax}
            editable={!sending}
          />
          {classOptions.length ? (
            <SelectField<string>
              label={t("mobile.edu.lessonVideo.classLabel", "For a class (optional)")}
              value={sessionId}
              options={classOptions}
              onChange={setSessionId}
              onClear={() => setSessionId("")}
              clearLabel={t("mobile.edu.lessonVideo.noClass", "Not for a class")}
              disabled={sending}
            />
          ) : null}
          {sending ? (
            <View style={{ gap: spacing.xs + 2 }} accessibilityLiveRegion="polite">
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                {t("mobile.edu.lessonVideo.sending", "Uploading… {percent}%", { percent: t.number(Math.round((progress ?? 0) * 100)) })}
              </AppText>
              <ProgressBar value={progress ?? 0} accessibilityLabel={t("mobile.edu.lessonVideo.sendingA11y", "Upload progress")} />
              <AppText tone="subtle" style={{ fontSize: 12.5, lineHeight: 17 }}>
                {t("mobile.edu.lessonVideo.keepOpen", "Keep the app open until it finishes.")}
              </AppText>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {sending ? (
              <Button title={t("mobile.edu.lessonVideo.cancel", "Cancel upload")} variant="secondary" size="sm" onPress={() => abort.current?.abort()} />
            ) : (
              <>
                <Button title={t("mobile.edu.lessonVideo.upload", "Upload")} icon="cloud-upload" size="sm" disabled={title.trim().length < 1} onPress={() => void send()} />
                <Button title={t("mobile.edu.lessonVideo.pickAgain", "Pick another")} variant="secondary" size="sm" onPress={() => void pick()} />
                <Button title={t("mobile.edu.lessonVideo.discard", "Cancel")} variant="ghost" size="sm" textColor={colors.textMuted} onPress={reset} />
              </>
            )}
          </View>
        </View>
      ) : (
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.edu.lessonVideo.pick", "Upload a lesson video")} icon="video-library" variant="secondary" size="sm" disabled={disabled} onPress={() => void pick()} />
        </View>
      )}
    </View>
  );
}
