import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, ImageField, type GalleryImage } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { campaignsApi, contentKeys, useCampaignCategories } from "@/features/content";
import { EditGate, useChanged, type Editing } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { IconBadge, AppText, Button, Card, FormSection, GradientButton, LedeInput, Page, SelectField, StickyBar, TextField, TitleInput, toast } from "@/ui";
import type { Content as C } from "@/types/api-types";

const TITLE = { min: 6, max: 200 };
const SUMMARY_MAX = 400;
const BODY = { min: 40, max: 40_000 };
const PHOTOS_MAX = 6;

function Submitted({ slug }: { slug: string }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
  return (
    <Page area="campaigns" title={t("mobile.campaigns.sentTitle", "Sent for review")} back onBack={() => router.replace("/campaigns")}>
      <Card color={a.color} tinted padding={spacing.xl} style={{ alignItems: "center", gap: spacing.md }}>
        <IconBadge emoji="📣" color={a.color} size={88} />
        <AppText variant="heading" align="center">
          {t("mobile.campaigns.sentHeading", "Thanks for starting something!")}
        </AppText>
        <AppText tone="muted" align="center">
          {t("mobile.campaigns.sentMessage", "Our team will review your campaign, and may add dates, a call to action and related stories. You'll get a notification when it's live.")}
        </AppText>
        <View style={{ alignSelf: "stretch", gap: spacing.sm }}>
          <GradientButton title={t("mobile.campaigns.seeMine", "See my campaign")} icon="visibility" gradient={[a.strong, a.deep]} onPress={() => router.replace(`/campaigns/${slug}`)} />
          <Button title={t("mobile.campaigns.myCampaigns", "My campaigns")} icon="folder-open" variant="secondary" color={a.color} textColor={a.text} onPress={() => router.replace("/campaigns/mine")} />
        </View>
      </Card>
    </Page>
  );
}

function CampaignForm({ edit }: { edit: Editing<C.CreateCampaignRequest> | null }) {
  const was = edit?.values;
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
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

  return (
    <Page
      area="campaigns"
      title={edit?.title ?? t("mobile.campaigns.newTitle", "Start a campaign")}
      subtitle={edit?.subtitle ?? t("mobile.campaigns.newSubtitle", "Pitch a cause. Our team reviews it and helps it launch.")}
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={serverError ?? blocker ?? t("mobile.campaigns.ready", "Ready to send for review")} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton title={edit?.button ?? t("mobile.campaigns.sendForReview", "Send for review")} icon="send" loading={create.isPending} loadingTitle={t("mobile.campaigns.sending", "Sending…")} disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      <FormSection step={1} title={t("mobile.campaigns.stepBasics", "The basics")} color={a.strong}>
        <SelectField
          label={t("mobile.campaigns.categoryLabel", "Category")}
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? t("mobile.campaigns.loading", "Loading…") : t("mobile.campaigns.chooseCategory", "Choose a category")}
          error={cats.isError ? t("mobile.campaigns.categoriesError", "Couldn't load the categories. Try again later.") : undefined}
        />
        <TitleInput label={t("mobile.campaigns.titleLabel", "Title")} placeholder={t("mobile.campaigns.titlePlaceholder", "No one eats alone")} value={title} onChangeText={setTitle} maxLength={TITLE.max} color={a.color} />
        <LedeInput label={t("mobile.campaigns.summaryLabel", "Summary")} placeholder={t("mobile.campaigns.summaryPlaceholder", "One or two lines for cards (optional)")} value={summary} onChangeText={setSummary} maxLength={SUMMARY_MAX} color={a.color} />
      </FormSection>

      <FormSection
        step={2}
        title={t("mobile.campaigns.stepStory", "The story")}
        hint={t("mobile.campaigns.stepStoryHint", "What is it for, and what do you want to happen? Markdown works: **bold**, lists, links.")}
        color={a.strong}
      >
        <TextField
          label={t("mobile.campaigns.bodyLabel", "Body")}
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
          style={{ minHeight: 200, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={3} title={t("mobile.campaigns.stepWhere", "Where")} color={a.strong}>
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? (
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.campaigns.everywhere", "Everywhere")} icon="public" variant="ghost" size="sm" color={a.text} onPress={() => setCountryId("")} />
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.campaigns.countryHint", "Optional — leave empty to show it everywhere.")}
          </AppText>
        )}
      </FormSection>

      <FormSection step={4} title={t("mobile.campaigns.stepPhotos", "Photos")} color={a.strong}>
        <ImageField
          label={t("mobile.campaigns.coverLabel", "Cover photo")}
          value={coverUrl}
          onChange={setCoverUrl}
          color={a.color}
          hint={t("mobile.campaigns.coverHint", "Optional — otherwise it gets an illustrated card.")}
        />
        <GalleryField value={photos} onChange={setPhotos} color={a.color} max={PHOTOS_MAX} />
      </FormSection>

      <AppText variant="caption" tone="muted" align="center">
        {t("mobile.campaigns.teamAddsHint", "Dates, the action button, a chat room and linked stories are added by our team when it's approved.")}
      </AppText>
    </Page>
  );
}

export default function CampaignScreen() {
  return <EditGate<C.CreateCampaignRequest> kind="campaign" area="campaigns">{(edit) => <CampaignForm edit={edit} />}</EditGate>;
}
