import { useMemo } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  AdminRow,
  adminKey,
  ImageField,
  libraryAdmin,
  orNull,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
  useEditForm,
} from "@/features/admin";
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
  SectionHeader,
  StatusPill,
  StickyBar,
  TextField,
  TitleInput,
} from "@/ui";
import type { AdminContent } from "@/types/api-types";

interface Form {
  name: string;
  tagline: string;
  about: string;
  emoji: string;
  coverUrl: string | null;
  isActive: boolean;
}
const EMPTY: Form = { name: "", tagline: "", about: "", emoji: "", coverUrl: null, isActive: true };

function duration(sec: number | null): string | null {
  if (!sec) return null;
  return `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, "0")}`;
}

export default function ThemeEditor() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("saved");
  // DELETE refuses MODERATOR (admin-content.md), so the button is hidden for them.
  const canDelete = useAdminCan("deleteContent");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const detail = useAdminQuery(adminKey("library-theme", id), () => libraryAdmin.theme(id), !isNew);
  const th = detail.data?.theme;
  const clips = detail.data?.clips ?? [];

  const loaded = useMemo<Form | undefined>(
    () => (th ? { name: th.name, tagline: th.tagline ?? "", about: th.about ?? "", emoji: th.emoji ?? "", coverUrl: th.coverUrl, isActive: th.isActive } : undefined),
    [th],
  );
  const { values: f, set, dirty, markSaved, leave } = useEditForm<Form>(EMPTY, loaded);

  const body: AdminContent.AdminLibraryThemeRequest = {
    name: f.name.trim(),
    tagline: orNull(f.tagline),
    about: orNull(f.about),
    emoji: orNull(f.emoji),
    coverUrl: f.coverUrl,
    isActive: f.isActive,
  };
  const invalidate = [["admin", "library"], ["admin", "library-theme", id]];
  const create = useAdminMutation(libraryAdmin.createTheme, {
    success: t("mobile.admin.libraryThemeCreated", "Theme created ✨"),
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/library/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminLibraryThemeUpdateRequest) => libraryAdmin.updateTheme(id, b), { success: t("mobile.admin.libraryThemeSaved", "Theme saved ✨"), invalidate, onSuccess: markSaved });
  const remove = useAdminMutation(() => libraryAdmin.removeTheme(id), {
    success: t("mobile.admin.libraryThemeDeleted", "Theme deleted."),
    invalidate,
    onSuccess: () => router.replace("/admin/library"),
  });
  const reorder = useAdminMutation((ids: string[]) => libraryAdmin.reorder({ themeId: id, ids }), { success: t("mobile.admin.libraryOrderSaved", "Order saved."), invalidate });
  const publish = useAdminMutation((c: AdminContent.AdminClip) => libraryAdmin.updateClip(c.id, { isPublished: !c.isPublished }), { success: t("mobile.admin.libraryUpdated", "Updated."), invalidate });
  const removeClip = useAdminMutation((clipId: string) => libraryAdmin.removeClip(clipId), { success: t("mobile.admin.libraryClipDeleted", "Clip deleted."), invalidate });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= clips.length) return;
    const ids = clips.map((c) => c.id);
    const [m] = ids.splice(from, 1);
    if (m === undefined) return;
    ids.splice(to, 0, m);
    reorder.mutate(ids);
  };

  const delTheme = async () => {
    if (await confirmAction({
        title: t("mobile.admin.libraryDeleteNamedConfirm", "Delete “{name}”?", { name: th?.name ?? "" }),
        message: t("mobile.admin.libraryDeleteThemeMessage", "This permanently deletes the theme and all {count} clips in it, with their comments.", { count: t.number(clips.length) }),
        confirmText: t("mobile.admin.libraryDelete", "Delete"),
        destructive: true,
      })) remove.mutate(undefined);
  };
  const delClip = async (c: AdminContent.AdminClip) => {
    if (await confirmAction({
        title: t("mobile.admin.libraryDeleteNamedConfirm", "Delete “{name}”?", { name: c.title }),
        message: t("mobile.admin.libraryDeleteClipMessage", "This permanently deletes the clip and its comments."),
        confirmText: t("mobile.admin.libraryDelete", "Delete"),
        destructive: true,
      })) removeClip.mutate(c.id);
  };

  if (!isNew && detail.isPending) return <LoadingView />;
  if (!isNew && !th) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  const blocker = !f.name.trim() ? t("mobile.admin.libraryNeedName", "Add a name.") : null;

  return (
    <Page
      area="saved"
      title={isNew ? t("mobile.admin.libraryNewThemeTitle", "New theme 🎬") : t("mobile.admin.libraryEditThemeTitle", "Edit theme ✏️")}
      subtitle={
        th
          ? t("mobile.admin.libraryThemeSubtitle", "/{slug} · {followers} followers · {clips} clips", { slug: th.slug, followers: t.number(th.followerCount), clips: t.number(th.clipCount) })
          : t("mobile.admin.libraryNewThemeSubtitle", "Group clips by topic.")
      }
      back
      onBack={() => void leave()}
      action={th?.isActive ? { label: t("mobile.admin.libraryView", "View"), icon: "open-in-new", onPress: () => openOnWeb(`/library/${th.slug}`) } : undefined}
      footer={
        <StickyBar
          status={blocker ?? (dirty ? t("mobile.admin.libraryReadyToSave", "Ready to save ✨") : t("mobile.admin.libraryNoChanges", "No changes yet"))} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? t("mobile.admin.libraryCreateTheme", "Create theme") : t("mobile.admin.librarySaveTheme", "Save theme")}
            loadingTitle={t("mobile.admin.librarySaving", "Saving…")}
            loading={create.isPending || update.isPending}
            disabled={!!blocker || !dirty}
            gradient={[a.strong, a.deep]}
            onPress={() => (isNew ? create.mutate(body) : update.mutate(body))}
          />
        </StickyBar>
      }
    >
      <FormSection step={1} title={t("mobile.admin.librarySectionTheme", "The theme")} color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
          <View style={{ width: 80 }}>
            <TextField label={t("mobile.admin.libraryEmoji", "Emoji")} value={f.emoji} onChangeText={(v) => set("emoji", v)} placeholder="🎬" maxLength={8} />
          </View>
          <View style={{ flex: 1 }}>
            <TitleInput
              label={t("mobile.admin.libraryName", "Name")}
              placeholder={t("mobile.admin.libraryNamePlaceholder", "Theme name")} value={f.name} onChangeText={(v) => set("name", v)} maxLength={120} color={a.color} />
          </View>
        </View>
        <LedeInput
          label={t("mobile.admin.libraryTagline", "Tagline")}
          placeholder={t("mobile.admin.libraryTaglinePlaceholder", "A short line under the name")} value={f.tagline} onChangeText={(v) => set("tagline", v)} maxLength={240} color={a.color} />
        <TextField
          label={t("mobile.admin.libraryAbout", "About")}
          value={f.about}
          onChangeText={(v) => set("about", v)}
          maxLength={20000}
          multiline
          placeholder={t("mobile.admin.libraryAboutPlaceholder", "What members will find here")} style={{ minHeight: 100, textAlignVertical: "top", paddingVertical: spacing.md }} />
        <Checkbox checked={f.isActive} onChange={(c) => set("isActive", c)} label={t("mobile.admin.libraryVisibleCheckbox", "Visible to members")} />
        <ImageField label={t("mobile.admin.libraryCoverImage", "Cover image")} value={f.coverUrl} onChange={(u) => set("coverUrl", u)} category="library" color={a.color} />
      </FormSection>

      {th ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader
            title={t("mobile.admin.libraryClipsHeader", "Clips 🎞️ ({count})", { count: clips.length })}
            actionLabel={t("mobile.admin.libraryAddClip", "Add clip")} onAction={() => router.push({ pathname: "/admin/library/clip", params: { themeId: th.id } })} color={a.text} />
          {clips.length === 0 ? (
            <EmptyState
              emoji="🎞️"
              title={t("mobile.admin.libraryNoClips", "No clips yet")}
              message={t("mobile.admin.libraryNoClipsMessage", "Add a YouTube/Vimeo link or upload a video.")}
              color={a.color}
              actionLabel={t("mobile.admin.libraryAddClip", "Add clip")} onAction={() => router.push({ pathname: "/admin/library/clip", params: { themeId: th.id } })} />
          ) : (
            clips.map((c, i) => (
              <AdminRow
                key={c.id}
                title={c.title}
                subtitle={c.caption}
                pills={
                  <>
                    <StatusPill label={c.isPublished ? t("mobile.admin.libraryPublished", "Published") : t("mobile.admin.libraryHidden", "Hidden")} color={c.isPublished ? statusColors.success : statusColors.neutral} />
                    <StatusPill label={c.kind === "EMBED" ? t("mobile.admin.libraryEmbedPill", "🔗 Embed") : t("mobile.admin.libraryKindUpload", "⬆️ Upload")} color={a.color} />
                  </>
                }
                meta={[
                  duration(c.durationSec),
                  t("mobile.admin.libraryViews", "{count} views", { count: t.number(c.viewCount) }),
                  t("mobile.admin.libraryLikes", "{count} likes", { count: t.number(c.likeCount) }),
                  t("mobile.admin.libraryComments", "{count} comments", { count: t.number(c.commentCount) }),
                ]
                  .filter(Boolean)
                  .join(" · ")}
                imageUrl={c.posterUrl}
                emoji={th.emoji ?? "🎬"}
                gradient={[a.color, a.deep]}
                onPress={() => router.push({ pathname: "/admin/library/clip", params: { themeId: th.id, id: c.id } })}
                actions={
                  <>
                    <Button
                      title={t("mobile.admin.libraryMoveUp", "Up")}
                      icon="arrow-upward"
                      variant="ghost"
                      size="sm"
                      color={a.text}
                      disabled={i === 0 || reorder.isPending}
                      onPress={() => move(i, i - 1)}
                      accessibilityLabel={t("mobile.admin.libraryMoveUpA11y", "Move {name} up", { name: c.title })}
                    />
                    <Button
                      title={t("mobile.admin.libraryMoveDown", "Down")}
                      icon="arrow-downward"
                      variant="ghost"
                      size="sm"
                      color={a.text}
                      disabled={i === clips.length - 1 || reorder.isPending}
                      onPress={() => move(i, i + 1)}
                      accessibilityLabel={t("mobile.admin.libraryMoveDownA11y", "Move {name} down", { name: c.title })}
                    />
                    <Button
                      title={c.isPublished ? t("mobile.admin.libraryHide", "Hide") : t("mobile.admin.libraryPublish", "Publish")} icon={c.isPublished ? "visibility-off" : "visibility"} variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={publish.isPending} onPress={() => publish.mutate(c)} />
                    <Button
                      title={t("mobile.admin.libraryCommentsButton", "Comments")}
                      icon="forum" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push({ pathname: "/admin/library/comments", params: { clipId: c.id, title: c.title } })} />
                    <Button title={t("mobile.admin.libraryDelete", "Delete")} icon="delete-outline" variant="ghost" size="sm" color={statusColors.danger} disabled={removeClip.isPending} onPress={() => void delClip(c)} />
                  </>
                }
              />
            ))
          )}
        </View>
      ) : (
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.admin.librarySaveFirst", "Save the theme first, then add clips.")}
        </AppText>
      )}

      {!isNew && canDelete ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">{t("mobile.admin.libraryDangerZone", "Danger zone ⚠️")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.libraryDeleteOwnerOnly", "Only an owner or admin can delete themes.")}
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.admin.libraryDeleteTheme", "Delete theme")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void delTheme()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
