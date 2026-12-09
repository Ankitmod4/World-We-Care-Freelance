import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CountryPicker } from "@/features/auth";
import { heroesApi, heroesKeys, useHeroCategories } from "@/features/heroes";
import { ChoiceChips, MoreDetails, PhotoDrop } from "@/features/places";
import { EditGate, useChanged, type Editing } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, Card, Icon, IconBadge, Page, TextField, Toggle, toast, useCardLook } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

/** Server rules (town-heroes.ts nominateHero). */
const MAX = { name: 120, town: 120, summary: 400, body: 8000, alt: 300 } as const;
const BODY_MIN = 20;

function Success({ hero, onAnother }: { hero: PM.TownHero; onAnother: () => void }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <Page area="heroes" title={t("mobile.heroes.sentTitle", "Nomination sent")} back close onBack={() => router.replace("/town-heroes")}>
      <Card padding={spacing.xl} style={{ alignItems: "center", gap: spacing.md }}>
        <IconBadge emoji="🦸" size={88} />
        <AppText variant="emptyTitle" align="center">
          {t("mobile.heroes.sentInReview", "{name} is in review", { name: hero.heroName })}
        </AppText>
        <AppText tone="muted" align="center">
          {t(
            "mobile.heroes.sentMessage",
            "A moderator will read your story soon. It'll appear on the wall once it's approved — we'll send you a notification. Until then only you can see it.",
          )}
        </AppText>
      </Card>
      <Button title={t("mobile.heroes.seeMyNomination", "See my nomination")} onPress={() => router.replace(`/town-heroes/${hero.slug}`)} />
      <Button title={t("mobile.heroes.backToWall", "Back to the wall")} variant="secondary" onPress={() => router.replace("/town-heroes")} />
      <Button title={t("mobile.heroes.nominateAnother", "Nominate someone else")} variant="ghost" onPress={onAnother} />
    </Page>
  );
}

function HeroForm({ edit }: { edit: Editing<PM.NominateTownHeroRequest> | null }) {
  const was = edit?.values;
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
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
  const [more, setMore] = useState(() => !!(was && (was.countryId || was.summary)));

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

  const status = serverError ?? (blocker && dirty ? blocker : null);

  return (
    <Page area="heroes" title={edit?.title ?? t("mobile.heroes.nominateTitle", "Nominate a hero")} back close onBack={() => void leave()}>
      <View style={{ gap: spacing.md, marginTop: -spacing.sm }}>
        <AppText tone="muted" style={{ fontSize: 14.5, lineHeight: 21 }}>
          {edit?.subtitle ?? t("mobile.heroes.nominateLead", "Our team checks every nomination before it goes live.")}
        </AppText>

        <PhotoDrop label={t("mobile.heroes.addTheirPhoto", "+ Add their photo")} value={photoUrl} onChange={setPhotoUrl} aspect={[4, 3]} />
        {photoUrl ? (
          <TextField
            label={t("mobile.heroes.photoAlt", "Describe the photo")}
            value={photoAlt}
            onChangeText={setPhotoAlt}
            maxLength={MAX.alt}
            placeholder={t("mobile.heroes.photoAltPlaceholder", "e.g. Mary at the soup van")}
            hint={t("mobile.heroes.photoAltHint", "Helps people using screen readers. Only share a photo you have permission to use.")}
          />
        ) : null}

        <TextField
          label={t("mobile.heroes.whoNominating", "Who are you nominating?")}
          value={heroName}
          onChangeText={setHeroName}
          maxLength={MAX.name}
          placeholder={t("mobile.heroes.theirNamePlaceholder", "e.g. Mary O'Connor")}
          autoCapitalize="words"
        />
        <TextField
          label={t("mobile.heroes.where", "Where")}
          value={town}
          onChangeText={setTown}
          maxLength={MAX.town}
          placeholder={t("mobile.heroes.townPlaceholder", "e.g. Cork")}
          autoCapitalize="words"
          leading={<Icon name="place" size={20} color={colors.textMuted} />}
        />
        <TextField
          label={t("mobile.heroes.whyThem", "Why them?")}
          value={body}
          onChangeText={setBody}
          maxLength={MAX.body}
          multiline
          placeholder={t("mobile.heroes.bodyPlaceholder", "Every Tuesday for ten years, Mary has…")}
          hint={
            trimmed.body.length < BODY_MIN
              ? t("mobile.heroes.bodyMinCount", "{used}/{min} characters minimum", { used: t.number(trimmed.body.length), min: t.number(BODY_MIN) })
              : t("mobile.heroes.charCountMarkdown", "{used}/{max} · Markdown works: **bold**, lists, links.", { used: t.number(trimmed.body.length), max: t.number(MAX.body) })
          }
        />

        {cats.isError || (!cats.isPending && !cats.data?.length) ? (
          <AppText variant="caption" tone="danger">
            {cats.isError ? t("mobile.heroes.categoriesFailed", "Couldn't load the categories. Try again later.") : t("mobile.heroes.categoriesNone", "No categories yet — please try again later.")}
          </AppText>
        ) : (
          <ChoiceChips label={t("mobile.heroes.whatTheyDo", "What they do")} options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name }))} value={categoryId} onChange={setCategoryId} />
        )}

        <MoreDetails
          title={t("mobile.heroes.moreDetails", "More details")}
          hint={t("mobile.heroes.moreDetailsHint", "Country and a one-line summary")}
          open={more}
          onToggle={() => setMore((x) => !x)}
        >
          <CountryPicker value={countryId} onChange={setCountryId} />
          {countryId ? <Button title={t("mobile.heroes.noCountry", "No country")} icon="public" variant="ghost" size="sm" onPress={() => setCountryId("")} style={{ alignSelf: "flex-start" }} /> : null}
          <TextField
            label={t("mobile.heroes.summaryLabel", "One-line summary (optional)")}
            value={summary}
            onChangeText={setSummary}
            maxLength={MAX.summary}
            placeholder={t("mobile.heroes.summaryPlaceholder", "e.g. Runs the soup kitchen")}
            hint={t("mobile.heroes.charCount", "{used}/{max}", { used: t.number(summary.length), max: t.number(MAX.summary) })}
          />
        </MoreDetails>

        <View style={{ ...card, borderRadius: 18, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm + 2 }}>
          <View style={{ flex: 1, gap: 1 }}>
            <AppText variant="label">{t("mobile.heroes.keepNameOff", "Keep my name off it")}</AppText>
            <AppText variant="caption" tone="muted">
              {isAnonymous
                ? t("mobile.heroes.anonHint", "Readers will see “Nominated by a neighbour”. Moderators still see who sent it.")
                : t("mobile.heroes.namedHint", "Readers will see “Nominated by” with your name.")}
            </AppText>
          </View>
          <Toggle value={isAnonymous} onValueChange={setIsAnonymous} accessibilityLabel={t("mobile.heroes.keepNameOff", "Keep my name off it")} />
        </View>

        {status ? (
          <AppText variant="caption" align="center" style={{ color: serverError ? colors.danger : colors.textMuted, fontWeight: "600" }} accessibilityLiveRegion="polite">
            {status}
          </AppText>
        ) : null}
        <Button
          title={edit?.button ?? t("mobile.heroes.sendForReview", "Send for review")}
          loading={nominate.isPending}
          loadingTitle={t("mobile.heroes.sending", "Sending…")}
          disabled={!!blocker}
          onPress={submit}
          accessibilityHint={blocker ?? undefined}
        />
      </View>
    </Page>
  );
}

export default function HeroScreen() {
  return <EditGate<PM.NominateTownHeroRequest> kind="hero" area="heroes">{(edit) => <HeroForm edit={edit} />}</EditGate>;
}
