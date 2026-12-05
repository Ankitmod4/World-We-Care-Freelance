import { useCallback } from "react";
import { Pressable, Share, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQueryClient } from "@tanstack/react-query";
import { env } from "@/config/env";
import { campaignsApi, compact, contentKeys, Cover, eventWhen, longDate, useCampaign, useOptimisticToggle } from "@/features/content";
import { campaignStatusMeta } from "@/features/content/components/CampaignCard";
import { PhotoStrip } from "@/features/content/components/PetitionPhotoStrip";
import { useSession } from "@/features/auth";
import { editHref } from "@/features/submissions";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { DonateButton, money } from "@/features/money";
import { isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { openWebPath } from "@/lib/utils/web-path";
import { alpha, areas, statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Emoji, Button, Card, EmptyState, ErrorView, GradientButton, Icon, IconButton, LoadingView, Markdown, Page, SectionHeader, StatusPill, usePageGutter, type IconName } from "@/ui";
import type { Content as C } from "@/types/api-types";

const CAMPAIGN_FIELDS = ["title", "summary", "body"] as const;

function shareCampaign(c: C.CampaignDetail) {
  const url = `${env.apiUrl}/campaigns/${c.slug}`;
  const t = getT();
  void Share.share({ title: c.title, message: t("mobile.campaigns.shareMessage", "Support \"{title}\" — {url}", { title: c.title, url }), url }).catch(() => undefined);
}

function openCta(url: string) {
  const u = url.trim();
  if (/^https?:\/\//i.test(u)) void WebBrowser.openBrowserAsync(u);
  else if (u.startsWith("/")) openWebPath(u);
}

/** Tappable row linking to another screen (article, event, petition, chat). */
function LinkRow({ icon, color, title, sub, onPress, label }: { icon: IconName; color: string; title: string; sub?: string; onPress: () => void; label: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        minHeight: 56,
        padding: spacing.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: pressed ? alpha(color, "AA") : colors.border,
        backgroundColor: colors.surface,
        transform: [{ scale: pressed ? 0.985 : 1 }],
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: alpha(color, "1F"), alignItems: "center", justifyContent: "center" }}>
        <Icon name={icon} size={20} color={color} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="label">
          {title}
        </AppText>
        {sub ? (
          <AppText variant="caption" tone="muted">
            {sub}
          </AppText>
        ) : null}
      </View>
      <Icon name="chevron-right" size={22} />
    </Pressable>
  );
}

function CampaignView({ campaign: c, refreshing, onRefresh }: { campaign: C.CampaignDetail; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("campaigns");
  const gutter = usePageGutter();
  const statusText = useStatusColors().text;
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const published = c.status === "PUBLISHED";
  const status = campaignStatusMeta(c.status, c.finished);
  const tr = useTranslatedFields("campaign", c.id, CAMPAIGN_FIELDS);
  const emoji = c.emoji ?? c.category?.emoji ?? a.emoji;

  const invalidate = useCallback(() => void qc.invalidateQueries({ queryKey: contentKeys.campaigns.all }), [qc]);
  const send = useCallback(async (want: boolean) => {
    const r = await campaignsApi.support(c.id, want);
    return { on: r.supporting, count: r.supporterCount };
  }, [c.id]);
  const support = useOptimisticToggle({ on: c.supporting, count: c.supporterCount }, send, invalidate);

  const dates = [
    c.startsAt ? t("mobile.campaigns.fromDate", "From {date}", { date: longDate(c.startsAt) }) : null,
    c.endsAt
      ? c.finished
        ? t("mobile.campaigns.endedDate", "Ended {date}", { date: longDate(c.endsAt) })
        : t("mobile.campaigns.untilDate", "Until {date}", { date: longDate(c.endsAt) })
      : null,
  ].filter((x): x is string => !!x);
  const ctaUrl = c.ctaUrl?.trim() ?? "";
  const ctaOk = /^https?:\/\//i.test(ctaUrl) || ctaUrl.startsWith("/");
  const photos = (c.photos ?? []).filter((p) => p.url !== c.coverUrl);
  const editButton = (
    <View style={{ flexDirection: "row" }}>
      <Button title={t("mobile.submissions.edit", "Edit")} icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push(editHref("campaign", c.id))} />
    </View>
  );

  return (
    <Page
      area="campaigns"
      title={t("mobile.campaigns.detailTitle", "Campaign")}
      subtitle={c.category ? `${c.category.name}` : undefined}
      back
      right={published ? <IconButton icon="share" label={t("mobile.campaigns.shareThis", "Share this campaign")} tone="glass" onPress={() => shareCampaign(c)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {c.status === "PENDING" ? (
        <Card color={statusColors.warning} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="hourglass-top" size={20} color={statusText.warning} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              {t("mobile.campaigns.bannerPendingTitle", "In review")}
            </AppText>
          </View>
          <AppText tone="muted">
            {t("mobile.campaigns.bannerPendingMessage", "Only you can see this for now. Our team will review it and may add dates, a call to action and related stories before it goes live.")}
          </AppText>
          {c.reviewNote ? <AppText tone="muted">{t("mobile.campaigns.note", "Note: {note}", { note: c.reviewNote })}</AppText> : null}
          {editButton}
        </Card>
      ) : null}
      {c.status === "REJECTED" ? (
        <Card color={statusColors.danger} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="error-outline" size={20} color={statusText.danger} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              {t("mobile.campaigns.statusRejected", "Not approved")}
            </AppText>
          </View>
          <AppText tone="muted">{c.reviewNote ? t("mobile.campaigns.reason", "Reason: {note}", { note: c.reviewNote }) : t("mobile.campaigns.rejectedNoReason", "Our team didn't approve this campaign.")}</AppText>
          {editButton}
        </Card>
      ) : null}

      {/* Hero */}
      <Cover uri={c.coverUrl} emoji={emoji} palette={{ color: a.color, deep: a.deep }} aspectRatio={16 / 10} alt={c.title}>
        {c.coverUrl ? (
          <LinearGradient colors={[alpha(colors.text, "00"), colors.scrim]} style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "55%" }} pointerEvents="none" />
        ) : null}
        <View style={{ position: "absolute", top: spacing.md, right: spacing.md, borderRadius: radius.pill, backgroundColor: colors.surface }}>
          <StatusPill label={status.label} color={status.color} />
        </View>
        {c.coverUrl && c.emoji ? (
          <View style={{ position: "absolute", bottom: spacing.md, left: spacing.md, width: 52, height: 52, borderRadius: 26, backgroundColor: colors.glass, alignItems: "center", justifyContent: "center" }}>
            <Emoji size={28}>
              {c.emoji}
            </Emoji>
          </View>
        ) : null}
      </Cover>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="title" accessibilityRole="header">
          {tr.pick("title", c.title)}
        </AppText>
        <TranslateToggle tr={tr} color={a.text} />
        {c.summary ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
            <AppText variant="lede" tone="muted">
              {tr.pick("summary", c.summary)}
            </AppText>
          </View>
        ) : null}
        {dates.length ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <Icon name="event" size={16} color={a.text} />
            <AppText variant="caption" tone="muted">
              {dates.join(" · ")}
            </AppText>
          </View>
        ) : published && c.publishedAt ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.campaigns.launched", "Launched {time}", { time: timeAgo(c.publishedAt) })}
          </AppText>
        ) : null}
      </View>

      {/* Support + CTA */}
      {published ? (
        <Card padding={spacing.lg} color={a.color} tinted style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <Emoji size={30}>
              {support.on ? "💖" : "🤝"}
            </Emoji>
            <View
              style={{ flex: 1 }}
              accessible
              accessibilityLabel={t.plural("mobile.campaigns.supportersCount", support.count, { one: "{count} supporter", other: "{count} supporters" })}
            >
              <AppText variant="stat" style={{ color: a.text, fontVariant: ["tabular-nums"] }}>
                {compact(support.count)}
              </AppText>
              <AppText variant="caption" tone="muted">
                {support.on
                  ? support.count > 1
                    ? t.plural("mobile.campaigns.youAndOthers", support.count - 1, { one: "You and {count} other support this", other: "You and {count} others support this" }, { count: compact(support.count - 1) })
                    : t("mobile.campaigns.firstSupporter", "You're the first supporter")
                  : t.plural("mobile.campaigns.supporterWord", support.count, { one: "supporter", other: "supporters" })}
              </AppText>
            </View>
          </View>
          <GradientButton
            title={support.on ? t("mobile.campaigns.supportingPill", "Supporting") : t("mobile.campaigns.iSupport", "I support this")}
            icon={support.on ? "favorite" : "favorite-border"}
            gradient={support.on ? [areas.progress.strong, areas.progress.deep] : [a.strong, a.deep]}
            onPress={() => void support.toggle()}
            disabled={support.pending}
            accessibilityState={{ selected: support.on, busy: support.pending }}
            accessibilityLabel={support.on ? t("mobile.campaigns.supportingA11y", "Supporting. Tap to stop supporting") : t("mobile.campaigns.supportA11y", "Support this campaign")}
          />
          {c.raised ? (
            <AppText variant="label">
              {t.plural("mobile.campaigns.raised", c.raised.donations, {
                one: "{amount} raised from {count} donation",
                other: "{amount} raised from {count} donations",
              }, { amount: money(c.raised.cents, c.raised.currency) })}
            </AppText>
          ) : null}
          <DonateButton kind="campaign" id={c.id} name={c.title} slug={c.slug} when={published} />
          {ctaUrl && ctaOk ? (
            <Button title={c.callToAction?.trim() || t("mobile.campaigns.takeAction", "Take action")} icon="open-in-new" variant="secondary" color={a.color} textColor={a.text} onPress={() => openCta(ctaUrl)} />
          ) : c.callToAction ? (
            <AppText variant="label" style={{ color: a.text }}>
              {c.callToAction}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader emoji="📖" title={t("mobile.campaigns.storyHeading", "The story")} />
        <Markdown text={tr.pick("body", c.body)} color={a.text} />
      </View>

      <PhotoStrip photos={photos} gutter={gutter} />

      {c.petition ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader emoji="✍️" title={t("mobile.campaigns.signPetition", "Sign the petition")} />
          <LinkRow
            icon="draw"
            color={areas.petitions.strong}
            title={c.petition.title}
            sub={t.plural("mobile.petitions.signaturesCount", c.petition.signatureCount, { one: "{count} signature", other: "{count} signatures" })}
            label={t("mobile.campaigns.petitionLinkA11y", "Petition: {title}. Open to sign", { title: c.petition.title })}
            onPress={() => c.petition && router.push(`/petitions/${c.petition.slug}`)}
          />
        </View>
      ) : null}

      {c.articles.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader emoji="📰" title={t("mobile.campaigns.readHeading", "Read")} />
          {c.articles.map((x) => (
            <LinkRow
              key={x.id}
              icon="article"
              color={areas.articles.strong}
              title={x.title}
              sub={x.excerpt ?? undefined}
              label={t("mobile.campaigns.articleLinkA11y", "Article: {title}", { title: x.title })} onPress={() => router.push(`/articles/${x.slug}`)} />
          ))}
        </View>
      ) : null}

      {c.events.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader emoji="📅" title={t("mobile.campaigns.joinHeading", "Join")} />
          {c.events.map((x) => (
            <LinkRow
              key={x.id}
              icon={x.isOnline ? "videocam" : "place"}
              color={areas.events.strong}
              title={x.title}
              sub={[eventWhen(x.startsAt), x.isOnline ? t("mobile.events.online", "Online") : x.city].filter(Boolean).join(" · ")}
              label={t("mobile.campaigns.eventLinkA11y", "Event: {title}", { title: x.title })}
              onPress={() => router.push(`/events/${x.slug}`)}
            />
          ))}
        </View>
      ) : null}

      {c.room ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader emoji="💬" title={t("mobile.campaigns.talkHeading", "Talk about it")} />
          <LinkRow
            icon="forum"
            color={areas.social.strong}
            title={t("mobile.campaigns.joinChat", "Join the chat · {name}", { name: c.room.name })}
            sub={t("mobile.campaigns.joinChatHint", "Meet others working on this")}
            label={t("mobile.campaigns.joinChatA11y", "Join the chat room {name}", { name: c.room.name })}
            onPress={() => c.room && openWebPath(`/chatrooms/${c.room.slug}`)}
          />
        </View>
      ) : null}

      {published ? <Button title={t("mobile.campaigns.shareThis", "Share this campaign")} icon="share" variant="tonal" color={a.color} textColor={a.text} onPress={() => shareCampaign(c)} /> : null}
      {published && c.submittedByUserId !== me?.id ? <ReportButton kind="CAMPAIGN" id={c.id} /> : null}
    </Page>
  );
}

export default function CampaignDetailScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const a = useArea("campaigns");
  const q = useCampaign(slug);

  if (q.isPending) return <LoadingView />;
  if (!q.data) {
    return (
      <Page area="campaigns" title={t("mobile.campaigns.detailTitle", "Campaign")} back>
        {isApiError(q.error) && q.error.status === 404 ? (
          <EmptyState
            emoji="📣"
            title={t("mobile.campaigns.missingTitle", "This campaign isn't here")}
            message={t("mobile.campaigns.missingMessage", "It may still be in review, archived, or the link is wrong.")}
            color={a.color}
            actionLabel={t("mobile.campaigns.browse", "Browse campaigns")}
            onAction={() => router.replace("/campaigns")}
          />
        ) : (
          <>
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
            <Button title={t("mobile.campaigns.browse", "Browse campaigns")} variant="secondary" onPress={() => router.replace("/campaigns")} />
          </>
        )}
      </Page>
    );
  }
  return <CampaignView campaign={q.data.campaign} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;
}
