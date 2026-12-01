import { useState } from "react";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { ImageField } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { heroesApi, heroesKeys, useHeroCategories } from "@/features/heroes";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, FormSection, GradientButton, Page, SelectField, StickyBar, TextField, toast } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";

/** Server rules (town-heroes.ts nominateHero). */
const MAX = { name: 120, town: 120, summary: 400, body: 8000, alt: 300 } as const;
const BODY_MIN = 20;

function Success({ hero, onAnother }: { hero: PM.TownHero; onAnother: () => void }) {
  const { spacing } = useTheme();
  const a = useArea("heroes");
  return (
    <Page area="heroes" title="Nomination sent 🎉" subtitle="Thank you for noticing the good in your town." back onBack={() => router.replace("/town-heroes")}>
      <Card color={a.color} tinted padding={spacing.xl}>
        <AppText style={{ fontSize: 48, lineHeight: 58, textAlign: "center" }} accessibilityElementsHidden importantForAccessibility="no">
          🦸💛
        </AppText>
        <AppText variant="section" align="center">
          {hero.heroName} is in review
        </AppText>
        <AppText tone="muted" align="center">
          A moderator will read your story soon. It'll appear on the wall once it's approved — we'll send you a notification. Until then only you can see it.
        </AppText>
      </Card>
      <GradientButton title="See my nomination" icon="visibility" gradient={[a.strong, a.deep]} onPress={() => router.replace(`/town-heroes/${hero.slug}`)} />
      <Button title="Back to the wall" icon="groups" variant="tonal" color={a.color} textColor={a.text} onPress={() => router.replace("/town-heroes")} />
      <Button title="Nominate someone else" icon="add" variant="ghost" color={a.text} onPress={onAnother} />
    </Page>
  );
}

export default function NominateHeroScreen() {
  const { spacing } = useTheme();
  const a = useArea("heroes");
  const qc = useQueryClient();
  const cats = useHeroCategories();

  const [heroName, setHeroName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [town, setTown] = useState("");
  const [countryId, setCountryId] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [photoAlt, setPhotoAlt] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState<PM.TownHero | null>(null);

  const t = { name: heroName.trim(), body: body.trim() };
  const dirty = !!(heroName || categoryId || town || countryId || summary || body || photoUrl);
  const blocker = !t.name
    ? "Who would you like to nominate?"
    : !categoryId
      ? "Pick what kind of thing they do."
      : t.body.length < BODY_MIN
        ? `Tell us a little about what they do — ${BODY_MIN - t.body.length} more ${BODY_MIN - t.body.length === 1 ? "character" : "characters"}.`
        : null;

  const nominate = useMutation({
    mutationFn: (b: PM.NominateTownHeroRequest) => heroesApi.nominate(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: heroesKeys.all });
      toast("Thanks — it's in review 🎉", "success");
      setSent(r.hero);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const submit = () => {
    if (blocker) return;
    setServerError(null);
    nominate.mutate({
      heroName: t.name.slice(0, MAX.name),
      categoryId,
      body: t.body.slice(0, MAX.body),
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
    if (dirty && !(await confirmAction({ title: "Discard this nomination?", message: "What you've written will be lost.", confirmText: "Discard", destructive: true }))) return;
    if (router.canGoBack()) router.back();
    else router.replace("/town-heroes");
  };

  if (sent) return <Success hero={sent} onAnother={reset} />;

  return (
    <Page
      area="heroes"
      title="Nominate a hero 🦸"
      subtitle="Someone who quietly makes your town better. A moderator reads every nomination before it goes on the wall."
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={serverError ?? blocker ?? "Ready to send ✨"} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton title="Send nomination" icon="send" loading={nominate.isPending} loadingTitle="Sending…" disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      <FormSection step={1} title="Who are they?" color={a.strong}>
        <TextField label="Their name" value={heroName} onChangeText={setHeroName} maxLength={MAX.name} placeholder="e.g. Mary O'Connor" autoCapitalize="words" />
        <SelectField
          label="What they do"
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? "Loading…" : "Choose a category"}
          error={cats.isError ? "Couldn't load the categories. Try again later." : !cats.isPending && !cats.data?.length ? "No categories yet — please try again later." : undefined}
        />
        <TextField label="Town (optional)" value={town} onChangeText={setTown} maxLength={MAX.town} placeholder="e.g. Cork" autoCapitalize="words" />
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? <Button title="No country" icon="public" variant="ghost" size="sm" color={a.text} onPress={() => setCountryId("")} style={{ alignSelf: "flex-start" }} /> : null}
      </FormSection>

      <FormSection step={2} title="Their story" hint="Markdown works: **bold**, lists, links." color={a.strong}>
        <TextField label="One-line summary (optional)" value={summary} onChangeText={setSummary} maxLength={MAX.summary} placeholder="e.g. Runs the Tuesday soup run" hint={`${summary.length}/${MAX.summary}`} />
        <TextField
          label="What do they do?"
          value={body}
          onChangeText={setBody}
          maxLength={MAX.body}
          multiline
          placeholder="Every Tuesday for ten years, Mary has…"
          hint={t.body.length < BODY_MIN ? `${t.body.length}/${BODY_MIN} characters minimum` : `${t.body.length}/${MAX.body}`}
          style={{ minHeight: 180, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={3} title="A photo" hint="Optional — only share a photo you have permission to use." color={a.strong}>
        <ImageField label="Photo" value={photoUrl} onChange={setPhotoUrl} color={a.color} aspect={[4, 3]} hint="One picture of them doing their thing." />
        {photoUrl ? <TextField label="Describe the photo" value={photoAlt} onChangeText={setPhotoAlt} maxLength={MAX.alt} placeholder="e.g. Mary at the soup van" hint="Helps people using screen readers." /> : null}
      </FormSection>

      <FormSection step={4} title="Your name" color={a.strong}>
        <Checkbox checked={isAnonymous} onChange={setIsAnonymous} label="Keep my name off it" />
        <AppText variant="caption" tone="muted">
          {isAnonymous ? "Readers will see “Nominated by a neighbour”. Moderators still see who sent it." : "Readers will see “Nominated by” with your name."}
        </AppText>
      </FormSection>
    </Page>
  );
}
