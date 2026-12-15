/**
 * Share post (/post/share?id=…), opened from a post's share icon or menu.
 *
 *  - Repost: posts the original to your followers' feeds, where the app shows
 *    "reposted" with the original embedded (see features/feed/repost).
 *  - Repost with your thoughts: the same, with your words above it.
 *  - Send a link: the system share sheet with the post's web link.
 * Then a preview of the post being shared.
 */
import { useState, type ReactNode } from "react";
import { Platform, Pressable, Share, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/features/auth";
import { feedApi, usePost } from "@/features/feed";
import { PostPreview } from "@/features/feed/components/QuotedPost";
import { postUrl, repostBody } from "@/features/feed/repost";
import { errorMessage, isApiError, queryKeys } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fonts, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, Icon, Page, SkeletonPost, toast, useCardLook, type IconName } from "@/ui";

const THOUGHTS_MAX = 1000;

function OptionCard({ icon, title, subtitle, onPress, disabled, children }: { icon: IconName; title: string; subtitle?: string; onPress?: () => void; disabled?: boolean; children?: ReactNode }) {
  const { spacing, gold, motion } = useTheme();
  const card = useCardLook();
  const inner = (
    <>
      <Icon name={icon} size={22} color={gold} />
      <View style={{ gap: 3, marginTop: spacing.xs }}>
        <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{title}</AppText>
        {subtitle ? (
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
    </>
  );
  const box = { ...card, padding: spacing.lg - 2, paddingTop: spacing.lg, gap: spacing.sm };
  if (!onPress) {
    return (
      <View style={box}>
        {inner}
        {children}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [box, { opacity: disabled ? motion.disabledOpacity : 1, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] }]}
    >
      {inner}
    </Pressable>
  );
}

export default function SharePostScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const qc = useQueryClient();
  const user = useSession((s) => s.user);
  const post = usePost(id);
  const [thoughts, setThoughts] = useState("");
  const [sending, setSending] = useState<"plain" | "thoughts" | null>(null);
  const first = (user?.displayName ?? "").trim().split(/\s+/)[0] || t("mobile.post.you", "You");
  const tooLong = thoughts.trim().length > THOUGHTS_MAX;

  const close = () => (router.canGoBack() ? router.back() : router.replace("/"));

  const repost = async (kind: "plain" | "thoughts") => {
    if (sending || !post.data) return;
    setSending(kind);
    try {
      await feedApi.create({ body: repostBody(post.data.id, kind === "thoughts" ? thoughts : "") });
      void qc.invalidateQueries({ queryKey: queryKeys.feed.all });
      void qc.invalidateQueries({ queryKey: queryKeys.profile.myPosts });
      toast(t("mobile.share.reposted", "Reposted for the people you inspire"), "success");
      close();
    } catch (e) {
      toast(errorMessage(e), "error");
    } finally {
      setSending(null);
    }
  };

  const sendLink = () => {
    const url = postUrl(id);
    const message = t("mobile.share.linkMessage", "A post on World We Care\n{url}", { url });
    void Share.share(Platform.OS === "ios" ? { url, message: t("mobile.share.linkTitle", "A post on World We Care") } : { title: t("mobile.share.linkTitle", "A post on World We Care"), message }).catch(() => undefined);
  };

  let content;
  if (post.isPending) content = <SkeletonPost />;
  else if (!post.data) {
    content =
      isApiError(post.error) && post.error.status === 404 ? (
        <EmptyState
          emoji="🫥"
          title={t("mobile.post.unavailableTitle", "This post isn't available")}
          message={t("mobile.post.unavailableMessage", "It may have been deleted by its author or removed by a moderator.")}
          actionLabel={t("mobile.post.backToFeed", "Back to the feed")}
          onAction={() => router.replace("/")}
        />
      ) : (
        <ErrorView error={post.error} onRetry={() => void post.refetch()} />
      );
  } else {
    content = (
      <>
        <OptionCard
          icon="ios-share"
          title={sending === "plain" ? t("mobile.share.reposting", "Reposting…") : t("mobile.share.repost", "Repost")}
          subtitle={t("mobile.share.repostHint", "Shows in the feeds of the people you inspire as “{name} reposted”", { name: first })}
          onPress={() => void repost("plain")}
          disabled={!!sending}
        />
        <OptionCard icon="chat-bubble-outline" title={t("mobile.share.withThoughts", "Repost with your thoughts")}>
          <TextInput
            value={thoughts}
            onChangeText={(v) => setThoughts(v.slice(0, THOUGHTS_MAX + 100))}
            multiline
            placeholder={t("mobile.share.thoughtsPlaceholder", "Say why it matters to you…")}
            placeholderTextColor={colors.textMuted}
            accessibilityLabel={t("mobile.share.thoughtsA11y", "Your thoughts")}
            style={{ minHeight: 44, maxHeight: 160, fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.text, textAlignVertical: "top", paddingVertical: spacing.xs }}
          />
          {thoughts.trim() ? (
            <View style={{ gap: spacing.xs }}>
              {tooLong ? (
                <AppText variant="caption" style={{ color: colors.danger }}>
                  {t.plural("mobile.share.overLimit", thoughts.trim().length - THOUGHTS_MAX, { one: "{count} character over the limit", other: "{count} characters over the limit" })}
                </AppText>
              ) : null}
              <Button
                title={t("mobile.share.repost", "Repost")}
                loading={sending === "thoughts"}
                loadingTitle={t("mobile.share.reposting", "Reposting…")}
                disabled={tooLong || !!sending}
                onPress={() => void repost("thoughts")}
              />
            </View>
          ) : null}
        </OptionCard>
        <OptionCard icon="share" title={t("mobile.share.sendLink", "Send a link")} subtitle={t("mobile.share.sendLinkHint", "Share it in a message or another app")} onPress={sendLink} />
        <View style={{ ...card, padding: spacing.lg, gap: spacing.sm + 2 }} accessibilityLabel={t("mobile.share.previewA11y", "The post you're sharing")}>
          <PostPreview post={post.data} lines={3} showPhoto={false} />
        </View>
      </>
    );
  }

  return (
    <Page area="feed" title={t("mobile.share.title", "Share post")} close back onBack={close}>
      {content}
    </Page>
  );
}
