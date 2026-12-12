/**
 * Write a confession (POST /api/user/confessions) or change your own
 * (PATCH /api/user/confessions/[id], text and category only).
 *
 *  - Anonymous by default; "Post with my name" turns it off. Not changeable later.
 *  - Body 1–5000 characters; a category is required when the wall has any.
 *  - A photo (POST /api/user/upload) OR a READY video (videoAssetId), never both;
 *    new confessions only (to change media, delete and post again).
 *  - A confession goes up straight away unless a moderator has to look first
 *    (a filtered word, or "every confession is checked" is on): then it comes
 *    back PENDING and we say so instead of pretending it's live.
 */
import { useCallback, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { router, usePreventRemove } from "expo-router";
import { ImageField } from "@/features/admin";
import { GratitudeVideoField } from "@/features/feed/components/GratitudeVideoField";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { fonts, useTheme } from "@/theme";
import { AppText, Button, Chip, GroupHeading, Icon, Page, SegmentedControl, Toggle, toast, useCardLook, useFieldLook } from "@/ui";
import type { Confessions as Cf } from "@/types/api-types";
import { useConfessionCategories, useConfessionWall, useCreateConfession, useUpdateConfession } from "../api";
import { Notice, WallClosedNotice } from "./Notices";

/** Same limit as the server (CONFESSION_BODY_MAX). */
export const CONFESSION_MAX = 5000;
type MediaKind = "photo" | "video";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/confessions"));

export function ConfessionComposer({ editing }: { editing?: Cf.Item }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const [focused, setFocused] = useState(false);
  const [showMedia, setShowMedia] = useState(false);
  const field = useFieldLook(focused);
  const t = useT();
  const cats = useConfessionCategories();
  const wall = useConfessionWall();

  const [body, setBody] = useState(editing?.body ?? "");
  const [categoryId, setCategoryId] = useState(editing?.category?.id ?? "");
  const [anonymous, setAnonymous] = useState(true);
  const [media, setMedia] = useState<MediaKind>("photo");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [videoId, setVideoId] = useState<string | null>(null);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoKey, setVideoKey] = useState(0);
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const doneRef = useRef(false);

  const create = useCreateConfession();
  const update = useUpdateConfession(editing?.id ?? "");
  const busy = create.isPending || update.isPending;

  const trimmed = body.trim();
  const categories = cats.data ?? [];
  const needsCategory = categories.length > 0;
  const canPost = wall.data?.canPost !== false;
  const requireApproval = wall.data?.requireApproval === true;
  const dirty = editing
    ? body !== editing.body || categoryId !== (editing.category?.id ?? "")
    : !!(body || categoryId || imageUrl || videoId || videoBusy || !anonymous);

  const blocker = cats.isPending
    ? t("mobile.confess.loadingCategories", "Loading categories…")
    : !trimmed
      ? t("mobile.confess.needBody", "Write your confession first.")
      : trimmed.length > CONFESSION_MAX
        ? t("mobile.confess.tooLong", "Keep it under {max} characters.", { max: t.number(CONFESSION_MAX) })
        : needsCategory && !categoryId
          ? t("mobile.confess.needCategory", "Choose a category before posting.")
          : videoBusy
            ? t("mobile.post.videoProcessing", "Your video is still processing — wait for it to finish.")
            : editing && !dirty
              ? t("mobile.confess.noChanges", "Nothing has changed yet.")
              : null;

  // Swipe-back, the Android back button and the header back all ask first.
  const disablePrevention = usePreventRemove(dirty && !done, ({ repeat }) => {
    void confirmAction({
      title: editing ? t("mobile.confess.discardEditTitle", "Discard your changes?") : t("mobile.confess.discardTitle", "Discard your confession?"),
      message: t("mobile.confess.discardMessage", "What you've written will be lost."),
      confirmText: t("mobile.confess.discard", "Discard"),
      destructive: true,
    }).then((ok) => {
      if (ok) repeat();
    });
  });

  const finish = (message: string) => {
    doneRef.current = true;
    setDone(true);
    disablePrevention();
    toast(message, "success");
    leave();
  };

  const submit = () => {
    if (blocker || busy) return;
    setServerError(null);
    const tt = getT();
    if (editing) {
      // Only what changed: the text we were given is masked for filtered words,
      // so sending it back untouched would overwrite the original.
      const textChanged = trimmed !== editing.body.trim();
      const categoryChanged = categoryId !== (editing.category?.id ?? "");
      update.mutate(
        { ...(textChanged ? { body: trimmed } : {}), ...(categoryChanged ? { categoryId: categoryId || null } : {}) },
        {
          onSuccess: ({ item }) =>
            finish(
              item.status === "PENDING" && editing.status === "APPROVED"
                ? tt("mobile.confess.savedHeld", "Saved. It's off the wall until a moderator has had a quick look.")
                : tt("mobile.confess.saved", "Changes saved."),
            ),
          onError: (err) => setServerError(errorMessage(err)),
        },
      );
      return;
    }
    create.mutate(
      {
        body: trimmed,
        isAnonymous: anonymous,
        categoryId: categoryId || undefined,
        imageUrl: media === "photo" && imageUrl ? imageUrl : undefined,
        videoAssetId: media === "video" && videoId ? videoId : undefined,
      },
      {
        onSuccess: ({ item }) =>
          finish(
            item.status === "PENDING"
              ? tt("mobile.confess.postedPending", "Sent. It's waiting for a quick check by a moderator — only you can see it until then.")
              : tt("mobile.confess.posted", "Your confession is on the wall."),
          ),
        onError: (err) => setServerError(errorMessage(err)),
      },
    );
  };

  const switchMedia = async (next: MediaKind) => {
    if (next === media) return;
    const attached = media === "photo" ? !!imageUrl : !!videoId || videoBusy;
    if (attached) {
      const ok = await confirmAction({
        title: media === "photo" ? t("mobile.confess.swapPhotoTitle", "Swap the photo for a video?") : t("mobile.confess.swapVideoTitle", "Swap the video for a photo?"),
        message: t("mobile.confess.swapMessage", "A confession can have one photo or one video, not both. The current one will be removed."),
        confirmText: t("mobile.confess.swap", "Swap"),
      });
      if (!ok) return;
    }
    if (media === "photo") setImageUrl(null);
    else {
      setVideoId(null);
      setVideoBusy(false);
      setVideoKey((k) => k + 1); // unmounts the field, which discards the asset
    }
    setMedia(next);
  };

  const onBusy = useCallback((b: boolean) => setVideoBusy(b), []);
  const isCommitted = useCallback(() => doneRef.current, []);

  const title = editing ? t("mobile.confess.editTitle", "Edit confession") : t("mobile.confess.newTitle", "New confession");

  if (!canPost && !done) {
    return (
      <Page area="journal" title={title} back close onBack={leave}>
        <WallClosedNotice />
        <Button title={t("mobile.confess.backToWall", "Back to the wall")} variant="tonal" onPress={leave} />
      </Page>
    );
  }

  const counter = `${t.number(body.length)} / ${t.number(CONFESSION_MAX)}`;

  return (
    <Page area="journal" title={title} back close onBack={leave}>
      <AppText display style={{ fontSize: 27, lineHeight: 33, marginTop: -spacing.xs }}>
        {editing ? t("mobile.confess.editQuestion", "Change what you said") : t("mobile.confess.question", "What's on your mind?")}
      </AppText>

      <View style={[field, { paddingHorizontal: spacing.lg - 2, paddingTop: spacing.md + 2, paddingBottom: spacing.md, gap: spacing.sm }]}>
        <TextInput
          value={body}
          onChangeText={(v) => setBody(v.slice(0, CONFESSION_MAX))}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          multiline
          autoFocus={!editing}
          placeholder={t("mobile.confess.bodyPlaceholder", "Say the thing you've never said out loud…")}
          placeholderTextColor={colors.textSubtle}
          accessibilityLabel={t("mobile.confess.bodyLabel", "Your confession")}
          accessibilityHint={t("mobile.confess.formatHint", "**bold** and *italic* work")}
          style={{ minHeight: 120, color: colors.text, fontFamily: fonts.regular, fontSize: 15.5, lineHeight: 22, textAlignVertical: "top", padding: 0 }}
        />
        <AppText tone="muted" align="right" style={{ fontSize: 13, lineHeight: 17, fontVariant: ["tabular-nums"] }}>
          {counter}
        </AppText>
      </View>

      {/* Robert's question 2.3: no private individuals; public institutions are fine. */}
      <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
        <Icon name="privacy-tip" size={18} color={colors.textMuted} />
        <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 19 }}>
          {t("mobile.confess.privacyRule", "Don't name private people or share anyone's personal details. Naming public institutions is fine.")}
        </AppText>
      </View>

      {needsCategory || cats.isPending || cats.isError ? (
        <View style={{ gap: spacing.sm + 2 }}>
          <GroupHeading label={t("mobile.confess.pickCategory", "Pick a category")} />
          {cats.isError ? (
            <AppText style={{ color: colors.danger, fontSize: 13.5, lineHeight: 18 }}>{t("mobile.confess.categoriesError", "Couldn't load the categories. Go back and try again.")}</AppText>
          ) : cats.isPending ? (
            <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
              {t("mobile.confess.loading", "Loading…")}
            </AppText>
          ) : (
            <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.confess.category", "Category")} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {categories.map((c) => (
                <Chip key={c.id} label={c.name} emoji={c.emoji ?? undefined} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
              ))}
            </View>
          )}
        </View>
      ) : null}

      {editing ? null : !showMedia ? (
        <Pressable
          onPress={() => setShowMedia(true)}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.confess.addMediaOptional", "Add a photo or video · optional")}
          style={({ pressed }) => [card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, paddingHorizontal: spacing.lg - 2, opacity: pressed ? 0.8 : 1 }]}
        >
          <Icon name="add-photo-alternate" size={22} color={gold} />
          <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{t("mobile.confess.addMedia", "Add a photo or video")}</AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t("mobile.confess.optional", "Optional")}
          </AppText>
        </Pressable>
      ) : (
        <View style={{ gap: spacing.sm + 2 }}>
          <GroupHeading label={t("mobile.confess.addMediaOptional", "Add a photo or video · optional")} />
          <SegmentedControl<MediaKind>
            options={[
              { value: "photo", label: t("mobile.confess.mediaPhoto", "Photo") },
              { value: "video", label: t("mobile.confess.mediaVideo", "Video") },
            ]}
            value={media}
            onChange={(k) => void switchMedia(k)}
            color={colors.brand}
            accessibilityLabel={t("mobile.confess.mediaA11y", "Attach a photo or a video")}
          />
          {media === "photo" ? (
            <ImageField
              label={t("mobile.confess.photo", "Photo")}
              value={imageUrl}
              onChange={setImageUrl}
              color={gold}
              aspect={[4, 3]}
              hint={t("mobile.confess.photoHint", "JPEG, PNG, WebP or GIF up to 8 MB.")}
            />
          ) : (
            <GratitudeVideoField key={videoKey} onChange={setVideoId} onBusyChange={onBusy} isCommitted={isCommitted} color={gold} textColor={gold} />
          )}
        </View>
      )}

      {editing ? (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {editing.isAnonymous
            ? t("mobile.confess.editAnonNote", "It stays anonymous. To change the photo or video, delete it and post again.")
            : t("mobile.confess.editNamedNote", "It stays under your name. To change the photo or video, delete it and post again.")}
        </AppText>
      ) : (
        <View style={[card, { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md + 2, paddingHorizontal: spacing.lg - 2 }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>{t("mobile.confess.postWithName", "Post with my name")}</AppText>
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {anonymous
                ? t("mobile.confess.anonOn", "You're shown as “Anonymous”, with no name or photo. Nobody on the wall can tell it's you.")
                : t("mobile.confess.anonOff", "Your name and photo are shown, and people can open your profile.")}
            </AppText>
          </View>
          <Toggle value={!anonymous} onValueChange={(named) => setAnonymous(!named)} accessibilityLabel={t("mobile.confess.postWithName", "Post with my name")} />
        </View>
      )}

      {requireApproval ? (
        <Notice tone="gold" icon="hourglass-empty" title={t("mobile.confess.approvalTitle", "A moderator checks every confession first")}>
          {t("mobile.confess.approvalMessage", "Yours will go on the wall once it has been looked at. Only you can see it until then.")}
        </Notice>
      ) : null}

      <Button
        title={editing ? t("mobile.confess.save", "Save changes") : t("mobile.confess.post", "Post confession")}
        loading={busy}
        loadingTitle={editing ? t("mobile.confess.saving", "Saving…") : t("mobile.confess.posting", "Posting…")}
        disabled={!!blocker}
        onPress={submit}
      />
      <AppText align="center" style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.sm, color: serverError ? colors.danger : colors.textMuted }} accessibilityLiveRegion="polite">
        {serverError ?? (blocker && trimmed ? blocker : editing ? t("mobile.confess.editHint", "If the new text needs a check, it comes off the wall until a moderator has looked.") : t("mobile.confess.kindHint", "Be honest, be kind. Reports go to our moderators."))}
      </AppText>
    </Page>
  );
}
