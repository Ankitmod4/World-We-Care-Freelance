import { useCallback, useRef, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, ImageField, type GalleryImage } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { contentKeys, petitionsApi, usePetitionCategories } from "@/features/content";
import { GratitudeVideoField } from "@/features/feed/components/GratitudeVideoField";
import { EditGate, useChanged, type Editing } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, DateTimeField, FormSection, GradientButton, LedeInput, Page, SelectField, StickyBar, TextField, TitleInput, dateToWallDay, toast } from "@/ui";
import type { Content as C } from "@/types/api-types";

const TITLE = { min: 6, max: 200 };
const TARGET = { min: 2, max: 200 };
const SUMMARY_MAX = 400;
const BODY_MIN = 40;
const GOAL_MAX = 1_000_000;
const PHOTOS_MAX = 6;

/** "2027-01-31" → end of that day in local time, or null when not a real date. */
function parseDay(s: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(y, mo - 1, d, 23, 59, 59);
  return date.getFullYear() === y && date.getMonth() === mo - 1 && date.getDate() === d ? date : null;
}

function PetitionForm({ edit }: { edit: Editing<C.CreatePetitionRequest> | null }) {
  const was = edit?.values;
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const qc = useQueryClient();
  const cats = usePetitionCategories();

  const [title, setTitle] = useState(was?.title ?? "");
  const [summary, setSummary] = useState(was?.summary ?? "");
  const [body, setBody] = useState(was?.body ?? "");
  const [target, setTarget] = useState(was?.target ?? "");
  const [goal, setGoal] = useState(was?.goal ? String(was.goal) : "");
  const [categoryId, setCategoryId] = useState(was?.categoryId ?? "");
  const [countryId, setCountryId] = useState(was?.countryId ?? "");
  const [closes, setCloses] = useState(was?.closesAt ? dateToWallDay(new Date(was.closesAt)) : "");
  const [coverUrl, setCoverUrl] = useState<string | null>(was?.coverUrl ?? null);
  const [photos, setPhotos] = useState<GalleryImage[]>(was?.photos ?? []);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  // Once the petition is created the video belongs to it; until then leaving discards the upload.
  const committed = useRef(false);
  const isCommitted = useCallback(() => committed.current, []);
  const [serverError, setServerError] = useState<string | null>(null);

  const v = { title: title.trim(), target: target.trim(), body: body.trim() };
  const goalNum = goal.trim() ? Number(goal.trim()) : null;
  const closesDate = closes.trim() ? parseDay(closes) : null;
  const dirty = useChanged([title, summary, body, target, goal, categoryId, countryId, closes, coverUrl, photos, videoId, videoBusy]);

  const goalError =
    goal.trim() && (!/^\d+$/.test(goal.trim()) || !goalNum || goalNum < 1 || goalNum > GOAL_MAX)
      ? t("mobile.petitions.goalError", "Use a whole number from 1 to {max}.", { max: t.number(GOAL_MAX) })
      : undefined;
  const closesError = closesDate
    ? closesDate.getTime() <= Date.now()
      ? t("mobile.petitions.closesPastError", "Pick a date in the future.")
      : undefined
    : undefined;

  const blocker = !categoryId
    ? t("mobile.petitions.errCategory", "Choose what this petition is about.")
    : v.target.length < TARGET.min
      ? t("mobile.petitions.errTarget", "Say who this is addressed to.")
      : v.title.length < TITLE.min
        ? t.plural("mobile.petitions.errTitleShort", TITLE.min - v.title.length, { one: "Give it a clear title — {count} more character.", other: "Give it a clear title — {count} more characters." })
        : v.body.length < BODY_MIN
          ? t.plural("mobile.petitions.errBodyShort", BODY_MIN - v.body.length, { one: "Explain what you're asking for — {count} more character.", other: "Explain what you're asking for — {count} more characters." })
          : goalError
            ? t("mobile.petitions.errGoal", "Signature goal: {error}", { error: goalError })
            : closesError
              ? t("mobile.petitions.errCloses", "Closing date: {error}", { error: closesError })
              : videoBusy
                ? t("mobile.petitions.errVideoBusy", "Your video is still processing — wait for it to finish.")
                : null;

  const create = useMutation({
    mutationFn: (b: C.CreatePetitionRequest) => petitionsApi.create(b),
    onSuccess: (r) => {
      committed.current = true;
      if (edit) return edit.saved();
      void qc.invalidateQueries({ queryKey: contentKeys.petitions.all });
      const tt = getT();
      toast(tt("mobile.petitions.sentForReview", "Sent for review"), "success");
      // New petitions are PENDING; the creator can open their own (spec: Petitions → Detail).
      router.replace(`/petitions/${r.slug}`);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const submit = () => {
    if (blocker) return;
    setServerError(null);
    create.mutate({
      editId: edit?.id,
      title: v.title,
      summary: summary.trim() || null,
      body: v.body,
      target: v.target,
      goal: goalNum,
      categoryId,
      countryId: countryId || null,
      closesAt: closesDate ? closesDate.toISOString() : null,
      coverUrl,
      photos: photos.length ? photos.map((p) => ({ url: p.url, alt: p.alt?.trim() || null })) : null,
      // Only the id of a READY upload is sent, never its URL.
      // An edit without a new one keeps the video it has.
      ...(edit && !videoId ? {} : { videoAssetId: videoId }),
    });
  };

  const leave = async () => {
    if (
      dirty &&
      !create.isSuccess &&
      !(await confirmAction({
        title: t("mobile.petitions.discardTitle", "Discard your petition?"),
        message: t("mobile.petitions.discardMessage", "What you've written will be lost."),
        confirmText: t("mobile.petitions.discard", "Discard"),
        destructive: true,
      }))
    )
      return;
    if (router.canGoBack()) router.back();
    else router.replace("/petitions");
  };

  return (
    <Page
      area="petitions"
      title={edit?.title ?? t("mobile.petitions.newTitle", "Start a petition")}
      subtitle={edit?.subtitle ?? t("mobile.petitions.newSubtitle", "Ask for a change and gather support. A moderator reviews it before it goes live.")}
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={serverError ?? blocker ?? t("mobile.petitions.ready", "Ready to send for review")} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton title={edit?.button ?? t("mobile.petitions.sendForReview", "Send for review")} icon="send" loading={create.isPending} loadingTitle={t("mobile.petitions.sending", "Sending…")} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      <FormSection step={1} title={t("mobile.petitions.stepAbout", "What's it about?")} color={a.strong}>
        <SelectField
          label={t("mobile.petitions.categoryLabel", "Category")}
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? t("mobile.petitions.loading", "Loading…") : t("mobile.petitions.chooseCategory", "Choose a category")}
          error={cats.isError ? t("mobile.petitions.categoriesError", "Couldn't load the categories. Pull to refresh or try again later.") : undefined}
        />
        <TextField
          label={t("mobile.petitions.targetLabel", "Who is this addressed to?")}
          value={target}
          onChangeText={setTarget}
          maxLength={TARGET.max}
          placeholder={t("mobile.petitions.targetPlaceholder", "e.g. City Roads Department")}
          hint={t("mobile.petitions.targetHint", "The person or body who can make the change.")}
        />
      </FormSection>

      <FormSection step={2} title={t("mobile.petitions.stepAsk", "Your ask")} hint={t("mobile.petitions.stepAskHint", "Markdown works in the body: **bold**, lists, links.")} color={a.strong}>
        <TitleInput label={t("mobile.petitions.titleLabel", "Title")} placeholder={t("mobile.petitions.titlePlaceholder", "A safe crossing near Green Park school")} value={title} onChangeText={setTitle} maxLength={TITLE.max} color={a.color} />
        <LedeInput label={t("mobile.petitions.summaryLabel", "Summary")} placeholder={t("mobile.petitions.summaryPlaceholder", "One or two lines for cards (optional)")} value={summary} onChangeText={setSummary} maxLength={SUMMARY_MAX} color={a.color} />
        <TextField
          label={t("mobile.petitions.bodyLabel", "Why it matters")}
          value={body}
          onChangeText={setBody}
          multiline
          placeholder={t("mobile.petitions.bodyPlaceholder", "What's happening, what you're asking for, and why it matters.")}
          hint={
            v.body.length < BODY_MIN
              ? t("mobile.petitions.bodyMinHint", "{count}/{min} characters minimum", { count: t.number(v.body.length), min: BODY_MIN })
              : t.plural("mobile.petitions.bodyCount", v.body.length, { one: "{count} character", other: "{count} characters" })
          }
          style={{ minHeight: 180, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={3} title={t("mobile.petitions.stepGoal", "Goal & deadline")} hint={t("mobile.petitions.stepGoalHint", "Both are optional.")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <TextField label={t("mobile.petitions.goalLabel", "Signature goal")} value={goal} onChangeText={(v) => setGoal(v.replace(/[^\d]/g, ""))} keyboardType="number-pad" placeholder="500" maxLength={7} error={goalError} />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <DateTimeField
              label={t("mobile.petitions.closesLabel", "Closes on")}
              mode="date"
              value={closesDate}
              onChange={(d) => setCloses(d ? dateToWallDay(d) : "")}
              minimumDate={new Date()}
              color={a.strong}
              clearable
              placeholder={t("mobile.petitions.closesPlaceholder", "Pick a date")}
              error={closesError}
              hint={closes ? undefined : t("mobile.petitions.closesHint", "Leave empty to keep it open.")}
            />
          </View>
        </View>
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? (
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.petitions.anyCountry", "Any country")} icon="public" variant="ghost" size="sm" color={a.text} onPress={() => setCountryId("")} />
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.petitions.countryHint", "Optional — leave empty if it isn't about one country.")}
          </AppText>
        )}
      </FormSection>

      <FormSection step={4} title={t("mobile.petitions.stepMedia", "Photos & video")} hint={t("mobile.petitions.stepMediaHint", "Optional. A short video can make the case better than words.")} color={a.strong}>
        <ImageField
          label={t("mobile.petitions.coverLabel", "Cover photo")}
          value={coverUrl}
          onChange={setCoverUrl}
          color={a.color}
          hint={t("mobile.petitions.coverHint", "Optional — otherwise it gets an illustrated card.")}
        />
        <GalleryField value={photos} onChange={setPhotos} color={a.color} max={PHOTOS_MAX} />
        <AppText variant="label">{was?.videoAssetId ? t("mobile.petitions.videoReplaceLabel", "Replace your video (optional)") : t("mobile.petitions.videoLabel", "Video (optional)")}</AppText>
        <GratitudeVideoField onChange={setVideoId} onBusyChange={setVideoBusy} isCommitted={isCommitted} color={a.color} textColor={a.text} />
      </FormSection>
    </Page>
  );
}

export default function PetitionScreen() {
  return <EditGate<C.CreatePetitionRequest> kind="petition" area="petitions">{(edit) => <PetitionForm edit={edit} />}</EditGate>;
}
