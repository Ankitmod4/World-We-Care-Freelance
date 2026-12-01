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
import { DonateButton } from "@/features/money";
import { timeAgo } from "@/lib/utils/time-ago";
import { openWebPath } from "@/lib/utils/web-path";
import { alpha, areas, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, GradientButton, Icon, IconButton, LoadingView, Markdown, Page, SectionHeader, StatusPill, usePageGutter, type IconName } from "@/ui";
import type { Content as C } from "@/types/api-types";

function shareCampaign(c: C.CampaignDetail) {
  const url = `${env.apiUrl}/campaigns/${c.slug}`;
  void Share.share({ title: c.title, message: `Support "${c.title}" — ${url}`, url }).catch(() => undefined);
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
        <AppText variant="label" numberOfLines={2}>
          {title}
        </AppText>
        {sub ? (
          <AppText variant="caption" tone="muted" numberOfLines={1}>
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
  const a = useArea("campaigns");
  const gutter = usePageGutter();
  const qc = useQueryClient();
  const published = c.status === "PUBLISHED";
  const status = campaignStatusMeta(c.status, c.finished);
  const emoji = c.emoji ?? c.category?.emoji ?? a.emoji;

  const invalidate = useCallback(() => void qc.invalidateQueries({ queryKey: contentKeys.campaigns.all }), [qc]);
  const send = useCallback(async () => {
    const r = await campaignsApi.support(c.id);
    return { on: r.supporting, count: r.supporterCount };
  }, [c.id]);
  const support = useOptimisticToggle({ on: c.supporting, count: c.supporterCount }, send, invalidate);

  const dates = [c.startsAt ? `From ${longDate(c.startsAt)}` : null, c.endsAt ? `${c.finished ? "Ended" : "Until"} ${longDate(c.endsAt)}` : null].filter((x): x is string => !!x);
  const ctaUrl = c.ctaUrl?.trim() ?? "";
  const ctaOk = /^https?:\/\//i.test(ctaUrl) || ctaUrl.startsWith("/");
  const photos = (c.photos ?? []).filter((p) => p.url !== c.coverUrl);

  return (
    <Page
      area="campaigns"
      title="Campaign 📣"
      subtitle={c.category ? `${c.category.emoji ? `${c.category.emoji} ` : ""}${c.category.name}` : undefined}
      back
      right={published ? <IconButton icon="share" label="Share this campaign" tone="glass" onPress={() => shareCampaign(c)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {c.status === "PENDING" ? (
        <Card color={statusColors.warning} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="hourglass-top" size={20} color={statusColors.warning} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              In review ⏳
            </AppText>
          </View>
          <AppText tone="muted">Only you can see this for now. Our team will review it and may add dates, a call to action and related stories before it goes live.</AppText>
          {c.reviewNote ? <AppText tone="muted">Note: {c.reviewNote}</AppText> : null}
        </Card>
      ) : null}
      {c.status === "REJECTED" ? (
        <Card color={statusColors.danger} tinted>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
            <Icon name="error-outline" size={20} color={statusColors.danger} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              Not approved
            </AppText>
          </View>
          <AppText tone="muted">{c.reviewNote ? `Reason: ${c.reviewNote}` : "Our team didn't approve this campaign."}</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Submit a new one" icon="add" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push("/campaigns/new")} />
          </View>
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
            <AppText style={{ fontSize: 28, lineHeight: 34 }} accessibilityElementsHidden importantForAccessibility="no">
              {c.emoji}
            </AppText>
          </View>
        ) : null}
      </Cover>

      <View style={{ gap: spacing.sm }}>
        <AppText variant="title" accessibilityRole="header">
          {c.title}
        </AppText>
        {c.summary ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
            <AppText style={{ fontStyle: "italic" }} tone="muted">
              {c.summary}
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
            Launched {timeAgo(c.publishedAt)}
          </AppText>
        ) : null}
      </View>

      {/* Support + CTA */}
      {published ? (
        <Card padding={spacing.lg} color={a.color} tinted style={{ gap: spacing.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <AppText style={{ fontSize: 30, lineHeight: 36 }} accessibilityElementsHidden importantForAccessibility="no">
              {support.on ? "💖" : "🤝"}
            </AppText>
            <View style={{ flex: 1 }} accessible accessibilityLabel={`${support.count} supporters`}>
              <AppText style={{ fontSize: 22, lineHeight: 28, fontWeight: "700", color: a.text, fontVariant: ["tabular-nums"] }}>{compact(support.count)}</AppText>
              <AppText variant="caption" tone="muted">
                {support.on ? (support.count > 1 ? `You and ${compact(support.count - 1)} others support this` : "You're the first supporter 🎉") : support.count === 1 ? "supporter" : "supporters"}
              </AppText>
            </View>
          </View>
          <GradientButton
            title={support.on ? "Supporting ✓" : "I support this"}
            icon={support.on ? "favorite" : "favorite-border"}
            gradient={support.on ? [areas.progress.strong, areas.progress.deep] : [a.strong, a.deep]}
            onPress={() => void support.toggle()}
            disabled={support.pending}
            accessibilityState={{ selected: support.on, busy: support.pending }}
            accessibilityLabel={support.on ? "Supporting. Tap to stop supporting" : "Support this campaign"}
          />
          <DonateButton kind="campaign" id={c.id} name={c.title} slug={c.slug} when={published} />
          {ctaUrl && ctaOk ? (
            <Button title={c.callToAction?.trim() || "Take action"} icon="open-in-new" variant="secondary" color={a.color} textColor={a.text} onPress={() => openCta(ctaUrl)} />
          ) : c.callToAction ? (
            <AppText variant="label" style={{ color: a.text }}>
              👉 {c.callToAction}
            </AppText>
          ) : null}
        </Card>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="The story 📖" />
        <Markdown text={c.body} color={a.text} />
      </View>

      <PhotoStrip photos={photos} gutter={gutter} />

      {c.petition ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Sign the petition ✍️" />
          <LinkRow
            icon="draw"
            color={areas.petitions.strong}
            title={c.petition.title}
            sub={`${c.petition.signatureCount.toLocaleString()} ${c.petition.signatureCount === 1 ? "signature" : "signatures"}`}
            label={`Petition: ${c.petition.title}. Open to sign`}
            onPress={() => c.petition && router.push(`/petitions/${c.petition.slug}`)}
          />
        </View>
      ) : null}

      {c.articles.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Read 📰" />
          {c.articles.map((x) => (
            <LinkRow key={x.id} icon="article" color={areas.articles.strong} title={x.title} sub={x.excerpt ?? undefined} label={`Article: ${x.title}`} onPress={() => router.push(`/articles/${x.slug}`)} />
          ))}
        </View>
      ) : null}

      {c.events.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Join 📅" />
          {c.events.map((x) => (
            <LinkRow
              key={x.id}
              icon={x.isOnline ? "videocam" : "place"}
              color={areas.events.strong}
              title={x.title}
              sub={[eventWhen(x.startsAt), x.isOnline ? "Online" : x.city].filter(Boolean).join(" · ")}
              label={`Event: ${x.title}`}
              onPress={() => router.push(`/events/${x.slug}`)}
            />
          ))}
        </View>
      ) : null}

      {c.room ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title="Talk about it 💬" />
          <LinkRow
            icon="forum"
            color={areas.social.strong}
            title={`Join the chat · ${c.room.name}`}
            sub="Meet others working on this"
            label={`Join the chat room ${c.room.name}`}
            onPress={() => c.room && openWebPath(`/chatrooms/${c.room.slug}`)}
          />
        </View>
      ) : null}

      {published ? <Button title="Share this campaign" icon="share" variant="tonal" color={a.color} textColor={a.text} onPress={() => shareCampaign(c)} /> : null}
    </Page>
  );
}

export default function CampaignDetailScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const q = useCampaign(slug);

  if (q.isPending) return <LoadingView />;
  if (!q.data) {
    return (
      <Page area="campaigns" title="Campaign 📣" back>
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        <Button title="Browse campaigns" variant="secondary" onPress={() => router.replace("/campaigns")} />
      </Page>
    );
  }
  return <CampaignView campaign={q.data.campaign} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;
}
