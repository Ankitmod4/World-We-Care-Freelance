/**
 * One confession, on the wall and at the top of its detail page.
 *  - Anonymous ones come back as authorId null + "Anonymous": no profile link, no photo.
 *  - Your own non-live ones get a status pill (the detail page adds the full banner).
 *  - Reactions and comments need a live (APPROVED) confession, so they're hidden otherwise.
 *  - ⋯ menu: Report (and Block, for a named author) on others'; Edit and Delete on your own.
 */
import { memo, useCallback, useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { Image } from "expo-image";
import { useQueryClient } from "@tanstack/react-query";
import { ActionPill, ReactionButton, VideoPlayer, useOptimisticReaction } from "@/features/content";
import { ActionSheet } from "@/features/feed/components/ActionSheet";
import { ReportSheet } from "@/features/feed/components/ReportSheet";
import { useConfirmBlock } from "@/features/social";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Emoji, Icon, RichText, StatusPill, toast, useCardLook } from "@/ui";
import type { Confessions as Cf, Reaction } from "@/types/api-types";
import { confessionApi, patchConfession, useDeleteConfession } from "../api";
import { STATUS_PILL } from "../labels";

/** Lines shown on the wall before "Read more". */
const CLAMP = 6;

/** Opens the composer to change your own confession's text and category. */
export const editConfession = (id: string) => router.push({ pathname: "/confessions/new", params: { id } });

export interface ConfessionCardProps {
  item: Cf.Item;
  /** Opens the detail page (wall). Omitted on the detail page itself. */
  onPress?: () => void;
  /** Detail page: no line clamp, no comments pill. */
  full?: boolean;
  /** Called after you deleted it, or blocked its author (the detail page goes back). */
  onDeleted?: () => void;
}

export const ConfessionCard = memo(function ConfessionCard({ item, onPress, full, onDeleted }: ConfessionCardProps) {
  const { colors, spacing, radius, gold } = useTheme();
  const card = useCardLook();
  const qc = useQueryClient();
  const t = useT();
  const [bodyLines, setBodyLines] = useState(0);
  const [menu, setMenu] = useState(false);
  const [reporting, setReporting] = useState(false);
  const { confirmBlock } = useConfirmBlock();
  const del = useDeleteConfession();

  const anonymous = item.isAnonymous || !item.authorId;
  const name = anonymous ? t("mobile.confess.anonymous", "Anonymous") : item.authorName;
  const live = item.status === "APPROVED";
  const canBlock = !anonymous && !item.isOwn;
  const pill = item.isOwn && item.status !== "APPROVED" ? STATUS_PILL[item.status] : null;

  const send = useCallback(
    async (type: Reaction) => {
      const r = await confessionApi.react(item.id, type);
      patchConfession(qc, item.id, { supportCount: r.supportCount, myReaction: r.myReaction });
      return { reaction: r.myReaction, count: r.supportCount };
    },
    [qc, item.id],
  );
  const reaction = useOptimisticReaction({ reaction: item.myReaction, count: item.supportCount }, send);

  const remove = async () => {
    const ok = await confirmAction({
      title: t("mobile.confess.deleteConfirmTitle", "Delete this confession?"),
      message: t("mobile.confess.deleteConfirmMessage", "This permanently deletes it, along with its reactions and comments."),
      confirmText: t("mobile.confess.delete", "Delete"),
      destructive: true,
    });
    if (!ok) return;
    try {
      await del.mutateAsync(item.id);
      toast(t("mobile.confess.deleted", "Confession deleted."), "success");
      onDeleted?.();
    } catch (err) {
      toast(errorMessage(err), "error");
    }
  };

  const blockAuthor = async () => {
    if (item.authorId && (await confirmBlock(item.authorId, name))) onDeleted?.();
  };

  const openAuthor = () => {
    if (!anonymous && item.authorId) router.push({ pathname: "/u/[id]", params: { id: item.authorId } });
  };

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
            onTextLayout={(ev) => setBodyLines(ev.nativeEvent.lines.length)}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {item.body}
          </AppText>
        )}
        <RichText text={item.body} numberOfLines={clamp} selectable={full} />
      </View>
      {!full && bodyLines > CLAMP ? (
        <AppText style={{ color: gold, fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{t("mobile.confess.readMore", "Read more")}</AppText>
      ) : null}
      {image ? (
        <View style={{ borderRadius: radius.lg, overflow: "hidden", aspectRatio: 4 / 3, backgroundColor: colors.surfaceMuted }}>
          <Image
            source={image}
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
            accessibilityLabel={t("mobile.confess.photoA11y", "Photo with the confession")}
          />
        </View>
      ) : null}
    </View>
  );

  const ownActions = [
    ...(item.canEdit ? [{ label: t("mobile.confess.edit", "Edit"), icon: "edit" as const, onPress: () => editConfession(item.id) }] : []),
    { label: del.isPending ? t("mobile.confess.deleting", "Deleting…") : t("mobile.confess.delete", "Delete"), icon: "delete-outline" as const, destructive: true, onPress: () => void remove() },
  ];
  const otherActions = [
    ...(live ? [{ label: t("mobile.confess.report", "Report this confession"), icon: "flag" as const, onPress: () => setReporting(true) }] : []),
    ...(canBlock ? [{ label: t("mobile.chat.blockAuthor", "Block {name}", { name }), hint: t("mobile.feed.blockHint", "You won't see each other's posts"), icon: "block" as const, destructive: true, onPress: () => void blockAuthor() }] : []),
  ];
  const actions = item.isOwn ? ownActions : otherActions;

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md - 2 }]}>
      {/* category + status + menu */}
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm + 2, rowGap: spacing.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2 }}>
            <Emoji size={18} color={gold}>
              {item.category?.emoji ?? "💭"}
            </Emoji>
            <AppText style={{ color: gold, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }}>
              {item.category?.name ?? t("mobile.confess.confessionLabel", "Confession")}
            </AppText>
          </View>
          {pill ? <StatusPill label={t.msg(pill.label)} color={pill.color} /> : null}
        </View>
        {actions.length ? (
          <Pressable
            onPress={() => setMenu(true)}
            accessibilityRole="button"
            accessibilityLabel={t("mobile.confess.moreOptions", "More options for this confession")}
            hitSlop={6}
            style={({ pressed }) => ({ width: 32, height: 32, marginVertical: -6, marginRight: -6, borderRadius: 16, alignItems: "center", justifyContent: "center", opacity: pressed ? 0.6 : 1 })}
          >
            <Icon name="more-horiz" size={20} color={colors.textMuted} />
          </Pressable>
        ) : null}
      </View>

      {/* body + photo (tap → detail) */}
      {onPress ? (
        <Pressable
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.confess.openA11y", "Open this confession")}
          style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.985 : 1 }] })}
        >
          {content}
        </Pressable>
      ) : (
        content
      )}

      {video ? <VideoPlayer videoUrl={video.url} posterUrl={video.posterUrl} aspectRatio={videoRatio} title={t("mobile.confess.videoA11y", "Video with the confession")} color={colors.brand} /> : null}

      {/* who · when */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs + 2 }}>
        <Pressable
          onPress={openAuthor}
          disabled={anonymous}
          accessibilityRole={anonymous ? "text" : "link"}
          accessibilityLabel={anonymous ? t("mobile.confess.postedAnonymously", "Posted anonymously") : t("mobile.confess.openProfile", "Open {name}'s profile", { name })}
          hitSlop={6}
        >
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
            {name}
            {item.isOwn ? " (" + t("mobile.confess.you", "you") + ")" : ""}
          </AppText>
        </Pressable>
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
          · {timeAgo(item.createdAt)}
          {item.editedAt ? " · " + t("mobile.confess.edited", "edited") : ""}
        </AppText>
      </View>

      {/* react · comments (live only) */}
      {live ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(r) => void reaction.react(r)} color={gold} />
          {!full && onPress ? <ActionPill icon="chat-bubble-outline" label={t("mobile.confess.comments", "Comments")} count={item.commentCount} onPress={onPress} color={gold} /> : null}
        </View>
      ) : null}

      <ActionSheet visible={menu} title={t("mobile.confess.menuTitle", "Confession")} onClose={() => setMenu(false)} actions={actions} />
      {item.isOwn ? null : (
        <ReportSheet visible={reporting} title={t("mobile.confess.report", "Report this confession")} onClose={() => setReporting(false)} onSubmit={(b) => confessionApi.report(item.id, b)} />
      )}
    </View>
  );
});
