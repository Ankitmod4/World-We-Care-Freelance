import { useMemo, useRef } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  adminKey,
  articlesAdmin,
  categoriesAdmin,
  GalleryField,
  ImageField,
  orNull,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
  type GalleryImage,
} from "@/features/admin";
import { MarkdownImageButton } from "@/features/admin/components/AdminFields";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Button,
  Card,
  Checkbox,
  ErrorView,
  FormSection,
  GradientButton,
  IconButton,
  LedeInput,
  LoadingView,
  Page,
  SegmentedControl,
  SelectField,
  StickyBar,
  TextField,
  TitleInput,
} from "@/ui";
import type { AdminContent } from "@/types/api-types";

interface Form {
  title: string;
  excerpt: string;
  body: string;
  coverUrl: string | null;
  coverAlt: string;
  videoUrl: string;
  categoryId: string;
  status: AdminContent.AdminArticleStatus;
  isFeatured: boolean;
  photos: GalleryImage[];
}

const EMPTY: Form = { title: "", excerpt: "", body: "", coverUrl: null, coverAlt: "", videoUrl: "", categoryId: "", status: "DRAFT", isFeatured: false, photos: [] };

export default function ArticleEditor() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("journal");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const article = useAdminQuery(adminKey("article", id), () => articlesAdmin.get(id), !isNew);
  const categories = useAdminQuery(adminKey("categories", "article"), () => categoriesAdmin.list("article"));
  const art = article.data?.article;

  const loaded = useMemo<Form | undefined>(
    () =>
      art
        ? {
            title: art.title,
            excerpt: art.excerpt ?? "",
            body: art.body,
            coverUrl: art.coverUrl,
            coverAlt: art.coverAlt ?? "",
            videoUrl: art.videoUrl ?? "",
            categoryId: art.categoryId ?? "",
            status: art.status,
            isFeatured: art.isFeatured,
            photos: (art.photos ?? []).map((p) => ({ url: p.url, alt: p.alt })),
          }
        : undefined,
    [art],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);
  // Cursor in the body, so "Insert image" lands where the admin is typing.
  const bodySel = useRef<{ start: number; end: number } | null>(null);
  const insertInBody = (snippet: string) => {
    const sel = bodySel.current;
    const at = sel ? Math.min(sel.start, f.body.length) : f.body.length;
    const end = sel ? Math.min(sel.end, f.body.length) : f.body.length;
    const before = f.body.slice(0, at);
    set("body", `${before}${before && !before.endsWith("\n") ? "\n\n" : ""}${snippet}\n${f.body.slice(end)}`);
  };

  const body: AdminContent.AdminCreateArticleRequest = {
    title: f.title.trim(),
    body: f.body,
    excerpt: orNull(f.excerpt),
    coverUrl: f.coverUrl,
    coverAlt: orNull(f.coverAlt),
    videoUrl: orNull(f.videoUrl),
    categoryId: f.categoryId || null,
    status: f.status,
    isFeatured: f.isFeatured,
    photos: f.photos.length ? f.photos.map((p) => ({ url: p.url, alt: orNull(p.alt ?? "") })) : null,
  };

  const create = useAdminMutation(articlesAdmin.create, {
    success: t("mobile.admin.articlesCreated", "Article created ✨"),
    invalidate: [["admin", "articles"]],
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/articles/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminUpdateArticleRequest) => articlesAdmin.update(id, b), {
    success: t("mobile.admin.articlesSaved", "Article saved ✨"),
    invalidate: [["admin", "articles"], ["admin", "article", id]],
    onSuccess: markSaved,
  });
  const remove = useAdminMutation(() => articlesAdmin.remove(id), {
    success: t("mobile.admin.articlesDeleted", "Article deleted."),
    invalidate: [["admin", "articles"]],
    onSuccess: () => router.replace("/admin/articles"),
  });

  const blocker = !f.title.trim()
    ? t("mobile.admin.articlesNeedTitle", "Add a title.")
    : !f.body.trim()
      ? t("mobile.admin.articlesNeedBody", "Write the article body.")
      : f.excerpt.length > 400
        ? t("mobile.admin.articlesExcerptTooLong", "Keep the excerpt under 400 characters.")
        : null;
  const busy = create.isPending || update.isPending;

  const save = () => (isNew ? create.mutate(body) : update.mutate(body));
  const del = async () => {
    if (await confirmAction({
        title: t("mobile.admin.articlesDeleteConfirmTitle", "Delete this article?"),
        message: t("mobile.admin.articlesDeleteConfirmMessage", "This permanently deletes the article, its comments and its images."),
        confirmText: t("mobile.admin.articlesDelete", "Delete"),
        destructive: true,
      })) remove.mutate(undefined);
  };

  if (!isNew && article.isPending) return <LoadingView />;
  if (!isNew && !art) return <ErrorView error={article.error} onRetry={() => article.refetch()} />;

  return (
    <Page
      area="journal"
      title={isNew ? t("mobile.admin.articlesWriteTitle", "Write an article ✍️") : t("mobile.admin.articlesEditTitle", "Edit article ✏️")}
      subtitle={
        art
          ? t("mobile.admin.articlesEditSubtitle", "/{slug} · {minutes} min read · {views} views", { slug: art.slug, minutes: art.readMinutes, views: t.number(art.viewCount) })
          : t("mobile.admin.articlesDraftsPrivate", "Drafts stay private until you publish.")
      }
      back
      onBack={() => void leave()}
      action={art?.status === "PUBLISHED" ? { label: t("mobile.admin.articlesView", "View"), icon: "open-in-new", onPress: () => openOnWeb(`/articles/${art.slug}`) } : undefined}
      right={
        art ? (
          <IconButton
            icon="forum"
            label={t("mobile.admin.articlesModerateComments", "Moderate comments ({count})", { count: art.commentCount })}
            tone="glass"
            badge={art.commentCount || undefined}
            onPress={() => router.push({ pathname: "/admin/articles/comments", params: { id: art.id, title: art.title } })}
          />
        ) : undefined
      }
      footer={
        <StickyBar
          status={
            blocker ??
            (dirty
              ? f.status === "PUBLISHED"
                ? t("mobile.admin.articlesReadyToPublish", "Ready to publish ✨")
                : t("mobile.admin.articlesReadyToSave", "Ready to save ✨")
              : t("mobile.admin.articlesNoChanges", "No changes yet"))
          } statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={
              isNew
                ? f.status === "PUBLISHED"
                  ? t("mobile.admin.articlesPublish", "Publish")
                  : t("mobile.admin.articlesSaveDraft", "Save draft")
                : t("mobile.admin.articlesSaveChanges", "Save changes")
            }
            loadingTitle={t("mobile.admin.articlesSaving", "Saving…")}
            loading={busy}
            disabled={!!blocker || !dirty}
            gradient={[a.strong, a.deep]}
            onPress={save}
          />
        </StickyBar>
      }
    >
      <FormSection step={1} title={t("mobile.admin.articlesSectionBasics", "The basics")} color={a.strong}>
        <TitleInput label={t("mobile.admin.articlesFieldTitle", "Title")} placeholder={t("mobile.admin.articlesFieldTitlePlaceholder", "Article title")} value={f.title} onChangeText={(v) => set("title", v)} maxLength={200} color={a.color} />
        <LedeInput
          label={t("mobile.admin.articlesFieldExcerpt", "Excerpt")}
          placeholder={t("mobile.admin.articlesFieldExcerptPlaceholder", "A one-line summary shown on cards (optional)")} value={f.excerpt} onChangeText={(v) => set("excerpt", v)} maxLength={400} color={a.color} />
        <SelectField
          label={t("mobile.admin.articlesFieldCategory", "Category")}
          value={f.categoryId}
          options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
          onChange={(v) => set("categoryId", v)}
          onClear={() => set("categoryId", "")}
          clearLabel={t("mobile.admin.articlesNoCategory", "No category")}
          placeholder={t("mobile.admin.articlesNoCategory", "No category")}
        />
      </FormSection>

      <FormSection step={2} title={t("mobile.admin.articlesSectionMedia", "Cover & media")} color={a.strong}>
        <ImageField
          label={t("mobile.admin.articlesCoverPhoto", "Cover photo")}
          value={f.coverUrl}
          onChange={(u) => set("coverUrl", u)}
          category="articles"
          color={a.color}
          hint={t("mobile.admin.articlesCoverHint", "Optional — otherwise the card gets colourful art.")}
        />
        {f.coverUrl ? <TextField label={t("mobile.admin.articlesCoverAlt", "Cover description (alt text)")} value={f.coverAlt} onChangeText={(v) => set("coverAlt", v)} /> : null}
        <TextField
          label={t("mobile.admin.articlesVideoLink", "Video link (optional)")}
          placeholder="https://youtube.com/…"
          value={f.videoUrl}
          onChangeText={(v) => set("videoUrl", v)}
          autoCapitalize="none"
          keyboardType="url"
          hint={t("mobile.admin.articlesVideoHint", "YouTube, Vimeo, Loom, Dailymotion, Spotify or SoundCloud.")}
        />
        <GalleryField value={f.photos} onChange={(p) => set("photos", p)} category="articles" color={a.color} max={10} />
      </FormSection>

      <FormSection
        step={3}
        title={t("mobile.admin.articlesSectionStory", "The story")}
        hint={t("mobile.admin.articlesMarkdownHint", "Markdown: **bold**, *italic*, # Heading, - list, > quote, [link](https://…)")} color={a.strong}>
        <TextField
          label={t("mobile.admin.articlesFieldBody", "Body")}
          value={f.body}
          onChangeText={(v) => set("body", v)}
          onSelectionChange={(e) => {
            bodySel.current = e.nativeEvent.selection;
          }}
          multiline
          placeholder={t("mobile.admin.articlesBodyPlaceholder", "Start writing…")}
          style={{ minHeight: 280, textAlignVertical: "top", paddingVertical: spacing.md }}
          hint={t.plural("mobile.admin.articlesWordCount", f.body.trim().split(/\s+/).filter(Boolean).length, { one: "{count} word", other: "{count} words" })}
        />
        <MarkdownImageButton category="articles" color={a.color} onInsert={insertInBody} />
      </FormSection>

      <FormSection step={4} title={t("mobile.admin.articlesSectionPublishing", "Publishing")} color={a.strong}>
        <SegmentedControl<AdminContent.AdminArticleStatus>
          options={[
            { value: "DRAFT", label: t("mobile.admin.articlesStatusDraft", "Draft") },
            { value: "PUBLISHED", label: t("mobile.admin.articlesStatusPublished", "Published") },
            { value: "ARCHIVED", label: t("mobile.admin.articlesStatusArchived", "Archived") },
          ]}
          value={f.status}
          onChange={(s) => set("status", s)}
          color={a.strong}
        />
        <Checkbox checked={f.isFeatured} onChange={(c) => set("isFeatured", c)} label={t("mobile.admin.articlesFeatureCheckbox", "★ Feature this article at the top of the magazine")} />
        {art?.publishedAt ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.articlesPublishedAt", "Published {date}", {
              date: t.date(art.publishedAt, { year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "2-digit" }),
            })}
          </AppText>
        ) : null}
      </FormSection>

      {!isNew ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">{t("mobile.admin.articlesDangerZone", "Danger zone ⚠️")}</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.admin.articlesDeleteArticle", "Delete article")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
