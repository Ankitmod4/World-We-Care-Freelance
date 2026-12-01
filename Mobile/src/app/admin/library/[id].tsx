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
  const a = useArea("saved");
  // DELETE refuses MODERATOR (admin-content.md), so the button is hidden for them.
  const canDelete = useAdminCan("deleteContent");
  const { id = "new" } = useLocalSearchParams<{ id: string }>();
  const isNew = id === "new";
  const detail = useAdminQuery(adminKey("library-theme", id), () => libraryAdmin.theme(id), !isNew);
  const t = detail.data?.theme;
  const clips = detail.data?.clips ?? [];

  const loaded = useMemo<Form | undefined>(
    () => (t ? { name: t.name, tagline: t.tagline ?? "", about: t.about ?? "", emoji: t.emoji ?? "", coverUrl: t.coverUrl, isActive: t.isActive } : undefined),
    [t],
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
    success: "Theme created ✨",
    invalidate,
    onSuccess: (r) => {
      markSaved();
      router.replace({ pathname: "/admin/library/[id]", params: { id: r.id } });
    },
  });
  const update = useAdminMutation((b: AdminContent.AdminLibraryThemeUpdateRequest) => libraryAdmin.updateTheme(id, b), { success: "Theme saved ✨", invalidate, onSuccess: markSaved });
  const remove = useAdminMutation(() => libraryAdmin.removeTheme(id), { success: "Theme deleted.", invalidate, onSuccess: () => router.replace("/admin/library") });
  const reorder = useAdminMutation((ids: string[]) => libraryAdmin.reorder({ themeId: id, ids }), { success: "Order saved.", invalidate });
  const publish = useAdminMutation((c: AdminContent.AdminClip) => libraryAdmin.updateClip(c.id, { isPublished: !c.isPublished }), { success: "Updated.", invalidate });
  const removeClip = useAdminMutation((clipId: string) => libraryAdmin.removeClip(clipId), { success: "Clip deleted.", invalidate });

  const move = (from: number, to: number) => {
    if (to < 0 || to >= clips.length) return;
    const ids = clips.map((c) => c.id);
    const [m] = ids.splice(from, 1);
    if (m === undefined) return;
    ids.splice(to, 0, m);
    reorder.mutate(ids);
  };

  const delTheme = async () => {
    if (await confirmAction({ title: `Delete “${t?.name}”?`, message: `This permanently deletes the theme and all ${clips.length} clips in it, with their comments.`, confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };
  const delClip = async (c: AdminContent.AdminClip) => {
    if (await confirmAction({ title: `Delete “${c.title}”?`, message: "This permanently deletes the clip and its comments.", confirmText: "Delete", destructive: true })) removeClip.mutate(c.id);
  };

  if (!isNew && detail.isPending) return <LoadingView />;
  if (!isNew && !t) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  const blocker = !f.name.trim() ? "Add a name." : null;

  return (
    <Page
      area="saved"
      title={isNew ? "New theme 🎬" : "Edit theme ✏️"}
      subtitle={t ? `/${t.slug} · ${t.followerCount} followers · ${t.clipCount} clips` : "Group clips by topic."}
      back
      onBack={() => void leave()}
      action={t?.isActive ? { label: "View", icon: "open-in-new", onPress: () => openOnWeb(`/library/${t.slug}`) } : undefined}
      footer={
        <StickyBar status={blocker ?? (dirty ? "Ready to save ✨" : "No changes yet")} statusTone={blocker && dirty ? "danger" : dirty && !blocker ? "success" : "muted"}>
          <GradientButton
            title={isNew ? "Create theme" : "Save theme"}
            loadingTitle="Saving…"
            loading={create.isPending || update.isPending}
            disabled={!!blocker || !dirty}
            gradient={[a.strong, a.deep]}
            onPress={() => (isNew ? create.mutate(body) : update.mutate(body))}
          />
        </StickyBar>
      }
    >
      <FormSection step={1} title="The theme" color={a.strong}>
        <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-end" }}>
          <View style={{ width: 80 }}>
            <TextField label="Emoji" value={f.emoji} onChangeText={(v) => set("emoji", v)} placeholder="🎬" maxLength={8} />
          </View>
          <View style={{ flex: 1 }}>
            <TitleInput label="Name" placeholder="Theme name" value={f.name} onChangeText={(v) => set("name", v)} color={a.color} />
          </View>
        </View>
        <LedeInput label="Tagline" placeholder="A short line under the name" value={f.tagline} onChangeText={(v) => set("tagline", v)} color={a.color} />
        <TextField label="About" value={f.about} onChangeText={(v) => set("about", v)} multiline placeholder="What members will find here" style={{ minHeight: 100, textAlignVertical: "top", paddingVertical: spacing.md }} />
        <Checkbox checked={f.isActive} onChange={(c) => set("isActive", c)} label="Visible to members" />
        <ImageField label="Cover image" value={f.coverUrl} onChange={(u) => set("coverUrl", u)} category="library" color={a.color} />
      </FormSection>

      {t ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={`Clips 🎞️ (${clips.length})`} actionLabel="Add clip" onAction={() => router.push({ pathname: "/admin/library/clip", params: { themeId: t.id } })} color={a.text} />
          {clips.length === 0 ? (
            <EmptyState emoji="🎞️" title="No clips yet" message="Add a YouTube/Vimeo link or upload a video." color={a.color} actionLabel="Add clip" onAction={() => router.push({ pathname: "/admin/library/clip", params: { themeId: t.id } })} />
          ) : (
            clips.map((c, i) => (
              <AdminRow
                key={c.id}
                title={c.title}
                subtitle={c.caption}
                pills={
                  <>
                    <StatusPill label={c.isPublished ? "Published" : "Hidden"} color={c.isPublished ? statusColors.success : statusColors.neutral} />
                    <StatusPill label={c.kind === "EMBED" ? "🔗 Embed" : "⬆️ Upload"} color={a.color} />
                  </>
                }
                meta={[duration(c.durationSec), `${c.viewCount} views`, `${c.likeCount} likes`, `${c.commentCount} comments`].filter(Boolean).join(" · ")}
                imageUrl={c.posterUrl}
                emoji={t.emoji ?? "🎬"}
                gradient={[a.color, a.deep]}
                onPress={() => router.push({ pathname: "/admin/library/clip", params: { themeId: t.id, id: c.id } })}
                actions={
                  <>
                    <Button title="Up" icon="arrow-upward" variant="ghost" size="sm" color={a.text} disabled={i === 0 || reorder.isPending} onPress={() => move(i, i - 1)} accessibilityLabel={`Move ${c.title} up`} />
                    <Button title="Down" icon="arrow-downward" variant="ghost" size="sm" color={a.text} disabled={i === clips.length - 1 || reorder.isPending} onPress={() => move(i, i + 1)} accessibilityLabel={`Move ${c.title} down`} />
                    <Button title={c.isPublished ? "Hide" : "Publish"} icon={c.isPublished ? "visibility-off" : "visibility"} variant="tonal" size="sm" color={a.color} textColor={a.text} disabled={publish.isPending} onPress={() => publish.mutate(c)} />
                    <Button title="Comments" icon="forum" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push({ pathname: "/admin/library/comments", params: { clipId: c.id, title: c.title } })} />
                    <Button title="Delete" icon="delete-outline" variant="ghost" size="sm" color={statusColors.danger} disabled={removeClip.isPending} onPress={() => void delClip(c)} />
                  </>
                }
              />
            ))
          )}
        </View>
      ) : (
        <AppText variant="caption" tone="muted" align="center">
          Save the theme first, then add clips.
        </AppText>
      )}

      {!isNew && canDelete ? (
        <Card color={statusColors.danger} tinted>
          <AppText variant="cardTitle">Danger zone ⚠️</AppText>
          <AppText variant="caption" tone="muted">
            Only an owner or admin can delete themes.
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Delete theme" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void delTheme()} />
          </View>
        </Card>
      ) : null}
    </Page>
  );
}
