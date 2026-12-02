import { useMemo } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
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
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorView,
  FormSection,
  GradientButton,
  LedeInput,
  LoadingView,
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

export default function HeroEditor() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("social");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  // GET /api/admin/town-heroes/[id], so the editor also opens from a deep link / notification.
  const detail = useAdminQuery(adminKey("hero", id), () => heroesAdmin.get(id), !!id);
  const hero = detail.data?.hero;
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
  const invalidate = [["admin", "heroes"], ["admin", "hero", id]];

  const update = useAdminMutation((b: AdminContent.AdminTownHeroUpdateRequest) => heroesAdmin.update(id, b), {
    success: t("mobile.admin.heroesSaved", "Hero saved ✨"),
    invalidate,
    onSuccess: markSaved,
  });
  const review = useAdminMutation((b: AdminContent.AdminTownHeroReviewRequest) => heroesAdmin.review(id, b), {
    success: (r) =>
      r.status === "APPROVED"
        ? t("mobile.admin.heroesPublishedToast", "Published — the nominator was told 🎉")
        : t("mobile.admin.heroesRejectedToast", "Rejected. The nominator was told why."),
    invalidate,
    onSuccess: () => (router.canGoBack() ? router.back() : router.replace("/admin/heroes")),
  });
  const remove = useAdminMutation(() => heroesAdmin.remove(id), {
    success: t("mobile.admin.heroesDeleted", "Hero deleted."),
    invalidate,
    onSuccess: () => router.replace("/admin/heroes"),
  });

  if (id && detail.isPending) return <LoadingView />;
  if (!hero) {
    // Never a blank form: a missing / deleted nomination says so; other failures can be retried.
    const notFound = !id || detail.isSuccess || (isApiError(detail.error) && detail.error.status === 404);
    return (
      <Page area="social" title={t("mobile.admin.heroesEditTitle", "Edit hero ✏️")} back>
        {notFound ? (
          <EmptyState
            emoji="🦸"
            title={t("mobile.admin.heroesNotFoundTitle", "This nomination isn't here")}
            message={t("mobile.admin.heroesNotFoundMessage", "It may have been deleted. The list shows every nomination that's left.")}
            color={a.color}
            actionLabel={t("mobile.admin.heroesBackToList", "Go to town heroes")}
            onAction={() => router.replace("/admin/heroes")}
          />
        ) : (
          <ErrorView error={detail.error} onRetry={() => void detail.refetch()} />
        )}
      </Page>
    );
  }

  const blocker = !f.heroName.trim()
    ? t("mobile.admin.heroesNeedName", "Add the hero's name.")
    : f.body.trim().length < 20
      ? t("mobile.admin.heroesStoryTooShort", "The story needs at least 20 characters.")
      : null;
  // The update type takes plain strings (no nulls); empty strings clear optional text.
  const body: AdminContent.AdminTownHeroUpdateRequest = {
    heroName: f.heroName.trim(),
    town: f.town.trim(),
    countryId: f.countryId, // "" clears it
    ...(f.categoryId ? { categoryId: f.categoryId } : {}),
    photoUrl: f.photoUrl ?? "",
    photoAlt: f.photoAlt.trim(),
    summary: f.summary.trim(),
    body: f.body,
    isFeatured: f.isFeatured,
  };

  const reject = async () => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.heroesRejectTitle", "Why isn't it published?"),
      message: t("mobile.admin.heroesRejectMessage", "The nominator sees this reason."),
      confirmText: t("mobile.admin.heroesReject", "Reject"),
      destructive: true,
    });
    if (reason !== null) review.mutate({ action: "reject", reason: reason ? reason.slice(0, 2000) : undefined });
  };
  const del = async () => {
    if (await confirmAction({
        title: t("mobile.admin.heroesDeleteConfirmTitle", "Delete {name}?", { name: hero.heroName }),
        message: t("mobile.admin.heroesDeleteConfirmMessage", "This permanently deletes the nomination and its hearts."),
        confirmText: t("mobile.admin.heroesDelete", "Delete"),
        destructive: true,
      })) remove.mutate(undefined);
  };

  return (
    <Page
      area="social"
      title={t("mobile.admin.heroesEditTitle", "Edit hero ✏️")}
      subtitle={
        hero.isAnonymous
          ? t("mobile.admin.heroesEditSubtitleAnon", "Nominated by {name} (shown as anonymous)", { name: hero.nominatorRealName ?? hero.nominatorName ?? t("mobile.admin.heroesAMember", "a member") })
          : t("mobile.admin.heroesEditSubtitle", "Nominated by {name}", { name: hero.nominatorRealName ?? hero.nominatorName ?? t("mobile.admin.heroesAMember", "a member") })
      }
      back
      onBack={() => void leave()}
      action={hero.status === "APPROVED" ? { label: t("mobile.admin.heroesView", "View"), icon: "open-in-new", onPress: () => openOnWeb(`/town-heroes/${hero.slug}`) } : undefined}
      footer={
        <StickyBar
          status={blocker ?? (dirty ? t("mobile.admin.heroesReadyToSave", "Ready to save ✨") : t("mobile.admin.heroesNoChanges", "No changes yet"))} statusTone={blocker ? "danger" : dirty ? "success" : "muted"}>
          <GradientButton
            title={t("mobile.admin.heroesSaveChanges", "Save changes")}
            loadingTitle={t("mobile.admin.heroesSaving", "Saving…")} loading={update.isPending} disabled={!!blocker || !dirty} gradient={[a.strong, a.deep]} onPress={() => update.mutate(body)} />
        </StickyBar>
      }
    >
      <Card color={statusColor(hero.status)} tinted>
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "center", flexWrap: "wrap" }}>
          <StatusPill label={humanize(hero.status)} color={statusColor(hero.status)} />
          <StatusPill label={`${hero.category.emoji ?? ""} ${hero.category.name}`.trim()} color={a.color} />
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.heroesHearts", "{count} hearts", { count: t.number(hero.heartCount) })}
          </AppText>
        </View>
        {hero.rejectionReason ? <AppText tone="muted">{t("mobile.admin.heroesReason", "Reason: {reason}", { reason: hero.rejectionReason })}</AppText> : null}
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          {hero.status !== "APPROVED" ? <Button title={t("mobile.admin.heroesPublish", "Publish")} icon="check" color={statusColors.success} loading={review.isPending} onPress={() => review.mutate({ action: "approve" })} /> : null}
          {hero.status !== "REJECTED" ? <Button title={t("mobile.admin.heroesReject", "Reject")} icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} /> : null}
        </View>
      </Card>

      <FormSection step={1} title={t("mobile.admin.heroesSectionHero", "The hero")} color={a.strong}>
        <TitleInput label={t("mobile.admin.heroesName", "Hero's name")} value={f.heroName} onChangeText={(v) => set("heroName", v)} maxLength={120} color={a.color} />
        <LedeInput
          label={t("mobile.admin.heroesSummary", "Summary")}
          placeholder={t("mobile.admin.heroesSummaryPlaceholder", "One line about what they do")} value={f.summary} onChangeText={(v) => set("summary", v)} maxLength={400} color={a.color} />
        <View style={{ flexDirection: "row", gap: spacing.sm, flexWrap: "wrap" }}>
          <View style={{ flex: 1, minWidth: 180 }}>
            <TextField label={t("mobile.admin.heroesTown", "Town")} value={f.town} onChangeText={(v) => set("town", v)} maxLength={120} />
          </View>
          <View style={{ flex: 1, minWidth: 180 }}>
            <SelectField
              label={t("mobile.admin.heroesCountry", "Country")}
              value={f.countryId}
              options={(countries.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emojiFlag }))}
              onChange={(v) => set("countryId", v)}
              onClear={() => set("countryId", "")}
              clearLabel={t("mobile.admin.heroesNotSet", "Not set")}
              placeholder={t("mobile.admin.heroesNotSet", "Not set")}
              searchable
            />
          </View>
        </View>
        <SelectField
          label={t("mobile.admin.heroesCategory", "Category")}
          value={f.categoryId}
          options={(cats.data ?? []).filter((c) => c.isActive !== false || c.id === f.categoryId).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
          onChange={(v) => set("categoryId", v)}
          placeholder={cats.isPending ? t("mobile.admin.heroesLoadingCategories", "Loading categories…") : t("mobile.admin.heroesPickCategory", "Pick a category")}
          hint={t("mobile.admin.heroesCategoryHint", "Every hero is filed under one category.")}
        />
        <Checkbox checked={f.isFeatured} onChange={(c) => set("isFeatured", c)} label={t("mobile.admin.heroesFeatureCheckbox", "★ Feature on the home page")} />
      </FormSection>

      <FormSection
        step={2}
        title={t("mobile.admin.heroesSectionStory", "Their story")}
        hint={t("mobile.admin.heroesStoryHint", "20–8000 characters, Markdown supported.")} color={a.strong}>
        <TextField
          label={t("mobile.admin.heroesStory", "Story")}
          value={f.body} onChangeText={(v) => set("body", v)} multiline maxLength={8000} style={{ minHeight: 200, textAlignVertical: "top", paddingVertical: spacing.md }} hint={`${f.body.trim().length}/8000`} />
      </FormSection>

      <FormSection step={3} title={t("mobile.admin.heroesSectionPhoto", "Photo")} color={a.strong}>
        <ImageField label={t("mobile.admin.heroesPhoto", "Photo")} value={f.photoUrl} onChange={(u) => set("photoUrl", u)} category="heroes" color={a.color} aspect={[4, 3]} />
        {f.photoUrl ? <TextField label={t("mobile.admin.heroesPhotoAlt", "Photo description (alt text)")} value={f.photoAlt} onChangeText={(v) => set("photoAlt", v)} maxLength={300} /> : null}
      </FormSection>

      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">{t("mobile.admin.heroesDangerZone", "Danger zone ⚠️")}</AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.admin.heroesDeleteHero", "Delete hero")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
        </View>
      </Card>
    </Page>
  );
}
