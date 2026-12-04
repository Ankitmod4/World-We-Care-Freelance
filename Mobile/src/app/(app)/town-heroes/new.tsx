import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageField } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { heroesApi, heroesKeys, useHeroCategories } from "@/features/heroes";
import { EditGate, useChanged, type Editing } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { IconBadge, AppText, Button, Card, Checkbox, FormSection, GradientButton, Page, SelectField, StickyBar, TextField, toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

/** Server rules (town-heroes.ts nominateHero). */
const MAX = { name: 120, town: 120, summary: 400, body: 8000, alt: 300 } as const;
const BODY_MIN = 20;

function Success({ hero, onAnother }: { hero: PM.TownHero; onAnother: () => void }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("heroes");
  return (
    <Page
      area="heroes"
      title={t("mobile.heroes.sentTitle", "Nomination sent")}
      subtitle={t("mobile.heroes.sentSubtitle", "Thank you for noticing the good in your town.")}
      back
      onBack={() => router.replace("/town-heroes")}
    >
      <Card color={a.color} tinted padding={spacing.xl}>
        <View style={{ alignItems: "center" }}>
          <IconBadge emoji="🦸" color={a.color} size={88} />
        </View>
        <AppText variant="section" align="center">
          {t("mobile.heroes.sentInReview", "{name} is in review", { name: hero.heroName })}
        </AppText>
        <AppText tone="muted" align="center">
          {t(
            "mobile.heroes.sentMessage",
            "A moderator will read your story soon. It'll appear on the wall once it's approved — we'll send you a notification. Until then only you can see it.",
          )}
        </AppText>
      </Card>
      <GradientButton title={t("mobile.heroes.seeMyNomination", "See my nomination")} icon="visibility" gradient={[a.strong, a.deep]} onPress={() => router.replace(`/town-heroes/${hero.slug}`)} />
      <Button title={t("mobile.heroes.backToWall", "Back to the wall")} icon="groups" variant="tonal" color={a.color} textColor={a.text} onPress={() => router.replace("/town-heroes")} />
      <Button title={t("mobile.heroes.nominateAnother", "Nominate someone else")} icon="add" variant="ghost" color={a.text} onPress={onAnother} />
    </Page>
  );
}

function HeroForm({ edit }: { edit: Editing<PM.NominateTownHeroRequest> | null }) {
  const was = edit?.values;
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("heroes");
  const qc = useQueryClient();
  const cats = useHeroCategories();

  const [heroName, setHeroName] = useState(was?.heroName ?? "");
  const [categoryId, setCategoryId] = useState(was?.categoryId ?? "");
  const [town, setTown] = useState(was?.town ?? "");
  const [countryId, setCountryId] = useState(was?.countryId ?? "");
  const [summary, setSummary] = useState(was?.summary ?? "");
  const [body, setBody] = useState(was?.body ?? "");
  const [photoUrl, setPhotoUrl] = useState<string | null>(was?.photoUrl ?? null);
  const [photoAlt, setPhotoAlt] = useState(was?.photoAlt ?? "");
  const [isAnonymous, setIsAnonymous] = useState(was?.isAnonymous ?? false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState<PM.TownHero | null>(null);

  const trimmed = { name: heroName.trim(), body: body.trim() };
  const dirty = useChanged([heroName, categoryId, town, countryId, summary, body, photoUrl, photoAlt, isAnonymous]);
  const blocker = !trimmed.name
    ? t("mobile.heroes.needName", "Who would you like to nominate?")
    : !categoryId
      ? t("mobile.heroes.needCategory", "Pick what kind of thing they do.")
      : trimmed.body.length < BODY_MIN
        ? t.plural("mobile.heroes.needBody", BODY_MIN - trimmed.body.length, {
            one: "Tell us a little about what they do — {count} more character.",
            other: "Tell us a little about what they do — {count} more characters.",
          })
        : null;

  const nominate = useMutation({
    mutationFn: (b: PM.NominateTownHeroRequest) => heroesApi.nominate(b),
    onSuccess: (r) => {
      if (edit) return edit.saved();
      void qc.invalidateQueries({ queryKey: heroesKeys.all });
      toast(t("mobile.heroes.sentToast", "Thanks — it's in review"), "success");
      setSent(r.hero);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const submit = () => {
    if (blocker) return;
    setServerError(null);
    nominate.mutate({
      editId: edit?.id,
      heroName: trimmed.name.slice(0, MAX.name),
      categoryId,
      body: trimmed.body.slice(0, MAX.body),
      town: town.trim() || null,
      countryId: countryId || null,
      photoUrl,
      photoAlt: photoUrl ? photoAlt.trim() || null : null,
      summary: summary.trim() || null,
      isAnonymous,
    });
  };

  const reset = () => {
    setHeroName("");
    setCategoryId("");
    setTown("");
    setCountryId("");
    setSummary("");
    setBody("");
    setPhotoUrl(null);
    setPhotoAlt("");
    setIsAnonymous(false);
    setServerError(null);
    setSent(null);
    nominate.reset();
  };

  const leave = async () => {
    if (
      dirty &&
      !(await confirmAction({
        title: t("mobile.heroes.discardTitle", "Discard this nomination?"),
        message: t("mobile.heroes.discardMessage", "What you've written will be lost."),
        confirmText: t("mobile.heroes.discard", "Discard"),
        destructive: true,
      }))
    )
      return;
    if (router.canGoBack()) router.back();
    else router.replace("/town-heroes");
  };

  if (sent) return <Success hero={sent} onAnother={reset} />;

  return (
    <Page
      area="heroes"
      title={edit?.title ?? t("mobile.heroes.nominateTitle", "Nominate a hero")}
      subtitle={edit?.subtitle ?? t("mobile.heroes.nominateSubtitle", "Someone who quietly makes your town better. A moderator reads every nomination before it goes on the wall.")}
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={serverError ?? blocker ?? t("mobile.heroes.readyToSend", "Ready to send")} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton
            title={edit?.button ?? t("mobile.heroes.sendNomination", "Send nomination")}
            icon="send"
            loading={nominate.isPending}
            loadingTitle={t("mobile.heroes.sending", "Sending…")}
            disabled={!!blocker}
            gradient={[a.strong, a.deep]}
            onPress={submit}
          />
        </StickyBar>
      }
    >
      <FormSection step={1} title={t("mobile.heroes.stepWho", "Who are they?")} color={a.strong}>
        <TextField
          label={t("mobile.heroes.theirName", "Their name")}
          value={heroName}
          onChangeText={setHeroName}
          maxLength={MAX.name}
          placeholder={t("mobile.heroes.theirNamePlaceholder", "e.g. Mary O'Connor")}
          autoCapitalize="words"
        />
        <SelectField
          label={t("mobile.heroes.whatTheyDo", "What they do")}
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? t("mobile.heroes.loading", "Loading…") : t("mobile.heroes.chooseCategory", "Choose a category")}
          error={
            cats.isError
              ? t("mobile.heroes.categoriesFailed", "Couldn't load the categories. Try again later.")
              : !cats.isPending && !cats.data?.length
                ? t("mobile.heroes.categoriesNone", "No categories yet — please try again later.")
                : undefined
          }
        />
        <TextField
          label={t("mobile.heroes.townOptional", "Town (optional)")}
          value={town}
          onChangeText={setTown}
          maxLength={MAX.town}
          placeholder={t("mobile.heroes.townPlaceholder", "e.g. Cork")}
          autoCapitalize="words"
        />
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? <Button title={t("mobile.heroes.noCountry", "No country")} icon="public" variant="ghost" size="sm" color={a.text} onPress={() => setCountryId("")} style={{ alignSelf: "flex-start" }} /> : null}
      </FormSection>

      <FormSection step={2} title={t("mobile.heroes.stepStory", "Their story")} hint={t("mobile.heroes.markdownHint", "Markdown works: **bold**, lists, links.")} color={a.strong}>
        <TextField
          label={t("mobile.heroes.summaryLabel", "One-line summary (optional)")}
          value={summary}
          onChangeText={setSummary}
          maxLength={MAX.summary}
          placeholder={t("mobile.heroes.summaryPlaceholder", "e.g. Runs the soup kitchen")}
          hint={t("mobile.heroes.charCount", "{used}/{max}", { used: t.number(summary.length), max: t.number(MAX.summary) })}
        />
        <TextField
          label={t("mobile.heroes.bodyLabel", "What do they do?")}
          value={body}
          onChangeText={setBody}
          maxLength={MAX.body}
          multiline
          placeholder={t("mobile.heroes.bodyPlaceholder", "Every Tuesday for ten years, Mary has…")}
          hint={
            trimmed.body.length < BODY_MIN
              ? t("mobile.heroes.bodyMinCount", "{used}/{min} characters minimum", { used: t.number(trimmed.body.length), min: t.number(BODY_MIN) })
              : t("mobile.heroes.charCount", "{used}/{max}", { used: t.number(trimmed.body.length), max: t.number(MAX.body) })
          }
          style={{ minHeight: 180, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={3} title={t("mobile.heroes.stepPhoto", "A photo")} hint={t("mobile.heroes.photoSectionHint", "Optional — only share a photo you have permission to use.")} color={a.strong}>
        <ImageField label={t("mobile.heroes.photo", "Photo")} value={photoUrl} onChange={setPhotoUrl} color={a.color} aspect={[4, 3]} hint={t("mobile.heroes.photoHint", "One picture of them doing their thing.")} />
        {photoUrl ? (
          <TextField
            label={t("mobile.heroes.photoAlt", "Describe the photo")}
            value={photoAlt}
            onChangeText={setPhotoAlt}
            maxLength={MAX.alt}
            placeholder={t("mobile.heroes.photoAltPlaceholder", "e.g. Mary at the soup van")}
            hint={t("mobile.heroes.photoAltHint", "Helps people using screen readers.")}
          />
        ) : null}
      </FormSection>

      <FormSection step={4} title={t("mobile.heroes.stepYourName", "Your name")} color={a.strong}>
        <Checkbox checked={isAnonymous} onChange={setIsAnonymous} label={t("mobile.heroes.keepNameOff", "Keep my name off it")} />
        <AppText variant="caption" tone="muted">
          {isAnonymous
            ? t("mobile.heroes.anonHint", "Readers will see “Nominated by a neighbour”. Moderators still see who sent it.")
            : t("mobile.heroes.namedHint", "Readers will see “Nominated by” with your name.")}
        </AppText>
      </FormSection>
    </Page>
  );
}

export default function HeroScreen() {
  return <EditGate<PM.NominateTownHeroRequest> kind="hero" area="heroes">{(edit) => <HeroForm edit={edit} />}</EditGate>;
}
