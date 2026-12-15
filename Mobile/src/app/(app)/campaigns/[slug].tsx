import { useCallback, type ReactNode } from "react";
import { Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useQueryClient } from "@tanstack/react-query";
import { env } from "@/config/env";
import { campaignsApi, compact, contentKeys, eventWhen, longDate, useCampaign, useOptimisticToggle } from "@/features/content";
import { campaignMeta } from "@/features/content/components/CampaignCard";
import { BigStatCard, DetailScroll, PhotoHero, TileRow } from "@/features/money/components/CauseKit";
import { PhotoStrip } from "@/features/content/components/PetitionPhotoStrip";
import { useSession } from "@/features/auth";
import { editHref } from "@/features/submissions";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { DonateButton, money, useDonationsConfig } from "@/features/money";
import { MissionPanel } from "@/features/groups";
import { isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { openWebPath } from "@/lib/utils/web-path";
import { alpha, statusColors, statusTextFor, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, IconButton, Markdown, Page, PageSkeleton, SectionHeader, StatusPill, useCardLook, usePageGutter, type IconName } from "@/ui";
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

function CampaignView({ campaign: c, refreshing, onRefresh }: { campaign: C.CampaignDetail; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const t = useT();
  const gutter = usePageGutter();
  const qc = useQueryClient();
  const me = useSession((s) => s.user);
  const published = c.status === "PUBLISHED";
  const tr = useTranslatedFields("campaign", c.id, CAMPAIGN_FIELDS);
  const canDonate = useDonationsConfig().config.enabled && !c.finished;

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
  const kindLabel = [c.mission ? t("mobile.missions.kind", "Mission") : t("mobile.campaigns.kind", "Campaign"), c.category?.name].filter(Boolean).join(" · ");
  const by = typeof c.submitterNameSnapshot === "string" && c.submitterNameSnapshot ? t("mobile.campaigns.byName", "by {name}", { name: c.submitterNameSnapshot }) : null;
  const statLine = [campaignMeta(c, support.count), by].filter(Boolean).join(" · ");
  const editButton = (
    <View style={{ flexDirection: "row" }}>
      <Button title={t("mobile.submissions.edit", "Edit")} icon="edit" variant="tonal" size="sm" onPress={() => router.push(editHref("campaign", c.id))} />
    </View>
  );

  return (
    <DetailScroll
      accessibilityLabel={c.title}
      right={published ? <IconButton icon="ios-share" label={c.mission ? t("mobile.missions.shareThis", "Share this mission") : t("mobile.campaigns.shareThis", "Share this campaign")} tone="glass" onPress={() => shareCampaign(c)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {c.status === "PENDING" ? (
        <Notice icon="hourglass-top" color={statusColors.warning} title={t("mobile.campaigns.bannerPendingTitle", "In review")}>
          <AppText tone="muted">
            {t("mobile.campaigns.bannerPendingMessage", "Only you can see this for now. Our team will review it and may add dates, a call to action and related stories before it goes live.")}
          </AppText>
          {c.reviewNote ? <AppText tone="muted">{t("mobile.campaigns.note", "Note: {note}", { note: c.reviewNote })}</AppText> : null}
          {editButton}
        </Notice>
      ) : null}
      {c.status === "REJECTED" ? (
        <Notice icon="error-outline" color={statusColors.danger} title={t("mobile.campaigns.statusRejected", "Not approved")}>
          <AppText tone="muted">{c.reviewNote ? t("mobile.campaigns.reason", "Reason: {note}", { note: c.reviewNote }) : c.mission ? t("mobile.missions.rejectedNoReason", "Our team didn't approve this mission.") : t("mobile.campaigns.rejectedNoReason", "Our team didn't approve this campaign.")}</AppText>
          {editButton}
        </Notice>
      ) : null}

      <PhotoHero uri={c.coverUrl} fallbackId={c.id} label={kindLabel} alt={c.title}>
        {c.finished ? (
          <View style={{ position: "absolute", top: spacing.sm + 2, right: spacing.sm + 2, borderRadius: 999, backgroundColor: colors.surface }}>
            <StatusPill label={t("mobile.campaigns.statusFinished", "Finished")} color={statusColors.neutral} />
          </View>
        ) : null}
      </PhotoHero>

      <View style={{ gap: spacing.xs, marginTop: -spacing.xs }}>
        <AppText style={[typography.page, { fontSize: 25, lineHeight: 31 }]} accessibilityRole="header">
          {tr.pick("title", c.title)}
        </AppText>
        <TranslateToggle tr={tr} color={colors.accentInk} />
      </View>

      {c.mission ? (
        <MissionPanel campaign={c} mission={c.mission} by={by} />
      ) : c.raised ? (
        <BigStatCard
          value={money(c.raised.cents, c.raised.currency, c.raised.cents % 100 === 0)}
          label={t.plural("mobile.campaigns.raisedFrom", c.raised.donations, { one: "raised from {count} gift", other: "raised from {count} gifts" })}
          footer={statLine}
          accessibilityLabel={[
            t.plural("mobile.campaigns.raised", c.raised.donations, { one: "{amount} raised from {count} donation", other: "{amount} raised from {count} donations" }, { amount: money(c.raised.cents, c.raised.currency) }),
            statLine,
          ].join(". ")}
        />
      ) : (
        <BigStatCard
          value={compact(support.count)}
          label={t.plural("mobile.campaigns.supporterWord", support.count, { one: "supporter", other: "supporters" })}
          footer={[c.finished || !c.endsAt ? null : campaignMeta(c, support.count).split(" · ")[1], by].filter(Boolean).join(" · ") || null}
          accessibilityLabel={statLine}
        />
      )}

      {c.group ? (
        <Card padding={spacing.md} style={{ gap: 0 }}>
          <TileRow
            icon="groups"
            title={c.group.name}
            sub={t.plural("mobile.campaigns.missionOfGroup", c.group.memberCount, { one: "A mission of this group · {count} member", other: "A mission of this group · {count} members" })}
            accessibilityLabel={t("mobile.campaigns.missionOfGroupA11y", "A mission of {name}. Opens the group", { name: c.group.name })}
            onPress={() => c.group && router.push(`/groups/${c.group.slug}`)}
          />
        </Card>
      ) : null}

      {c.summary ? (
        <AppText tone="muted" style={{ fontSize: 15.5, lineHeight: 22 }}>
          {tr.pick("summary", c.summary)}
        </AppText>
      ) : null}

      {published && !c.mission ? (
        <View style={{ gap: spacing.md }}>
          <DonateButton kind="campaign" id={c.id} name={c.title} slug={c.slug} when={!c.finished} title={t("mobile.campaigns.donateTo", "Donate to this campaign")} />
          <Button
            title={support.on ? t("mobile.campaigns.supportingPill", "Supporting") : t("mobile.campaigns.iSupport", "I support this")}
            icon={support.on ? "check" : "favorite-border"}
            variant={support.on ? "tonal" : canDonate ? "secondary" : "primary"}
            onPress={() => void support.toggle()}
            disabled={support.pending}
            accessibilityState={{ selected: support.on, busy: support.pending }}
            accessibilityLabel={support.on ? t("mobile.campaigns.supportingA11y", "Supporting. Tap to stop supporting") : t("mobile.campaigns.supportA11y", "Support this campaign")}
          />
          {support.on ? (
            <AppText variant="caption" tone="muted" align="center" style={{ marginTop: -spacing.xs }}>
              {support.count > 1
                ? t.plural("mobile.campaigns.youAndOthers", support.count - 1, { one: "You and {count} other support this", other: "You and {count} others support this" }, { count: compact(support.count - 1) })
                : t("mobile.campaigns.firstSupporter", "You're the first supporter")}
            </AppText>
          ) : null}
          {ctaUrl && ctaOk ? (
            <Button title={c.callToAction?.trim() || t("mobile.campaigns.takeAction", "Take action")} icon="open-in-new" variant="secondary" onPress={() => openCta(ctaUrl)} />
          ) : c.callToAction ? (
            <AppText variant="label" style={{ color: colors.accentInk }}>
              {c.callToAction}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {c.mission ? null : dates.length ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <Icon name="event" size={16} color={colors.accentInk} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {dates.join(" · ")}
          </AppText>
        </View>
      ) : published && c.publishedAt ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.campaigns.launched", "Launched {time}", { time: timeAgo(c.publishedAt) })}
        </AppText>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.campaigns.storyHeading", "The story")} />
        <Markdown text={tr.pick("body", c.body)} color={colors.accentInk} />
      </View>

      <PhotoStrip photos={photos} gutter={gutter} />

      {c.petition ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t("mobile.campaigns.signPetition", "Sign the petition")} />
          <Card padding={spacing.md} style={{ gap: 0 }}>
            <TileRow
              icon="draw"
              title={c.petition.title}
              sub={t.plural("mobile.petitions.signaturesCount", c.petition.signatureCount, { one: "{count} signature", other: "{count} signatures" })}
              accessibilityLabel={t("mobile.campaigns.petitionLinkA11y", "Petition: {title}. Open to sign", { title: c.petition.title })}
              onPress={() => c.petition && router.push(`/petitions/${c.petition.slug}`)}
            />
          </Card>
        </View>
      ) : null}

      {c.articles.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t("mobile.campaigns.readHeading", "Read")} />
          <Card padding={spacing.md} style={{ gap: 0 }}>
            {c.articles.map((x, i) => (
              <TileRow
                key={x.id}
                icon="article"
                title={x.title}
                sub={x.excerpt}
                divider={i < c.articles.length - 1}
                accessibilityLabel={t("mobile.campaigns.articleLinkA11y", "Article: {title}", { title: x.title })}
                onPress={() => router.push(`/articles/${x.slug}`)}
              />
            ))}
          </Card>
        </View>
      ) : null}

      {c.events.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t("mobile.campaigns.joinHeading", "Join")} />
          <Card padding={spacing.md} style={{ gap: 0 }}>
            {c.events.map((x, i) => (
              <TileRow
                key={x.id}
                icon={x.isOnline ? "videocam" : "place"}
                title={x.title}
                sub={[eventWhen(x.startsAt), x.isOnline ? t("mobile.events.online", "Online") : x.city].filter(Boolean).join(" · ")}
                divider={i < c.events.length - 1}
                accessibilityLabel={t("mobile.campaigns.eventLinkA11y", "Event: {title}", { title: x.title })}
                onPress={() => router.push(`/events/${x.slug}`)}
              />
            ))}
          </Card>
        </View>
      ) : null}

      {c.room ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t("mobile.campaigns.talkHeading", "Talk about it")} />
          <Card padding={spacing.md} style={{ gap: 0 }}>
            <TileRow
              icon="forum"
              title={t("mobile.campaigns.joinChat", "Join the chat · {name}", { name: c.room.name })}
              sub={t("mobile.campaigns.joinChatHint", "Meet others working on this")}
              accessibilityLabel={t("mobile.campaigns.joinChatA11y", "Join the chat room {name}", { name: c.room.name })}
              onPress={() => c.room && openWebPath(`/chatrooms/${c.room.slug}`)}
            />
          </Card>
        </View>
      ) : null}

      {published ? <Button title={c.mission ? t("mobile.missions.shareThis", "Share this mission") : t("mobile.campaigns.shareThis", "Share this campaign")} icon="ios-share" variant="tonal" onPress={() => shareCampaign(c)} /> : null}
      {published && c.submittedByUserId !== me?.id ? <ReportButton kind="CAMPAIGN" id={c.id} /> : null}
    </DetailScroll>
  );
}

/** Tinted notice card (in review / not approved). */
function Notice({ icon, color, title, children }: { icon: IconName; color: string; title: string; children: ReactNode }) {
  const { spacing, scheme } = useTheme();
  const card = useCardLook();
  return (
    <View style={{ ...card, padding: spacing.lg, gap: spacing.sm, borderColor: alpha(color, scheme === "dark" ? "55" : "66") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
        <Icon name={icon} size={20} color={statusTextFor(color, scheme)} />
        <AppText variant="cardTitle" style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

export default function CampaignDetailScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const q = useCampaign(slug);

  if (q.isPending) return <PageSkeleton layout="detail" />;
  if (!q.data) {
    return (
      <Page area="campaigns" title={t("mobile.campaigns.detailTitle", "Campaign")} back>
        {isApiError(q.error) && q.error.status === 404 ? (
          <EmptyState
            emoji="📣"
            title={t("mobile.campaigns.missingTitle", "This campaign isn't here")}
            message={t("mobile.campaigns.missingMessage", "It may still be in review, archived, or the link is wrong.")}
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
