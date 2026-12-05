import { useCallback, useState } from "react";
import { Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { env } from "@/config/env";
import { contentKeys, longDate, petitionsApi, ReactionButton, useOptimisticReaction, usePetition, VideoPlayer, Cover } from "@/features/content";
import { PetitionProgress, petitionState } from "@/features/content/components/PetitionCard";
import { PhotoStrip } from "@/features/content/components/PetitionPhotoStrip";
import { ReportButton } from "@/features/feed/components/ReportButton";
import { TranslateToggle, useTranslatedFields } from "@/features/feed";
import { editHref } from "@/features/submissions";
import { errorMessage, isApiError } from "@/lib/api";
import { getT, useT, type TFunction } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, statusTextFor, useArea, useStatusColors, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Button,
  Card,
  Checkbox,
  EmptyState,
  ErrorView,
  GradientButton,
  Icon,
  IconButton,
  LoadingView,
  Markdown,
  Page,
  SectionHeader,
  StatusPill,
  TextField,
  toast,
  usePageGutter,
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

function Banner({ icon, color, title, message }: { icon: "hourglass-top" | "error-outline" | "lock-outline" | "event-busy"; color: string; title: string; message?: string }) {
  const { spacing, scheme } = useTheme();
  return (
    <Card color={color} tinted>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
        <Icon name={icon} size={20} color={statusTextFor(color, scheme)} />
        <AppText variant="cardTitle" style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      {message ? <AppText tone="muted">{message}</AppText> : null}
    </Card>
  );
}

function SignPanel({ petition: p, onSend, busy }: { petition: C.PetitionDetail; onSend: (b: C.SignPetitionRequest) => void; busy: boolean }) {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [anonymous, setAnonymous] = useState(false);

  if (!open) {
    return <GradientButton title={t("mobile.petitions.signThis", "Sign this petition")} icon="draw" gradient={[a.strong, a.deep]} onPress={() => setOpen(true)} />;
  }
  return (
    <Card color={a.color} tinted padding={spacing.lg}>
      <AppText variant="cardTitle">{t("mobile.petitions.addYourName", "Add your name")}</AppText>
      <TextField
        label={t("mobile.petitions.signCommentLabel", "Why are you signing? (optional)")}
        value={comment}
        onChangeText={setComment}
        maxLength={COMMENT_MAX}
        multiline
        placeholder={t("mobile.petitions.signCommentPlaceholder", "A line about why this matters to you")}
        hint={`${t.number(comment.length)}/${t.number(COMMENT_MAX)}`}
        style={{ minHeight: 80, textAlignVertical: "top", paddingVertical: spacing.sm }}
      />
      <Checkbox checked={anonymous} onChange={setAnonymous} label={t("mobile.petitions.signAnonymously", "Sign anonymously — count me, but don't show my name")} />
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button title={t("mobile.common.cancel", "Cancel")} variant="ghost" color={a.text} disabled={busy} onPress={() => setOpen(false)} />
        <View style={{ flex: 1 }}>
          <GradientButton
            title={t("mobile.petitions.sign", "Sign")}
            icon="check"
            loading={busy}
            loadingTitle={t("mobile.petitions.signing", "Signing…")}
            gradient={[a.strong, a.deep]}
            onPress={() => onSend({ comment: comment.trim() || null, anonymous: anonymous || undefined })}
          />
        </View>
      </View>
    </Card>
  );
}

function PetitionView({ data, onRefresh, refreshing }: { data: C.PetitionDetailResponse; onRefresh: () => void; refreshing: boolean }) {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const gutter = usePageGutter();
  const statusText = useStatusColors().text;
  const qc = useQueryClient();
  const p = data.petition;
  const slug = p.slug;
  const state = petitionState(p);
  const tr = useTranslatedFields("petition", p.id, PETITION_FIELDS);
  const visible = p.status === "APPROVED" || p.status === "CLOSED";

  const invalidate = useCallback(() => void qc.invalidateQueries({ queryKey: contentKeys.petitions.all }), [qc]);

  const sign = useMutation({
    mutationFn: (b: C.SignPetitionRequest) => petitionsApi.sign(slug, b),
    onSuccess: (r) => {
      qc.setQueryData<C.PetitionDetailResponse>(contentKeys.petitions.detail(slug), (old) =>
        old ? { ...old, petition: { ...old.petition, hasSigned: r.signed, signatureCount: r.signatureCount } } : old,
      );
      const tt = getT();
      toast(r.signed ? tt("mobile.petitions.signed", "Signed — thank you for adding your voice!") : tt("mobile.petitions.withdrawn", "Your signature was withdrawn."), "success");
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

  const photos = p.photos.filter((x) => x.url !== p.coverUrl);
  const startedBy = t("mobile.petitions.startedBy", "Started by {name} · {time}", { time: timeAgo(p.createdAt) }).split("{name}");

  return (
    <Page
      area="petitions"
      title={t("mobile.petitions.detailTitle", "Petition")}
      subtitle={p.category ? `${p.category.name}` : undefined}
      back
      right={visible ? <IconButton icon="share" label={t("mobile.petitions.shareThis", "Share this petition")} tone="glass" onPress={() => sharePetition(p)} /> : undefined}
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
          <Button title={t("mobile.submissions.edit", "Edit")} icon="edit" variant="tonal" size="sm" color={a.color} textColor={a.text} onPress={() => router.push(editHref("petition", p.id))} />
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
            color={a.color}
          />
        ) : (
          <Cover uri={p.coverUrl} emoji={p.category?.emoji ?? a.emoji} palette={a} alt={p.title} />
        )}
        <PhotoStrip photos={photos} gutter={gutter} />
      </View>

      <View style={{ gap: spacing.sm }}>
        <View style={{ flexDirection: "row", gap: spacing.xs, flexWrap: "wrap" }}>
          <StatusPill label={state.label} color={state.color} />
          {p.isMine ? <StatusPill label={t("mobile.petitions.yours", "Yours")} color={a.color} /> : null}
        </View>
        <AppText variant="title" accessibilityRole="header">
          {tr.pick("title", p.title)}
        </AppText>
        <TranslateToggle tr={tr} color={a.text} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(a.color, "1F") }}>
          <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: alpha(a.color, "33"), alignItems: "center", justifyContent: "center" }}>
            <Icon name="account-balance" size={20} color={a.text} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
              {t("mobile.petitions.addressedTo", "Addressed to")}
            </AppText>
            <AppText style={{ fontWeight: "700" }}>{p.target}</AppText>
          </View>
        </View>
        {p.summary ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
            <AppText variant="lede" tone="muted">
              {tr.pick("summary", p.summary)}
            </AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Avatar uri={p.creatorAvatar} name={p.creatorName} size={28} color={a.color} ringColor={a.color} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {startedBy[0]}
            <AppText variant="caption" style={{ fontWeight: "700" }}>
              {p.creatorName}
            </AppText>
            {startedBy.slice(1).join(p.creatorName)}
          </AppText>
        </View>
      </View>

      {/* Progress + sign */}
      <Card padding={spacing.lg} style={{ gap: spacing.md }}>
        <PetitionProgress count={p.signatureCount} goal={p.goal} large />
        <AppText variant="label" style={{ color: a.text }}>
          {progressCopy(t, p)}
        </AppText>
        {p.open && p.closesAt ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.petitions.closesOn", "{state} · closes {date}", { state: state.label, date: longDate(p.closesAt) })}
          </AppText>
        ) : null}

        {p.hasSigned ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors.success, "1F") }}>
              <Icon name="check-circle" size={22} color={statusText.success} />
              <AppText style={{ flex: 1, fontWeight: "700", color: statusText.success }}>{t("mobile.petitions.youSigned", "You signed")}</AppText>
            </View>
            <Button title={t("mobile.petitions.withdrawMine", "Withdraw my signature")} icon="undo" variant="ghost" color={colors.textMuted} loading={sign.isPending} onPress={() => void withdraw()} />
          </View>
        ) : p.open ? (
          <SignPanel petition={p} busy={sign.isPending} onSend={(b) => sign.mutate({ ...b, signed: true })} />
        ) : visible ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.petitions.notTaking", "This petition isn't taking signatures any more.")}
          </AppText>
        ) : null}

        {visible ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, flexWrap: "wrap" }}>
            <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(type) => void reaction.react(type)} color={a.text} />
            <Button title={t("mobile.petitions.share", "Share")} icon="share" variant="tonal" color={a.color} textColor={a.text} onPress={() => sharePetition(p)} />
          </View>
        ) : null}
      </Card>

      {p.isMine && p.status === "APPROVED" ? (
        <Card color={a.color} tinted padding={spacing.lg}>
          <AppText variant="cardTitle">{t("mobile.petitions.ownerTitle", "Your petition")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.petitions.ownerHint", "Closing stops new signatures for good. Everything collected so far stays on the page.")}
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.petitions.closePetition", "Close petition")} icon="lock-outline" variant="danger" loading={close.isPending} onPress={() => void closePetition()} />
          </View>
        </Card>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader emoji="💬" title={t("mobile.petitions.whyItMatters", "Why it matters")} />
        <Markdown text={tr.pick("body", p.body)} color={a.text} />
      </View>

      {visible ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader emoji="✍️" title={t("mobile.petitions.recentSigners", "Recent signers")} />
          {data.signatures.length === 0 ? (
            <AppText tone="muted">
              {p.signatureCount > 0 ? t("mobile.petitions.allAnonymous", "Everyone so far signed anonymously.") : t("mobile.petitions.noSigners", "No one has signed yet — you could be first.")}
            </AppText>
          ) : (
            <Card padding={spacing.md} style={{ gap: spacing.md }}>
              {data.signatures.map((s, i) => (
                <View
                  key={`${s.userId}-${s.createdAt}`}
                  style={{ flexDirection: "row", gap: spacing.md, paddingTop: i ? spacing.md : 0, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSoft }}
                >
                  <Avatar uri={s.avatar} name={s.name} size={36} color={a.color} />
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
    </Page>
  );
}

export default function PetitionDetailScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const a = useArea("petitions");
  const q = usePetition(slug);

  if (q.isPending) return <LoadingView />;
  if (!q.data) {
    return (
      <Page area="petitions" title={t("mobile.petitions.detailTitle", "Petition")} back>
        {isApiError(q.error) && q.error.status === 404 ? (
          <EmptyState
            emoji="📜"
            title={t("mobile.petitions.missingTitle", "This petition isn't here")}
            message={t("mobile.petitions.missingMessage", "It may still be waiting for review, or the link is wrong.")}
            color={a.color}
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
