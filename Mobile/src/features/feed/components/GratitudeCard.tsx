/**
 * One gratitude entry (feed.md → Gratitude → List wall / React / Delete own).
 * Visibility rules mirrored from the spec:
 *  - Anonymous entries come back as authorId null + "Anonymous"; never link or show a photo.
 *  - Own entries show a status pill: PENDING "Waiting for review", REJECTED "Not approved" + reason.
 *  - Reactions and comments are refused until APPROVED, so they're hidden on own PENDING / REJECTED entries.
 *  - Authors can delete their own entry at any status (hard delete, hearts + comments go too).
 */
import { memo, useCallback, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useQueryClient, type InfiniteData, type QueryClient } from "@tanstack/react-query";
import { ActionPill, ReactionButton, VideoPlayer, useOptimisticReaction } from "@/features/content";
import { gratitudeApi } from "@/features/feed/api/feed-api";
import { feedKeys, useTranslation } from "@/features/feed/hooks/use-feed";
import { useConfirmBlock } from "@/features/social";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, Chip, Emoji, Icon, RichText, StatusPill, toast } from "@/ui";
import type { Feed as F } from "@/types/api-types";
import { ActionSheet } from "./ActionSheet";
import { sendReport } from "./ReportButton";
import { ReportSheet } from "./ReportSheet";

/** Lines shown on the wall before "Read more". */
const CLAMP = 6;

/** Applies a patch to an entry everywhere it is cached (every wall tab + its detail). */
export function patchGratitudeEntry(qc: QueryClient, id: string, patch: Partial<F.FeedGratitudeItem>) {
  qc.setQueriesData<InfiniteData<F.FeedGratitudePage>>({ queryKey: ["gratitude", "list"] }, (d) =>
    d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.map((it) => (it.id === id ? { ...it, ...patch } : it)) })) } : d,
  );
  qc.setQueryData<F.FeedGratitudeItem>(feedKeys.gratitude.entry(id), (e) => (e ? { ...e, ...patch } : e));
}

/** Removes an entry from every cached wall tab. */
function dropGratitudeEntry(qc: QueryClient, id: string) {
  qc.setQueriesData<InfiniteData<F.FeedGratitudePage>>({ queryKey: ["gratitude", "list"] }, (d) =>
    d ? { ...d, pages: d.pages.map((p) => ({ ...p, items: p.items.filter((it) => it.id !== id) })) } : d,
  );
}

export interface GratitudeCardProps {
  item: F.FeedGratitudeItem;
  /** Opens the detail page (wall). Omitted on the detail page itself. */
  onPress?: () => void;
  /** Detail page: no line clamp, no "Read more". */
  full?: boolean;
  /** Called after the author deleted the entry, or the reader blocked the author (detail page goes back). */
  onDeleted?: () => void;
}

export const GratitudeCard = memo(function GratitudeCard({ item, onPress, full, onDeleted }: GratitudeCardProps) {
  const { colors, spacing, radius } = useTheme();
  const statusText = useStatusColors().text;
  const a = useArea("gratitude");
  const qc = useQueryClient();
  const t = useT();
  const [deleting, setDeleting] = useState(false);
  const [bodyLines, setBodyLines] = useState(0);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { confirmBlock } = useConfirmBlock();

  const anonymous = item.isAnonymous || !item.authorId;
  const name = anonymous ? t("mobile.gratitude.anonymous", "Anonymous") : item.authorName;
  const approved = item.status === "APPROVED";
  const canBlock = !anonymous && !item.isOwn;
  const canMenu = !item.isOwn;
  const catEmoji = item.category?.emoji ?? a.emoji;

  const ref = useMemo<F.FeedContentRef>(() => ({ kind: "gratitude", id: item.id, field: "body" }), [item.id]);
  const tr = useTranslation(ref);

  const send = useCallback(
    async (type: F.FeedReactionType) => {
      const r = await gratitudeApi.heart(item.id, type);
      patchGratitudeEntry(qc, item.id, { hearted: r.hearted, heartCount: r.heartCount, myReaction: r.myReaction });
      return { reaction: r.myReaction, count: r.heartCount };
    },
    [qc, item.id],
  );
  const heart = useOptimisticReaction({ reaction: item.myReaction, count: item.heartCount }, send);

  const remove = async () => {
    const ok = await confirmAction({
      title: t("mobile.gratitude.deleteConfirmTitle", "Delete this gratitude post?"),
      message: t("mobile.gratitude.deleteConfirmMessage", "This permanently deletes it, along with its reactions and comments."),
      confirmText: t("mobile.gratitude.delete", "Delete"),
      destructive: true,
    });
    if (!ok) return;
    setDeleting(true);
    try {
      await gratitudeApi.remove(item.id);
      dropGratitudeEntry(qc, item.id);
      qc.removeQueries({ queryKey: feedKeys.gratitude.entry(item.id) });
      void qc.invalidateQueries({ queryKey: feedKeys.gratitude.all });
      toast(t("mobile.gratitude.deleted", "Gratitude post deleted."), "success");
      onDeleted?.();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setDeleting(false);
    }
  };

  const blockAuthor = async () => {
    if (item.authorId && (await confirmBlock(item.authorId, name))) onDeleted?.();
  };

  const openAuthor = () => {
    if (!anonymous && item.authorId) router.push({ pathname: "/u/[id]", params: { id: item.authorId } });
  };

  const body = tr.text ?? item.body;
  const clamp = full ? undefined : CLAMP;
  const image = mediaUrl(item.imageUrl);
  const video = item.video;
  const videoRatio = video?.width && video.height ? video.width / video.height : 16 / 9;

  const content = (
    <View style={{ gap: spacing.sm }}>
      <View>
        {full ? null : (
          // Invisible unclamped copy: tells us whether "Read more" is needed.
          <AppText
            style={{ position: "absolute", opacity: 0, left: 0, right: 0 }}
            onTextLayout={(e) => setBodyLines(e.nativeEvent.lines.length)}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {body}
          </AppText>
        )}
        <RichText text={body} numberOfLines={clamp} selectable={full} />
      </View>
      {!full && bodyLines > CLAMP ? (
        <AppText variant="label" style={{ color: a.text, fontWeight: "700" }}>
          {t("mobile.gratitude.readMore", "Read more")}
        </AppText>
      ) : null}
      {image ? (
        <View style={{ borderRadius: radius.lg, overflow: "hidden", aspectRatio: 4 / 3, backgroundColor: alpha(a.color, "1A") }}>
          <Image
            source={image}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
            accessibilityLabel={t("mobile.gratitude.photoBy", "Photo shared by {name}", { name })}
          />
        </View>
      ) : null}
    </View>
  );

  return (
    <View
      style={{
        borderRadius: radius.xl,
        overflow: "hidden",
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <LinearGradient
        colors={[alpha(a.color, "1F"), alpha(a.second, "0D"), alpha(a.color, "05")]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={{ padding: spacing.md, gap: spacing.md }}
      >
        {/* decorative corner emoji */}
        <Emoji size={44} style={{ position: "absolute", top: -6, right: canMenu ? 56 : spacing.sm, opacity: 0.16 }}>
          {catEmoji}
        </Emoji>

        {/* author row */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Pressable
            onPress={openAuthor}
            disabled={anonymous}
            accessibilityRole={anonymous ? "text" : "link"}
            accessibilityLabel={anonymous ? t("mobile.gratitude.sharedAnonymously", "Shared anonymously") : t("mobile.gratitude.openProfile", "Open {name}'s profile", { name })}
            style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1, minHeight: 44, opacity: pressed ? 0.8 : 1 })}
          >
            <Avatar uri={anonymous ? undefined : mediaUrl(item.authorAvatar)} name={name} anonymous={anonymous} size={40} ringColor={a.color} />
            <View style={{ flex: 1 }}>
              <AppText variant="label" style={{ fontWeight: "700" }}>
                {name}
                {item.isOwn ? (
                  <AppText variant="caption" tone="muted">
                    {"  · " + t("mobile.gratitude.you", "you")}
                  </AppText>
                ) : null}
              </AppText>
              <AppText variant="caption" tone="muted">
                {timeAgo(item.createdAt)}
              </AppText>
            </View>
          </Pressable>
          {canMenu ? (
            <Pressable
              onPress={() => setMenu(true)}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.feed.postMoreOptions", "More options for this post")}
              hitSlop={6}
              style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: pressed ? colors.surfaceHover : "transparent" })}
            >
              <Icon name="more-horiz" size={22} color={colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {/* category + status */}
        {item.category || (item.isOwn && !approved) ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
            {item.category ? <Chip label={item.category.name} emoji={catEmoji} color={a.color} textColor={a.text} /> : null}
            {item.isOwn && item.status === "PENDING" ? <StatusPill label={t("mobile.gratitude.statusPending", "Waiting for review")} color={statusColors.warning} /> : null}
            {item.isOwn && item.status === "REJECTED" ? <StatusPill label={t("mobile.gratitude.statusRejected", "Not approved")} color={statusColors.danger} /> : null}
          </View>
        ) : null}
        {item.isOwn && item.status === "REJECTED" && item.rejectionReason ? (
          <View style={{ padding: spacing.sm, borderRadius: radius.md, backgroundColor: colors.surface, borderLeftWidth: 3, borderLeftColor: statusColors.danger }}>
            <AppText variant="caption" style={{ color: statusText.danger, fontWeight: "700" }}>
              {t("mobile.gratitude.reasonLabel", "Reason:")} <AppText variant="caption">{item.rejectionReason}</AppText>
            </AppText>
          </View>
        ) : null}
        {item.isOwn && item.status === "PENDING" ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.gratitude.pendingHint", "Only you can see this until a moderator approves it.")}
          </AppText>
        ) : null}

        {/* body + photo (tap → detail) */}
        {onPress ? (
          <Pressable
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.gratitude.openPostBy", "Open gratitude post by {name}", { name })}
            style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
          >
            {content}
          </Pressable>
        ) : (
          content
        )}

        {video ? <VideoPlayer videoUrl={video.url} posterUrl={video.posterUrl} aspectRatio={videoRatio} title={t("mobile.gratitude.videoBy", "Video shared by {name}", { name })} color={a.strong} /> : null}

        {tr.available ? (
          <View style={{ flexDirection: "row" }}>
            <Button
              title={
                tr.pending
                  ? t("mobile.feed.translating", "Translating…")
                  : tr.showing
                    ? t("mobile.feed.showOriginal", "Show original")
                    : tr.localeName
                      ? t("mobile.feed.translateTo", "Translate to {language}", { language: tr.localeName })
                      : t("mobile.feed.translate", "Translate")
              }
              icon="translate"
              variant="ghost"
              size="sm"
              color={a.text}
              loading={tr.pending}
              onPress={() => void tr.toggle()}
              accessibilityLabel={tr.showing ? t("mobile.feed.showOriginalA11y", "Show the original text") : t("mobile.feed.translatePostA11y", "Translate this post")}
            />
          </View>
        ) : null}

        {/* actions (sibling of the tappable area) */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-start", gap: spacing.sm }}>
          {approved ? (
            <>
              <ReactionButton reaction={heart.reaction} count={heart.count} onReact={(r) => void heart.react(r)} color={a.text} />
              {onPress ? <ActionPill icon="chat-bubble-outline" label={t("mobile.gratitude.comments", "Comments")} count={item.commentCount} onPress={onPress} color={a.text} /> : null}
            </>
          ) : null}
          {item.isOwn ? (
            <ActionPill icon="delete-outline" label={deleting ? t("mobile.gratitude.deleting", "Deleting…") : t("mobile.gratitude.delete", "Delete")} onPress={() => void remove()} color={statusColors.danger} disabled={deleting} />
          ) : null}
        </View>
      </LinearGradient>
      <ActionSheet
        visible={menu}
        title={t("mobile.gratitude.detailTitle", "Gratitude")}
        onClose={() => setMenu(false)}
        actions={[
          { label: t("mobile.feed.reportThisPost", "Report this post"), icon: "flag", onPress: () => setReporting(true) },
          ...(canBlock ? [{ label: t("mobile.chat.blockAuthor", "Block {name}", { name }), hint: t("mobile.feed.blockHint", "You won't see each other's posts"), icon: "block" as const, destructive: true, onPress: () => void blockAuthor() }] : []),
        ]}
      />
      <ReportSheet visible={reporting} title={t("mobile.feed.reportThisPost", "Report this post")} onClose={() => setReporting(false)} onSubmit={(b) => sendReport("GRATITUDE_POST", item.id, b)} />
    </View>
  );
});
