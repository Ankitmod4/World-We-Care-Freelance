import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, ImageField, type GalleryImage } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { contentKeys, longDate, petitionsApi, usePetitionCategories } from "@/features/content";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Button, FormSection, GradientButton, LedeInput, Page, SelectField, StickyBar, TextField, TitleInput, toast } from "@/ui";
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

export default function StartPetitionScreen() {
  const { spacing } = useTheme();
  const a = useArea("petitions");
  const qc = useQueryClient();
  const cats = usePetitionCategories();

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [body, setBody] = useState("");
  const [target, setTarget] = useState("");
  const [goal, setGoal] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [countryId, setCountryId] = useState("");
  const [closes, setCloses] = useState("");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [photos, setPhotos] = useState<GalleryImage[]>([]);
  const [serverError, setServerError] = useState<string | null>(null);

  const t = { title: title.trim(), target: target.trim(), body: body.trim() };
  const goalNum = goal.trim() ? Number(goal.trim()) : null;
  const closesDate = closes.trim() ? parseDay(closes) : null;
  const dirty = !!(title || summary || body || target || goal || categoryId || countryId || closes || coverUrl || photos.length);

  const goalError =
    goal.trim() && (!/^\d+$/.test(goal.trim()) || !goalNum || goalNum < 1 || goalNum > GOAL_MAX) ? `Use a whole number from 1 to ${GOAL_MAX.toLocaleString()}.` : undefined;
  const closesError = closes.trim() ? (!closesDate ? "Use the format YYYY-MM-DD." : closesDate.getTime() <= Date.now() ? "Pick a date in the future." : undefined) : undefined;

  const blocker = !categoryId
    ? "Choose what this petition is about."
    : t.target.length < TARGET.min
      ? "Say who this is addressed to."
      : t.title.length < TITLE.min
        ? `Give it a clear title — ${TITLE.min - t.title.length} more ${TITLE.min - t.title.length === 1 ? "character" : "characters"}.`
        : t.body.length < BODY_MIN
          ? `Explain what you're asking for — ${BODY_MIN - t.body.length} more characters.`
          : goalError
            ? `Signature goal: ${goalError}`
            : closesError
              ? `Closing date: ${closesError}`
              : null;

  const create = useMutation({
    mutationFn: (b: C.CreatePetitionRequest) => petitionsApi.create(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: contentKeys.petitions.all });
      toast("Sent for review 🎉", "success");
      // New petitions are PENDING; the creator can open their own (spec: Petitions → Detail).
      router.replace(`/petitions/${r.slug}`);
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
      target: t.target,
      goal: goalNum,
      categoryId,
      countryId: countryId || null,
      closesAt: closesDate ? closesDate.toISOString() : null,
      coverUrl,
      photos: photos.length ? photos.map((p) => ({ url: p.url, alt: p.alt?.trim() || null })) : null,
    });
  };

  const leave = async () => {
    if (dirty && !create.isSuccess && !(await confirmAction({ title: "Discard your petition?", message: "What you've written will be lost.", confirmText: "Discard", destructive: true }))) return;
    if (router.canGoBack()) router.back();
    else router.replace("/petitions");
  };

  return (
    <Page
      area="petitions"
      title="Start a petition ✊"
      subtitle="Ask for a change and gather support. A moderator reviews it before it goes live."
      back
      onBack={() => void leave()}
      footer={
        <StickyBar status={serverError ?? blocker ?? "Ready to send for review ✨"} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton title="Send for review" icon="send" loading={create.isPending} loadingTitle="Sending…" disabled={!!blocker} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      <FormSection step={1} title="What's it about?" color={a.strong}>
        <SelectField
          label="Category"
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? "Loading…" : "Choose a category"}
          error={cats.isError ? "Couldn't load the categories. Pull to refresh or try again later." : undefined}
        />
        <TextField
          label="Who is this addressed to?"
          value={target}
          onChangeText={setTarget}
          maxLength={TARGET.max}
          placeholder="e.g. Municipal Roads Department"
          hint="The person or body who can make the change."
        />
      </FormSection>

      <FormSection step={2} title="Your ask" hint="Markdown works in the body: **bold**, lists, links." color={a.strong}>
        <TitleInput label="Title" placeholder="A safe crossing near Green Park school" value={title} onChangeText={setTitle} maxLength={TITLE.max} color={a.color} />
        <LedeInput label="Summary" placeholder="One or two lines for cards (optional)" value={summary} onChangeText={setSummary} maxLength={SUMMARY_MAX} color={a.color} />
        <TextField
          label="Why it matters"
          value={body}
          onChangeText={setBody}
          multiline
          placeholder="What's happening, what you're asking for, and why it matters."
          hint={t.body.length < BODY_MIN ? `${t.body.length}/${BODY_MIN} characters minimum` : `${t.body.length} characters`}
          style={{ minHeight: 180, textAlignVertical: "top", paddingVertical: spacing.md }}
        />
      </FormSection>

      <FormSection step={3} title="Goal & deadline" hint="Both are optional." color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 160 }}>
            <TextField label="Signature goal" value={goal} onChangeText={(v) => setGoal(v.replace(/[^\d]/g, ""))} keyboardType="number-pad" placeholder="500" maxLength={7} error={goalError} />
          </View>
          <View style={{ flex: 1, minWidth: 160 }}>
            <TextField
              label="Closes on"
              value={closes}
              onChangeText={setCloses}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              error={closesError}
              hint={closesDate && !closesError ? longDate(closesDate.toISOString()) : "Leave empty to keep it open."}
            />
          </View>
        </View>
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? (
          <View style={{ flexDirection: "row" }}>
            <Button title="Any country" icon="public" variant="ghost" size="sm" color={a.text} onPress={() => setCountryId("")} />
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            Optional — leave empty if it isn't about one country.
          </AppText>
        )}
      </FormSection>

      <FormSection step={4} title="Photos" color={a.strong}>
        <ImageField label="Cover photo" value={coverUrl} onChange={setCoverUrl} color={a.color} hint="Optional — otherwise it gets a 📜 card." />
        <GalleryField value={photos} onChange={setPhotos} color={a.color} max={PHOTOS_MAX} />
      </FormSection>
    </Page>
  );
}
