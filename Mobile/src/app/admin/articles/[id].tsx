import { useMemo } from "react";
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
    success: "Article created ✨",
    invalidate: [["admin", "articles"]],
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/articles/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminUpdateArticleRequest) => articlesAdmin.update(id, b), {
    success: "Article saved ✨",
    invalidate: [["admin", "articles"], ["admin", "article", id]],
    onSuccess: markSaved,
  });
  const remove = useAdminMutation(() => articlesAdmin.remove(id), {
    success: "Article deleted.",
    invalidate: [["admin", "articles"]],
    onSuccess: () => router.replace("/admin/articles"),
  });

  const blocker = !f.title.trim() ? "Add a title." : !f.body.trim() ? "Write the article body." : f.excerpt.length > 400 ? "Keep the excerpt under 400 characters." : null;
  const busy = create.isPending || update.isPending;

  const save = () => (isNew ? create.mutate(body) : update.mutate(body));
  const del = async () => {
    if (await confirmAction({ title: "Delete this article?", message: "This permanently deletes the article, its comments and its images.", confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };

  if (!isNew && article.isPending) return <LoadingView />;
  if (!isNew && !art) return <ErrorView error={article.error} onRetry={() => article.refetch()} />;

  return (
    <Page
      area="journal"
      title={isNew ? "Write an article ✍️" : "Edit article ✏️"}
      subtitle={art ? `/${art.slug} · ${art.readMinutes} min read · ${art.viewCount} views` : "Drafts stay private until you publish."}
      back
      onBack={() => void leave()}
      action={art?.status === "PUBLISHED" ? { label: "View", icon: "open-in-new", onPress: () => openOnWeb(`/articles/${art.slug}`) } : undefined}
      right={
        art ? (
          <IconButton
            icon="forum"
            label={`Moderate comments (${art.commentCount})`}
            tone="glass"
            badge={art.commentCount || undefined}
            onPress={() => router.push({ pathname: "/admin/articles/comments", params: { id: art.id, title: art.title } })}
          />
        ) : undefined
      }
      footer={
        <StickyBar status={blocker ?? (dirty ? (f.status === "PUBLISHED" ? "Ready to publish ✨" : "Ready to save ✨") : "No changes yet")} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? (f.status === "PUBLISHED" ? "Publish" : "Save draft") : "Save changes"}
            loadingTitle="Saving…"
            loading={busy}
            disabled={!!blocker || !dirty}
            gradient={[a.strong, a.deep]}
            onPress={save}
          />
        </StickyBar>
      }
    >
      <FormSection step={1} title="The basics" color={a.strong}>
        <TitleInput label="Title" placeholder="Article title" value={f.title} onChangeText={(t) => set("title", t)} maxLength={200} color={a.color} />
        <LedeInput label="Excerpt" placeholder="A one-line summary shown on cards (optional)" value={f.excerpt} onChangeText={(t) => set("excerpt", t)} maxLength={400} color={a.color} />
        <SelectField
          label="Category"
          value={f.categoryId}
          options={(categories.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji }))}
          onChange={(v) => set("categoryId", v)}
          onClear={() => set("categoryId", "")}
          clearLabel="No category"
          placeholder="No category"
        />
      </FormSection>

      <FormSection step={2} title="Cover & media" color={a.strong}>
        <ImageField label="Cover photo" value={f.coverUrl} onChange={(u) => set("coverUrl", u)} category="articles" color={a.color} hint="Optional — otherwise the card gets colourful art." />
        {f.coverUrl ? <TextField label="Cover description (alt text)" value={f.coverAlt} onChangeText={(t) => set("coverAlt", t)} /> : null}
        <TextField label="Video link (optional)" placeholder="https://youtube.com/…" value={f.videoUrl} onChangeText={(t) => set("videoUrl", t)} autoCapitalize="none" keyboardType="url" hint="YouTube, Vimeo, Loom, Dailymotion, Spotify or SoundCloud." />
        <GalleryField value={f.photos} onChange={(p) => set("photos", p)} category="articles" color={a.color} max={10} />
      </FormSection>

      <FormSection step={3} title="The story" hint="Markdown: **bold**, *italic*, # Heading, - list, > quote, [link](https://…)" color={a.strong}>
        <TextField
          label="Body"
          value={f.body}
          onChangeText={(t) => set("body", t)}
          multiline
          placeholder="Start writing…"
          style={{ minHeight: 280, textAlignVertical: "top", paddingVertical: spacing.md }}
          hint={`${f.body.trim().split(/\s+/).filter(Boolean).length} words`}
        />
      </FormSection>

      <FormSection step={4} title="Publishing" color={a.strong}>
        <SegmentedControl<AdminContent.AdminArticleStatus>
          options={[
            { value: "DRAFT", label: "Draft" },
            { value: "PUBLISHED", label: "Published" },
            { value: "ARCHIVED", label: "Archived" },
          ]}
          value={f.status}
          onChange={(s) => set("status", s)}
          color={a.strong}
        />
        <Checkbox checked={f.isFeatured} onChange={(c) => set("isFeatured", c)} label="★ Feature this article at the top of the magazine" />
        {art?.publishedAt ? (
          <AppText variant="caption" tone="muted">
            Published {new Date(art.publishedAt).toLocaleString()}
          </AppText>
        ) : null}
      </FormSection>

      {!isNew ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">Danger zone ⚠️</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Delete article" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
