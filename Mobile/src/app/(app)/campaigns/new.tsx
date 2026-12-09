import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, type GalleryImage } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { campaignsApi, contentKeys, useCampaignCategories } from "@/features/content";
import { EditGate, useChanged, type Editing } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, Page, SectionHeader, SelectField, TextField, toast } from "@/ui";
import { PhotoPick, ResultState } from "@/features/money/components/CauseKit";
import type { Content as C } from "@/types/api-types";

const TITLE = { min: 6, max: 200 };
const SUMMARY_MAX = 400;
const BODY = { min: 40, max: 40_000 };
const PHOTOS_MAX = 6;

function Submitted({ slug }: { slug: string }) {
  const t = useT();
  return (
    <ResultState
      icon="campaign"
      title={t("mobile.campaigns.sentHeading", "Thanks for starting something!")}
      message={t("mobile.campaigns.sentMessage", "Our team will review your campaign, and may add dates, a call to action and related stories. You'll get a notification when it's live.")}
    >
      <Button title={t("mobile.campaigns.seeMine", "See my campaign")} onPress={() => router.replace(`/campaigns/${slug}`)} />
      <Button title={t("mobile.campaigns.myCampaigns", "My campaigns")} variant="secondary" onPress={() => router.replace("/campaigns/mine")} />
    </ResultState>
  );
}

function CampaignForm({ edit }: { edit: Editing<C.CreateCampaignRequest> | null }) {
  const was = edit?.values;
  const { colors, spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const cats = useCampaignCategories();

  const [title, setTitle] = useState(was?.title ?? "");
  const [summary, setSummary] = useState(was?.summary ?? "");
  const [body, setBody] = useState(was?.body ?? "");
  const [categoryId, setCategoryId] = useState(was?.categoryId ?? "");
  const [countryId, setCountryId] = useState(was?.countryId ?? "");
  const [coverUrl, setCoverUrl] = useState<string | null>(was?.coverUrl ?? null);
  const [photos, setPhotos] = useState<GalleryImage[]>(was?.photos ?? []);
  const [serverError, setServerError] = useState<string | null>(null);
  const [doneSlug, setDoneSlug] = useState<string | null>(null);

  const v = { title: title.trim(), body: body.trim() };
  const dirty = useChanged([title, summary, body, categoryId, countryId, coverUrl, photos]);

  const blocker = !categoryId
    ? t("mobile.campaigns.errCategory", "Choose what this campaign is about.")
    : v.title.length < TITLE.min
      ? t.plural("mobile.campaigns.errTitleShort", TITLE.min - v.title.length, { one: "Give it a clear title — {count} more character.", other: "Give it a clear title — {count} more characters." })
      : v.body.length < BODY.min
        ? t.plural("mobile.campaigns.errBodyShort", BODY.min - v.body.length, { one: "Explain what it's for — {count} more character.", other: "Explain what it's for — {count} more characters." })
        : v.body.length > BODY.max
          ? t.plural("mobile.campaigns.errBodyLong", v.body.length - BODY.max, { one: "The story is {count} character too long.", other: "The story is {count} characters too long." })
          : null;

  const create = useMutation({
    mutationFn: (b: C.CreateCampaignRequest) => campaignsApi.create(b),
    onSuccess: (r) => {
      if (edit) return edit.saved();
      void qc.invalidateQueries({ queryKey: contentKeys.campaigns.all });
      const tt = getT();
      toast(tt("mobile.campaigns.sentToast", "Sent for review"), "success");
      setDoneSlug(r.slug);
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
      categoryId,
      countryId: countryId || null,
      coverUrl,
      photos: photos.length ? photos.map((p) => ({ url: p.url, alt: p.alt?.trim() || null })) : null,
    });
  };

  const leave = async () => {
    if (
      dirty &&
      !(await confirmAction({
        title: t("mobile.campaigns.discardTitle", "Discard your campaign?"),
        message: t("mobile.campaigns.discardMessage", "What you've written will be lost."),
        confirmText: t("mobile.campaigns.discard", "Discard"),
        destructive: true,
      }))
    )
      return;
    if (router.canGoBack()) router.back();
    else router.replace("/campaigns");
  };

  if (doneSlug) return <Submitted slug={doneSlug} />;

  const status = serverError ?? (blocker && dirty ? blocker : null);

  return (
    <Page area="campaigns" title={edit?.title ?? t("mobile.campaigns.submitTitle", "Submit a campaign")} subtitle={edit?.subtitle} back close onBack={() => void leave()}>
      <PhotoPick value={coverUrl} onChange={setCoverUrl} label={t("mobile.campaigns.coverLabel", "Cover photo")} />
      <View style={{ gap: spacing.md }}>
        <TextField
          label={t("mobile.campaigns.nameLabel", "Campaign name")}
          value={title}
          onChangeText={setTitle}
          maxLength={TITLE.max}
          placeholder={t("mobile.campaigns.titlePlaceholder", "No one eats alone")}
        />
        <TextField
          label={t("mobile.campaigns.storyLabel", "The story")}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={BODY.max + 1000}
          placeholder={t("mobile.campaigns.bodyPlaceholder", "This winter we want every neighbour to have somewhere warm to share a meal…")}
          hint={
            v.body.length < BODY.min
              ? t("mobile.campaigns.bodyMinHint", "{count}/{min} characters minimum", { count: t.number(v.body.length), min: BODY.min })
              : `${t.number(v.body.length)} / ${t.number(BODY.max)}`
          }
          style={{ minHeight: 140, textAlignVertical: "top" }}
        />
        <SelectField
          label={t("mobile.campaigns.categoryLabel", "Category")}
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? t("mobile.campaigns.loading", "Loading…") : t("mobile.campaigns.chooseCategory", "Choose a category")}
          error={cats.isError ? t("mobile.campaigns.categoriesError", "Couldn't load the categories. Try again later.") : undefined}
        />
        <TextField
          label={t("mobile.campaigns.summaryLabel", "Summary")}
          value={summary}
          onChangeText={setSummary}
          maxLength={SUMMARY_MAX}
          multiline
          placeholder={t("mobile.campaigns.summaryPlaceholder", "One or two lines for cards (optional)")}
          style={{ minHeight: 48, textAlignVertical: "top" }}
        />
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? (
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.campaigns.everywhere", "Everywhere")} icon="public" variant="ghost" size="sm" onPress={() => setCountryId("")} />
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.campaigns.countryHint", "Optional — leave empty to show it everywhere.")}
          </AppText>
        )}
      </View>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.campaigns.stepPhotos", "Photos")} />
        <GalleryField value={photos} onChange={setPhotos} color={colors.accent} max={PHOTOS_MAX} />
      </View>

      <View style={{ gap: spacing.sm }}>
        {status ? (
          <AppText variant="caption" tone={serverError ? "danger" : "muted"} align="center" accessibilityLiveRegion="polite">
            {status}
          </AppText>
        ) : null}
        <Button
          title={edit?.button ?? t("mobile.campaigns.sendForReview", "Send for review")}
          loading={create.isPending}
          loadingTitle={t("mobile.campaigns.sending", "Sending…")}
          disabled={!!blocker}
          onPress={submit}
          accessibilityHint={blocker ?? undefined}
        />
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.campaigns.teamAddsHint", "Dates, the action button, a chat room and linked stories are added by our team when it's approved.")}
        </AppText>
      </View>
    </Page>
  );
}

export default function CampaignScreen() {
  return <EditGate<C.CreateCampaignRequest> kind="campaign" area="campaigns">{(edit) => <CampaignForm edit={edit} />}</EditGate>;
}
