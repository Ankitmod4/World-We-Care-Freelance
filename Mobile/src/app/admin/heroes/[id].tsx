import { useMemo } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import {
  adminKey,
  categoriesAdmin,
  heroesAdmin,
  humanize,
  ImageField,
  statusColor,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
} from "@/features/admin";
import { useCountries } from "@/features/auth";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  EmptyState,
  FormSection,
  GradientButton,
  LedeInput,
  Page,
  promptText,
  SelectField,
  StatusPill,
  StickyBar,
  TextField,
  TitleInput,
} from "@/ui";
import type { AdminContent } from "@/types/api-types";

interface Form {
  heroName: string;
  town: string;
  countryId: string;
  categoryId: string;
  photoUrl: string | null;
  photoAlt: string;
  summary: string;
  body: string;
  isFeatured: boolean;
}

const EMPTY: Form = { heroName: "", town: "", countryId: "", categoryId: "", photoUrl: null, photoAlt: "", summary: "", body: "", isFeatured: false };

/** There's no single-hero admin endpoint, so the hero comes from the cached (paged) admin lists. */
function useCachedHero(id: string): AdminContent.AdminTownHero | undefined {
  const qc = useQueryClient();
  const lists = qc.getQueriesData<InfiniteData<AdminContent.AdminTownHeroListResponse>>({ queryKey: ["admin", "heroes"] });
  for (const [, data] of lists) {
    for (const page of data?.pages ?? []) {
      const hit = page.heroes.find((h) => h.id === id);
      if (hit) return hit;
    }
  }
  return undefined;
}

export default function HeroEditor() {
  const { spacing } = useTheme();
  const a = useArea("social");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const hero = useCachedHero(id);
  const countries = useCountries();
  const cats = useAdminQuery(adminKey("categories", "hero"), () => categoriesAdmin.list("hero"));

  const loaded = useMemo<Form | undefined>(
    () =>
      hero
        ? {
            heroName: hero.heroName,
            town: hero.town ?? "",
            countryId: hero.countryId ?? "",
            categoryId: hero.category.id,
            photoUrl: hero.photoUrl,
            photoAlt: hero.photoAlt,
            summary: hero.summary ?? "",
            body: hero.body,
            isFeatured: hero.isFeatured,
          }
        : undefined,
    [hero],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);
  const invalidate = [["admin", "heroes"]];

  const update = useAdminMutation((b: AdminContent.AdminTownHeroUpdateRequest) => heroesAdmin.update(id, b), { success: "Hero saved ✨", invalidate, onSuccess: markSaved });
  const review = useAdminMutation((b: AdminContent.AdminTownHeroReviewRequest) => heroesAdmin.review(id, b), {
    success: (r) => (r.status === "APPROVED" ? "Published — the nominator was told 🎉" : "Rejected. The nominator was told why."),
    invalidate,
    onSuccess: () => router.back(),
  });
  const remove = useAdminMutation(() => heroesAdmin.remove(id), { success: "Hero deleted.", invalidate, onSuccess: () => router.replace("/admin/heroes") });

  if (!hero) {
    return (
      <Page area="social" title="Town hero ⭐" back>
        <EmptyState emoji="⭐" title="Open this hero from the list" message="Heroes load from the nominations list." color={a.color} actionLabel="Go to the list" onAction={() => router.replace("/admin/heroes")} />
      </Page>
    );
  }

  const blocker = !f.heroName.trim() ? "Add the hero's name." : f.body.trim().length < 20 ? "The story needs at least 20 characters." : null;
  // The update type takes plain strings (no nulls); empty strings clear optional text.
  const body: AdminContent.AdminTownHeroUpdateRequest = {
    heroName: f.heroName.trim(),
    town: f.town.trim(),
    ...(f.countryId ? { countryId: f.countryId } : {}),
    ...(f.categoryId ? { categoryId: f.categoryId } : {}),
    photoUrl: f.photoUrl ?? "",
    photoAlt: f.photoAlt.trim(),
    summary: f.summary.trim(),
    body: f.body,
    isFeatured: f.isFeatured,
  };

  const reject = async () => {
    const reason = await promptText({ title: "Why isn't it published?", message: "The nominator sees this reason.", confirmText: "Reject", destructive: true });
    if (reason !== null) review.mutate({ action: "reject", reason: reason || undefined });
  };
  const del = async () => {
    if (await confirmAction({ title: `Delete ${hero.heroName}?`, message: "This permanently deletes the nomination and its hearts.", confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };

  return (
    <Page
      area="social"
      title="Edit hero ✏️"
      subtitle={`Nominated by ${hero.nominatorRealName ?? hero.nominatorName ?? "a member"}${hero.isAnonymous ? " (shown as anonymous)" : ""}`}
      back
      onBack={() => void leave()}
      action={hero.status === "APPROVED" ? { label: "View", icon: "open-in-new", onPress: () => openOnWeb(`/town-heroes/${hero.slug}`) } : undefined}
      footer={
        <StickyBar status={blocker ?? (dirty ? "Ready to save ✨" : "No changes yet")} statusTone={blocker ? "danger" : dirty ? "success" : "muted"}>
          <GradientButton title="Save changes" loadingTitle="Saving…" loading={update.isPending} disabled={!!blocker || !dirty} gradient={[a.strong, a.deep]} onPress={() => update.mutate(body)} />
        </StickyBar>
      }
    >
      <Card color={statusColor(hero.status)} tinted>
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", flexWrap: "wrap" }}>
          <StatusPill label={humanize(hero.status)} color={statusColor(hero.status)} />
          <StatusPill label={`${hero.category.emoji ?? ""} ${hero.category.name}`.trim()} color={a.color} />
          <AppText variant="caption" tone="muted">
            {hero.heartCount} hearts
          </AppText>
        </View>
        {hero.rejectionReason ? <AppText tone="muted">Reason: {hero.rejectionReason}</AppText> : null}
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          {hero.status !== "APPROVED" ? <Button title="Publish" icon="check" color={statusColors.success} loading={review.isPending} onPress={() => review.mutate({ action: "approve" })} /> : null}
          {hero.status !== "REJECTED" ? <Button title="Reject" icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} /> : null}
        </View>
      </Card>

      <FormSection step={1} title="The hero" color={a.strong}>
        <TitleInput label="Hero's name" value={f.heroName} onChangeText={(t) => set("heroName", t)} maxLength={120} color={a.color} />
        <LedeInput label="Summary" placeholder="One line about what they do" value={f.summary} onChangeText={(t) => set("summary", t)} maxLength={400} color={a.color} />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <TextField label="Town" value={f.town} onChangeText={(t) => set("town", t)} />
          </View>
          <View style={{ flex: 1, minWidth: 180 }}>
            <SelectField
              label="Country"
              value={f.countryId}
              options={(countries.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emojiFlag }))}
              onChange={(v) => set("countryId", v)}
              placeholder="Not set"
              searchable
            />
          </View>
        </View>
        <SelectField
          label="Category"
          value={f.categoryId}
          options={(cats.data ?? []).filter((c) => c.isActive !== false || c.id === f.categoryId).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
          onChange={(v) => set("categoryId", v)}
          placeholder={cats.isPending ? "Loading categories…" : "Pick a category"}
          hint="Every hero is filed under one category."
        />
        <Checkbox checked={f.isFeatured} onChange={(c) => set("isFeatured", c)} label="★ Feature on the home page" />
      </FormSection>

      <FormSection step={2} title="Their story" hint="20–8000 characters, Markdown supported." color={a.strong}>
        <TextField label="Story" value={f.body} onChangeText={(t) => set("body", t)} multiline maxLength={8000} style={{ minHeight: 200, textAlignVertical: "top", paddingVertical: spacing.md }} hint={`${f.body.trim().length}/8000`} />
      </FormSection>

      <FormSection step={3} title="Photo" color={a.strong}>
        <ImageField label="Photo" value={f.photoUrl} onChange={(u) => set("photoUrl", u)} category="heroes" color={a.color} aspect={[4, 3]} />
        {f.photoUrl ? <TextField label="Photo description (alt text)" value={f.photoAlt} onChangeText={(t) => set("photoAlt", t)} maxLength={300} /> : null}
      </FormSection>

      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">Danger zone ⚠️</AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title="Delete hero" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
        </View>
      </Card>
    </Page>
  );
}
