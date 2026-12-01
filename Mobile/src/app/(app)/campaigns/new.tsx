import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, ImageField, type GalleryImage } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { campaignsApi, contentKeys, useCampaignCategories } from "@/features/content";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, Card, FormSection, GradientButton, LedeInput, Page, SelectField, StickyBar, TextField, TitleInput, toast } from "@/ui";
import type { Content as C } from "@/types/api-types";

const TITLE = { min: 6, max: 200 };
const SUMMARY_MAX = 400;
const BODY = { min: 40, max: 40_000 };
const PHOTOS_MAX = 6;

function Submitted({ slug }: { slug: string }) {
  const { spacing } = useTheme();
  const a = useArea("campaigns");
  return (
    <Page area="campaigns" title="Sent for review 🎉" back onBack={() => router.replace("/campaigns")}>
      <Card color={a.color} tinted padding={spacing.xl} style={{ alignItems: "center", gap: spacing.md }}>
        <AppText style={{ fontSize: 48, lineHeight: 58 }} accessibilityElementsHidden importantForAccessibility="no">
          📣
        </AppText>
        <AppText variant="heading" align="center">
          Thanks for starting something!
        </AppText>
        <AppText tone="muted" align="center">
          Our team will review your campaign, and may add dates, a call to action and related stories. You'll get a notification when it's live.
        </AppText>
        <View style={{ alignSelf: "stretch", gap: spacing.sm }}>
          <GradientButton title="See my campaign" icon="visibility" gradient={[a.strong, a.deep]} onPress={() => router.replace(`/campaigns/${slug}`)} />
          <Button title="My campaigns" icon="folder-open" variant="secondary" color={a.color} textColor={a.text} onPress={() => router.replace("/campaigns/mine")} />
        </View>
      </Card>
    </Page>
  );
}

export default function SubmitCampaignScreen() {
  const { spacing } = useTheme();
  const a = useArea("campaigns");
  const qc = useQueryClient();
  const cats = useCampaignCategories();

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [countryId, setCountryId] = useState("");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [photos, setPhotos] = useState<GalleryImage[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);
  const [doneSlug, setDoneSlug] = useState<string | null>(null);

  const t = { title: title.trim(), body: body.trim() };
  const dirty = !!(title || summary || body || categoryId || countryId || coverUrl || photos.length);

  const blocker = !categoryId
    ? "Choose what this campaign is about."
    : t.title.length < TITLE.min
      ? `Give it a clear title — ${TITLE.min - t.title.length} more ${TITLE.min - t.title.length === 1 ? "character" : "characters"}.`
      : t.body.length < BODY.min
        ? `Explain what it's for — ${BODY.min - t.body.length} more characters.`
        : t.body.length > BODY.max
          ? `The story is ${(t.body.length - BODY.max).toLocaleString()} characters too long.`
          : null;

  const create = useMutation({
    mutationFn: (b: C.CreateCampaignRequest) => campaignsApi.create(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: contentKeys.campaigns.all });
      toast("Sent for review 🎉", "success");
      setDoneSlug(r.slug);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const submit = () => {
    if (blocker) return;
    setServerError(null);
    create.mutate({
      title: t.title,
      summary: summary.trim() || null,
      body: t.body,
      categoryId,
      countryId: countryId || null,
      coverUrl,
      photos: photos.length ? photos.map((p) => ({ url: p.url, alt: p.alt?.trim() || null })) : null,
    });
  };

  const leave = async () => {
    if (dirty && !(await confirmAction({ title: "Discard your campaign?", message: "What you've written will be lost.", confirmText: "Discard", destructive: true }))) return;
    if (router.canGoBack()) router.back();
    else router.replace("/campaigns");
  };

  if (doneSlug) return <Submitted slug={doneSlug} />;

  return (
    <Page
      area="campaigns"
      title="Start a campaign 📣"
      subtitle="Pitch a cause. Our team reviews it and helps it launch."
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={serverError ?? blocker ?? "Ready to send for review ✨"} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton title="Send for review" icon="send" loading={create.isPending} loadingTitle="Sending…" disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      <FormSection step={1} title="The basics" color={a.strong}>
        <SelectField
          label="Category"
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? "Loading…" : "Choose a category"}
          error={cats.isError ? "Couldn't load the categories. Try again later." : undefined}
        />
        <TitleInput label="Title" placeholder="No one eats alone" value={title} onChangeText={setTitle} maxLength={TITLE.max} color={a.color} />
        <LedeInput label="Summary" placeholder="One or two lines for cards (optional)" value={summary} onChangeText={setSummary} maxLength={SUMMARY_MAX} color={a.color} />
      </FormSection>

      <FormSection step={2} title="The story" hint="What is it for, and what do you want to happen? Markdown works: **bold**, lists, links." color={a.strong}>
        <TextField
          label="Body"
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={BODY.max + 1000}
          placeholder="This winter we want every neighbour to have somewhere warm to share a meal…"
          hint={t.body.length < BODY.min ? `${t.body.length}/${BODY.min} characters minimum` : `${t.body.length.toLocaleString()} / ${BODY.max.toLocaleString()}`}
          style={{ minHeight: 200, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={3} title="Where" color={a.strong}>
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? (
          <View style={{ flexDirection: "row" }}>
            <Button title="Everywhere" icon="public" variant="ghost" size="sm" color={a.text} onPress={() => setCountryId("")} />
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            Optional — leave empty to show it everywhere.
          </AppText>
        )}
      </FormSection>

      <FormSection step={4} title="Photos" color={a.strong}>
        <ImageField label="Cover photo" value={coverUrl} onChange={setCoverUrl} color={a.color} hint="Optional — otherwise it gets a 📣 card." />
        <GalleryField value={photos} onChange={setPhotos} color={a.color} max={PHOTOS_MAX} />
      </FormSection>

      <AppText variant="caption" tone="muted" align="center">
        Dates, the action button, a chat room and linked stories are added by our team when it's approved.
      </AppText>
    </Page>
  );
}
