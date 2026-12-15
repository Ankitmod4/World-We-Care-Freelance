import { useCallback, useState } from "react";
import { Pressable, Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { env } from "@/config/env";
import { contentKeys, longDate, petitionsApi, ReactionButton, useOptimisticReaction, usePetition, VideoPlayer } from "@/features/content";
import { petitionState } from "@/features/content/components/PetitionCard";
import { PhotoStrip } from "@/features/content/components/PetitionPhotoStrip";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { BigStatCard, DetailScroll, PhotoHero, SwitchCard, TileRow } from "@/features/money/components/CauseKit";
import { ActionSheet, type SheetAction } from "@/features/feed/components/ActionSheet";
import { usePostableGroups } from "@/features/groups";
import { editHref } from "@/features/submissions";
import { errorMessage, isApiError } from "@/lib/api";
import { getT, useT, type TFunction } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, statusTextFor, useStatusColors, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Button,
  Card,
  EmptyState,
  ErrorView,
  Icon,
  IconButton,
  Markdown,
  Page,
  PageSkeleton,
  SectionHeader,
  TextField,
  toast,
  useCardLook,
  usePageGutter,
  type IconName,
} from "@/ui";
import type { Content as C } from "@/types/api-types";

const PETITION_FIELDS = ["title", "summary", "body"] as const;

const COMMENT_MAX = 400;

function sharePetition(p: C.PetitionDetail) {
  const url = `${env.apiUrl}/petitions/${p.slug}`;
  const t = getT();
  void Share.share({ title: p.title, message: t("mobile.petitions.shareMessage", "Sign \"{title}\" — {url}", { title: p.title, url }), url }).catch(() => undefined);
}

/** Celebratory line under the progress bar. */
function progressCopy(t: TFunction, p: C.PetitionDetail): string {
  const n = p.signatureCount;
  if (p.goal && n >= p.goal) return t("mobile.petitions.progressGoalReached", "Goal reached! Every extra voice still helps");
  if (p.hasSigned)
    return n > 1
      ? t.plural("mobile.petitions.progressYouAndOthers", n - 1, { one: "You and {count} other have signed", other: "You and {count} others have signed" })
      : t("mobile.petitions.progressFirstSigner", "You were the first to sign");
  if (n === 0) return t("mobile.petitions.progressBeFirst", "Be the first to sign");
  if (p.goal) {
    const left = p.goal - n;
    return n / p.goal >= 0.75
      ? t("mobile.petitions.progressAlmost", "Almost there — just {count} more to go!", { count: t.number(left) })
      : t.plural("mobile.petitions.progressToGoal", left, { one: "{count} more signature to reach the goal", other: "{count} more signatures to reach the goal" });
  }
  return t.plural("mobile.petitions.progressSoFar", n, { one: "{count} person has signed so far", other: "{count} people have signed so far" });
}

/** "Priya, Tomás and 7,840 others" from the newest named signers. */
function signersLine(t: TFunction, data: C.PetitionDetailResponse): string | null {
  const names = data.signatures.slice(0, 2).map((s) => s.name.split(/\s+/)[0] ?? s.name);
  if (!names.length) return null;
  const others = Math.max(0, data.petition.signatureCount - names.length);
  if (others > 0) return t.plural("mobile.petitions.namesAndOthers", others, { one: "{names} and {count} other", other: "{names} and {count} others" }, { names: names.join(", "), count: t.number(others) });
  return names.length === 2 ? t("mobile.petitions.twoNames", "{first} and {second}", { first: names[0] ?? "", second: names[1] ?? "" }) : (names[0] ?? null);
}

function Banner({ icon, color, title, message }: { icon: IconName; color: string; title: string; message?: string }) {
  const { spacing, scheme } = useTheme();
  const card = useCardLook();
  return (
    <View style={{ ...card, padding: spacing.lg, gap: spacing.xs, borderColor: alpha(color, scheme === "dark" ? "55" : "66") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
        <Icon name={icon} size={20} color={statusTextFor(color, scheme)} />
        <AppText variant="cardTitle" style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      {message ? <AppText tone="muted">{message}</AppText> : null}
    </View>
  );
}

/** "Sign petition" sheet (✕ header): photo, "N to go", show-my-name switch, optional comment. */
function SignView({ petition: p, onClose, onSend, busy }: { petition: C.PetitionDetail; onClose: () => void; onSend: (b: C.SignPetitionRequest) => void; busy: boolean }) {
  const { spacing, typography } = useTheme();
  const t = useT();
  const [comment, setComment] = useState("");
  const [showName, setShowName] = useState(true);
  const left = p.goal ? p.goal - p.signatureCount : 0;

  return (
    <Page area="petitions" title={t("mobile.petitions.signTitle", "Sign petition")} back close onBack={onClose}>
      <PhotoHero uri={p.coverUrl ?? p.video?.posterUrl ?? p.photos[0]?.url} fallbackId={p.id} aspectRatio={3.24} alt={p.title} />
      <View style={{ gap: spacing.xxs }}>
        <AppText style={[typography.page, { fontSize: 26, lineHeight: 32 }]} accessibilityRole="header">
          {left > 0 ? t("mobile.petitions.toGo", "{count} to go", { count: t.number(left) }) : t("mobile.petitions.addYourName", "Add your name")}
        </AppText>
        <AppText tone="muted">{p.title}</AppText>
      </View>
      <SwitchCard
        label={showName ? t("mobile.petitions.nameShown", "Your name is shown to the starter") : t("mobile.petitions.nameHidden", "You're counted, but your name is hidden")}
        value={showName}
        onValueChange={setShowName}
      />
      <TextField
        label={t("mobile.petitions.signCommentLabel", "Why are you signing? (optional)")}
        value={comment}
        onChangeText={setComment}
        maxLength={COMMENT_MAX}
        multiline
        placeholder={t("mobile.petitions.signCommentPlaceholder", "A line about why this matters to you")}
        hint={`${t.number(comment.length)}/${t.number(COMMENT_MAX)}`}
        style={{ minHeight: 72, textAlignVertical: "top" }}
      />
      <Button
        title={t("mobile.petitions.signTitle", "Sign petition")}
        loading={busy}
        loadingTitle={t("mobile.petitions.signing", "Signing…")}
        onPress={() => onSend({ comment: comment.trim() || null, anonymous: showName ? undefined : true })}
      />
    </Page>
  );
}

function PetitionView({ data, onRefresh, refreshing }: { data: C.PetitionDetailResponse; onRefresh: () => void; refreshing: boolean }) {
  const { colors, spacing, typography, radius } = useTheme();
  const t = useT();
  const gutter = usePageGutter();
  const statusText = useStatusColors().text;
  const qc = useQueryClient();
  const p = data.petition;
  const slug = p.slug;
  const state = petitionState(p);
  const tr = useTranslatedFields("petition", p.id, PETITION_FIELDS);
  const visible = p.status === "APPROVED" || p.status === "CLOSED";
  const [signing, setSigning] = useState(false);

  const invalidate = useCallback(() => void qc.invalidateQueries({ queryKey: contentKeys.petitions.all }), [qc]);

  const sign = useMutation({
    mutationFn: (b: C.SignPetitionRequest) => petitionsApi.sign(slug, b),
    onSuccess: (r) => {
      qc.setQueryData<C.PetitionDetailResponse>(contentKeys.petitions.detail(slug), (old) =>
        old ? { ...old, petition: { ...old.petition, hasSigned: r.signed, signatureCount: r.signatureCount } } : old,
      );
      const tt = getT();
      toast(r.signed ? tt("mobile.petitions.signed", "Signed — thank you for adding your voice!") : tt("mobile.petitions.withdrawn", "Your signature was withdrawn."), "success");
      setSigning(false);
      invalidate();
    },
    onError: (err) => {
      toast(errorMessage(err), "error");
      invalidate();
    },
  });

  const close = useMutation({
    mutationFn: () => petitionsApi.close(slug),
    onSuccess: () => {
      const tt = getT();
      toast(tt("mobile.petitions.closed", "Petition closed. Its signatures are kept."), "success");
      invalidate();
    },
    onError: (err) => toast(errorMessage(err), "error"),
  });

  const sendReaction = useCallback(
    async (type: C.ContentReactionType) => {
      const r = await petitionsApi.react(slug, type);
      return { reaction: r.myReaction, count: r.reactionCount };
    },
    [slug],
  );
  const reaction = useOptimisticReaction({ reaction: p.myReaction, count: p.reactionCount }, sendReaction, invalidate);

  const withdraw = async () => {
    if (
      await confirmAction({
        title: t("mobile.petitions.withdrawTitle", "Withdraw your signature?"),
        message: p.open ? t("mobile.petitions.withdrawOpen", "You can sign again later.") : t("mobile.petitions.withdrawClosed", "This petition has closed, so you won't be able to sign it again."),
        confirmText: t("mobile.petitions.withdraw", "Withdraw"),
        destructive: true,
      })
    ) {
      sign.mutate({ signed: false });
    }
  };
  const closePetition = async () => {
    if (
      await confirmAction({
        title: t("mobile.petitions.closeTitle", "Close this petition?"),
        message: t("mobile.petitions.closeMessage", "It stops taking new signatures for good. The page, signatures and count are kept."),
        confirmText: t("mobile.petitions.closePetition", "Close petition"),
        destructive: true,
      })
    ) {
      close.mutate();
    }
  };

  if (signing && p.open && !p.hasSigned) {
    return <SignView petition={p} busy={sign.isPending} onClose={() => setSigning(false)} onSend={(b) => sign.mutate({ ...b, signed: true })} />;
  }

  const photos = p.photos.filter((x) => x.url !== p.coverUrl);
  const kindLabel = [t("mobile.petitions.kind", "Petition"), p.category?.name].filter(Boolean).join(" · ");
  const pct = p.goal ? Math.min(1, p.signatureCount / p.goal) : null;
  const statLabel = p.goal
    ? t("mobile.petitions.signedOfGoal", "signed · Goal {goal}", { goal: t.number(p.goal) })
    : t.plural("mobile.petitions.signedWord", p.signatureCount, { one: "signed", other: "signed" });
  const names = signersLine(t, data);

  return (
    <DetailScroll
      accessibilityLabel={p.title}
      right={visible ? <IconButton icon="ios-share" label={t("mobile.petitions.shareThis", "Share this petition")} tone="glass" onPress={() => sharePetition(p)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {p.status === "PENDING" ? (
        <Banner
          icon="hourglass-top"
          color={statusColors.warning}
          title={t("mobile.petitions.bannerPendingTitle", "In review")}
          message={t("mobile.petitions.bannerPendingMessage", "A moderator will look at it soon. Only you can see it until it's approved — we'll send you a notification.")}
        />
      ) : null}
      {p.status === "REJECTED" ? (
        <Banner
          icon="error-outline"
          color={statusColors.danger}
          title={t("mobile.petitions.statusRejected", "Not approved")}
          message={p.rejectionReason ? t("mobile.petitions.reason", "Reason: {reason}", { reason: p.rejectionReason }) : t("mobile.petitions.rejectedNoReason", "A moderator didn't approve this petition.")}
        />
      ) : null}
      {p.isMine && (p.status === "PENDING" || p.status === "REJECTED") ? (
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.submissions.edit", "Edit")} icon="edit" variant="tonal" size="sm" onPress={() => router.push(editHref("petition", p.id))} />
        </View>
      ) : null}
      {p.status === "CLOSED" ? (
        <Banner
          icon="lock-outline"
          color={statusColors.neutral}
          title={t("mobile.petitions.bannerClosedTitle", "This petition is closed")}
          message={t("mobile.petitions.bannerClosedMessage", "It no longer takes signatures. Thank you to everyone who signed.")}
        />
      ) : null}
      {p.status === "APPROVED" && !p.open ? (
        <Banner
          icon="event-busy"
          color={statusColors.neutral}
          title={t("mobile.petitions.bannerEndedTitle", "Signing has ended")}
          message={p.closesAt ? t("mobile.petitions.closedOn", "It closed on {date}.", { date: longDate(p.closesAt) }) : undefined}
        />
      ) : null}

      <View style={{ gap: spacing.md }}>
        {p.video ? (
          <VideoPlayer
            videoUrl={p.video.url}
            posterUrl={p.video.posterUrl ?? p.coverUrl}
            aspectRatio={p.video.width && p.video.height ? p.video.width / p.video.height : undefined}
            title={p.title}
            color={colors.accent}
          />
        ) : (
          <PhotoHero uri={p.coverUrl} fallbackId={p.id} label={kindLabel} alt={p.title} />
        )}
        <PhotoStrip photos={photos} gutter={gutter} />
      </View>

      <View style={{ gap: spacing.sm, marginTop: -spacing.xs }}>
        <AppText style={[typography.page, { fontSize: 25, lineHeight: 31 }]} accessibilityRole="header">
          {tr.pick("title", p.title)}
        </AppText>
        <TranslateToggle tr={tr} color={colors.accentInk} />
        <Pressable
          disabled={!p.creatorUserId}
          onPress={() => p.creatorUserId && router.push(`/u/${p.creatorUserId}`)}
          accessibilityRole={p.creatorUserId ? "button" : "text"}
          accessibilityLabel={t("mobile.petitions.startedByA11y", "Started by {name}, {time}", { name: p.creatorName, time: timeAgo(p.createdAt) })}
          style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.md, rowGap: 2 }}
        >
          <AppText tone="muted" style={{ fontSize: 15 }}>
            {t("mobile.petitions.startedByLabel", "Started by")}
          </AppText>
          <AppText style={{ fontSize: 16, fontWeight: "600" }}>{p.creatorName}</AppText>
        </Pressable>
      </View>

      <BigStatCard
        value={t.number(p.signatureCount)}
        label={statLabel}
        progress={pct === null ? null : Math.max(pct, p.signatureCount > 0 ? 0.03 : 0)}
        footer={names ?? progressCopy(t, p)}
        accessibilityLabel={[
          p.goal
            ? t("mobile.petitions.progressOfGoal", "{count} of {goal} signatures", { count: t.number(p.signatureCount), goal: t.number(p.goal) })
            : t.plural("mobile.petitions.signaturesCount", p.signatureCount, { one: "{count} signature", other: "{count} signatures" }),
          names,
        ]
          .filter(Boolean)
          .join(". ")}
      />

      {p.hasSigned ? (
        <View style={{ gap: spacing.xs }}>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.sm, minHeight: 50, borderRadius: radius.lg, backgroundColor: colors.successSoft }}>
            <Icon name="check" size={20} color={statusText.success} />
            <AppText style={{ fontWeight: "600", fontSize: 15, color: statusText.success }}>{t("mobile.petitions.youSigned", "You signed")}</AppText>
          </View>
          <Button title={t("mobile.petitions.withdrawMine", "Withdraw my signature")} variant="ghost" textColor={colors.textMuted} loading={sign.isPending} onPress={() => void withdraw()} />
        </View>
      ) : p.open ? (
        <Button title={t("mobile.petitions.signTitle", "Sign petition")} icon="favorite-border" onPress={() => setSigning(true)} />
      ) : visible ? (
        <AppText variant="caption" tone="muted">
          {t("mobile.petitions.notTaking", "This petition isn't taking signatures any more.")}
        </AppText>
      ) : null}
      {p.open && p.closesAt ? (
        <AppText variant="caption" tone="muted" align="center" style={{ marginTop: -spacing.sm }}>
          {t("mobile.petitions.closesOn", "{state} · closes {date}", { state: state.label, date: longDate(p.closesAt) })}
        </AppText>
      ) : null}

      <Card padding={spacing.md} style={{ gap: 0 }}>
        <TileRow icon="account-balance" title={p.target} sub={t("mobile.petitions.addressedTo", "Addressed to")} />
      </Card>

      {visible && data.supportedBy?.total ? <SupportedByGroups data={data.supportedBy} /> : null}

      {p.summary ? (
        <AppText variant="lede" tone="muted">
          {tr.pick("summary", p.summary)}
        </AppText>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.petitions.whyItMatters", "Why it matters")} />
        <Markdown text={tr.pick("body", p.body)} color={colors.accentInk} />
      </View>

      {visible ? (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, flexWrap: "wrap" }}>
          <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(type) => void reaction.react(type)} color={colors.accentInk} />
          <Button title={t("mobile.petitions.share", "Share")} icon="ios-share" variant="tonal" size="sm" onPress={() => sharePetition(p)} />
        </View>
      ) : null}
      {p.status === "APPROVED" && p.open ? <AskGroupButton petitionSlug={p.slug} /> : null}

      {p.isMine && p.status === "APPROVED" && p.open ? (
        <Card padding={spacing.lg}>
          <AppText variant="cardTitle">{t("mobile.petitions.ownerTitle", "Your petition")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.petitions.ownerHint", "Closing stops new signatures for good. Everything collected so far stays on the page.")}
          </AppText>
          <Button title={t("mobile.petitions.closePetition", "Close petition")} variant="secondary" loading={close.isPending} onPress={() => void closePetition()} style={{ minHeight: 42, borderRadius: 14 }} />
        </Card>
      ) : null}

      {visible ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={t("mobile.petitions.recentSigners", "Recent signers")} />
          {data.signatures.length === 0 ? (
            <AppText tone="muted">
              {p.signatureCount > 0 ? t("mobile.petitions.allAnonymous", "Everyone so far signed anonymously.") : t("mobile.petitions.noSigners", "No one has signed yet — you could be first.")}
            </AppText>
          ) : (
            <Card padding={spacing.lg} style={{ gap: spacing.md }}>
              {data.signatures.map((s, i) => (
                <View
                  key={`${s.userId}-${s.createdAt}`}
                  style={{ flexDirection: "row", gap: spacing.md, paddingTop: i ? spacing.md : 0, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSoft }}
                >
                  <Avatar uri={s.avatar} name={s.name} size={36} />
                  <View style={{ flex: 1, gap: spacing.xxs }}>
                    <AppText variant="label">
                      {s.name}{" "}
                      <AppText variant="caption" tone="subtle">
                        · {timeAgo(s.createdAt)}
                      </AppText>
                    </AppText>
                    {s.comment ? <AppText tone="muted">{s.comment}</AppText> : null}
                  </View>
                </View>
              ))}
              {p.signatureCount > data.signatures.length ? (
                <AppText variant="caption" tone="subtle" align="center">
                  {t("mobile.petitions.andMore", "…and {count} more (including anonymous signers)", { count: t.number(p.signatureCount - data.signatures.length) })}
                </AppText>
              ) : null}
            </Card>
          )}
        </View>
      ) : null}

      {visible && !p.isMine ? <ReportButton kind="PETITION" id={p.id} /> : null}
    </DetailScroll>
  );
}

/**
 * "Supported by": groups whose members voted (two thirds) to back this
 * petition, biggest first. Tapping one opens the group.
 */
function SupportedByGroups({ data }: { data: NonNullable<C.PetitionDetailResponse["supportedBy"]> }) {
  const { spacing, gold, colors } = useTheme();
  const t = useT();
  const more = data.total - data.groups.length;
  return (
    <View style={{ gap: spacing.md }}>
      <SectionHeader title={data.total === 1 ? t("mobile.petitions.supportedByOne", "Supported by this group") : t("mobile.petitions.supportedByMany", "Supported by these groups")} />
      <Card padding={spacing.md} style={{ gap: 0, paddingVertical: spacing.xs }}>
        {data.groups.map((g, i) => {
          const members = t.plural("mobile.groups.memberCount", g.memberCount, { one: "{count} member", other: "{count} members" });
          return (
            <Pressable
              key={g.slug}
              onPress={() => router.push(`/groups/${g.slug}`)}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.petitions.supportedByA11y", "{name}, {members}, voted to support this petition. Opens the group", { name: g.name, members })}
              style={({ pressed }) => ({
                flexDirection: "row",
                alignItems: "center",
                gap: spacing.md,
                paddingVertical: spacing.sm + 2,
                borderTopWidth: i ? 1 : 0,
                borderTopColor: colors.borderSoft,
                opacity: pressed ? 0.8 : 1,
              })}
            >
              <View style={{ width: 48 }}>
                <PhotoHero uri={g.coverUrl} fallbackId={g.slug} aspectRatio={1} radius={12} alt="" thumb />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>{g.name}</AppText>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 5, flexWrap: "wrap" }}>
                  <Icon name="verified" size={14} color={gold} />
                  <AppText style={{ fontSize: 13, lineHeight: 17, color: gold, fontWeight: "600" }}>{t("mobile.petitions.groupVoted", "Members voted to support it")}</AppText>
                </View>
                <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 16 }}>
                  {[members, g.category?.name].filter(Boolean).join(" · ")}
                </AppText>
              </View>
              <Icon name="chevron-right" size={18} color={colors.textMuted} />
            </Pressable>
          );
        })}
      </Card>
      {more > 0 ? (
        <AppText variant="caption" tone="muted" align="center">
          {t.plural("mobile.petitions.moreGroups", more, { one: "…and {count} more group", other: "…and {count} more groups" })}
        </AppText>
      ) : null}
    </View>
  );
}

/** "Ask one of your groups": pick a group, then the post page opens with this petition chosen. */
function AskGroupButton({ petitionSlug }: { petitionSlug: string }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const groups = usePostableGroups(petitionSlug, open);
  const list = groups.data ?? [];
  const actions: SheetAction[] = groups.isPending
    ? [{ label: t("mobile.petitions.loadingGroups", "Loading your groups…"), icon: "groups", onPress: () => undefined }]
    : groups.isError
      ? [{ label: t("mobile.petitions.groupsError", "Couldn't load your groups. Try again"), icon: "refresh", onPress: () => void groups.refetch() }]
      : list.length === 0
        ? [{ label: t("mobile.petitions.findGroup", "Find a group to join"), hint: t("mobile.petitions.findGroupHint", "You're not in a group yet"), icon: "search", onPress: () => router.push("/groups") }]
        : list.map((g) => ({
            label: g.name,
            hint: g.alreadyPosted
              ? t("mobile.petitions.alreadyInGroup", "Already posted in this group")
              : g.nextPetitionAt
                ? t("mobile.petitions.nextPostOn", "You can post here again on {date}", { date: t.date(g.nextPetitionAt, { day: "numeric", month: "short" }) })
                : t.plural("mobile.groups.memberCount", g.memberCount, { one: "{count} member", other: "{count} members" }),
            icon: g.alreadyPosted || g.nextPetitionAt ? ("hourglass-empty" as const) : ("groups" as const),
            onPress: () => {
              if (g.alreadyPosted) router.push(`/groups/${g.slug}`);
              else router.push({ pathname: "/groups/[slug]/post-petition", params: { slug: g.slug, petition: petitionSlug } });
            },
          }));
  return (
    <>
      <Button
        title={t("mobile.petitions.askGroup", "Ask one of your groups")}
        icon="groups"
        variant="tonal"
        onPress={() => setOpen(true)}
        accessibilityHint={t("mobile.petitions.askGroupHint", "Post it in a group you're in, for its members to vote on")}
      />
      <ActionSheet visible={open} title={t("mobile.petitions.askGroupSheet", "Post it in a group")} actions={actions} onClose={() => setOpen(false)} />
    </>
  );
}

export default function PetitionDetailScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const q = usePetition(slug);

  if (q.isPending) return <PageSkeleton layout="detail" />;
  if (!q.data) {
    return (
      <Page area="petitions" title={t("mobile.petitions.detailTitle", "Petition")} back>
        {isApiError(q.error) && q.error.status === 404 ? (
          <EmptyState
            emoji="📜"
            title={t("mobile.petitions.missingTitle", "This petition isn't here")}
            message={t("mobile.petitions.missingMessage", "It may still be waiting for review, or the link is wrong.")}
            actionLabel={t("mobile.petitions.browse", "Browse petitions")}
            onAction={() => router.replace("/petitions")}
          />
        ) : (
          <>
            <ErrorView error={q.error} onRetry={() => void q.refetch()} />
            <Button title={t("mobile.petitions.browse", "Browse petitions")} variant="secondary" onPress={() => router.replace("/petitions")} />
          </>
        )}
      </Page>
    );
  }
  return <PetitionView data={q.data} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;
}
