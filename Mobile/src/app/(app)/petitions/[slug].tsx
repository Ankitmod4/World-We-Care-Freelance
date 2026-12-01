import { useCallback, useState } from "react";
import { Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { env } from "@/config/env";
import { contentKeys, longDate, petitionsApi, ReactionButton, useOptimisticReaction, usePetition, VideoPlayer, Cover } from "@/features/content";
import { PetitionProgress, petitionState } from "@/features/content/components/PetitionCard";
import { PhotoStrip } from "@/features/content/components/PetitionPhotoStrip";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import {
  AppText,
  Avatar,
  Button,
  Card,
  Checkbox,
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

const COMMENT_MAX = 400;

function sharePetition(p: C.PetitionDetail) {
  const url = `${env.apiUrl}/petitions/${p.slug}`;
  void Share.share({ title: p.title, message: `Sign "${p.title}" — ${url}`, url }).catch(() => undefined);
}

/** Celebratory line under the progress bar. */
function progressCopy(p: C.PetitionDetail): string {
  const n = p.signatureCount;
  if (p.goal && n >= p.goal) return "Goal reached! Every extra voice still helps 🎉";
  if (p.hasSigned) return n > 1 ? `You and ${(n - 1).toLocaleString()} others have signed 💛` : "You were the first to sign 💛";
  if (n === 0) return "Be the first to sign ✍️";
  if (p.goal) {
    const left = p.goal - n;
    return n / p.goal >= 0.75 ? `Almost there — just ${left.toLocaleString()} more to go! 🔥` : `${left.toLocaleString()} more signatures to reach the goal 🌱`;
  }
  return `${n.toLocaleString()} ${n === 1 ? "person has" : "people have"} signed so far 🙌`;
}

function Banner({ icon, color, title, message }: { icon: "hourglass-top" | "error-outline" | "lock-outline" | "event-busy"; color: string; title: string; message?: string }) {
  const { spacing } = useTheme();
  return (
    <Card color={color} tinted>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
        <Icon name={icon} size={20} color={color} />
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
  const a = useArea("petitions");
  const [open, setOpen] = useState(false);
  const [comment, setComment] = useState("");
  const [anonymous, setAnonymous] = useState(false);

  if (!open) {
    return <GradientButton title="Sign this petition" icon="draw" gradient={[a.strong, a.deep]} onPress={() => setOpen(true)} />;
  }
  return (
    <Card color={a.color} tinted padding={spacing.lg}>
      <AppText variant="cardTitle">Add your name ✍️</AppText>
      <TextField
        label="Why are you signing? (optional)"
        value={comment}
        onChangeText={setComment}
        maxLength={COMMENT_MAX}
        multiline
        placeholder="A line about why this matters to you"
        hint={`${comment.length}/${COMMENT_MAX}`}
        style={{ minHeight: 80, textAlignVertical: "top", paddingVertical: spacing.sm }}
      />
      <Checkbox checked={anonymous} onChange={setAnonymous} label="Sign anonymously — count me, but don't show my name" />
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button title="Cancel" variant="ghost" color={a.text} disabled={busy} onPress={() => setOpen(false)} />
        <View style={{ flex: 1 }}>
          <GradientButton
            title="Sign"
            icon="check"
            loading={busy}
            loadingTitle="Signing…"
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
  const a = useArea("petitions");
  const gutter = usePageGutter();
  const qc = useQueryClient();
  const p = data.petition;
  const slug = p.slug;
  const state = petitionState(p);
  const visible = p.status === "APPROVED" || p.status === "CLOSED";

  const invalidate = useCallback(() => void qc.invalidateQueries({ queryKey: contentKeys.petitions.all }), [qc]);

  const sign = useMutation({
    mutationFn: (b: C.SignPetitionRequest) => petitionsApi.sign(slug, b),
    onSuccess: (r) => {
      qc.setQueryData<C.PetitionDetailResponse>(contentKeys.petitions.detail(slug), (old) =>
        old ? { ...old, petition: { ...old.petition, hasSigned: r.signed, signatureCount: r.signatureCount } } : old,
      );
      toast(r.signed ? "Signed — thank you for adding your voice! ✍️" : "Your signature was withdrawn.", "success");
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
      toast("Petition closed. Its signatures are kept.", "success");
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
    if (await confirmAction({ title: "Withdraw your signature?", message: p.open ? "You can sign again later." : "This petition has closed, so you won't be able to sign it again.", confirmText: "Withdraw", destructive: true })) {
      sign.mutate({});
    }
  };
  const closePetition = async () => {
    if (await confirmAction({ title: "Close this petition?", message: "It stops taking new signatures for good. The page, signatures and count are kept.", confirmText: "Close petition", destructive: true })) {
      close.mutate();
    }
  };

  const photos = p.photos.filter((x) => x.url !== p.coverUrl);

  return (
    <Page
      area="petitions"
      title="Petition 📜"
      subtitle={p.category ? `${p.category.emoji ? `${p.category.emoji} ` : ""}${p.category.name}` : undefined}
      back
      right={visible ? <IconButton icon="share" label="Share this petition" tone="glass" onPress={() => sharePetition(p)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {p.status === "PENDING" ? (
        <Banner icon="hourglass-top" color={statusColors.warning} title="In review ⏳" message="A moderator will look at it soon. Only you can see it until it's approved — we'll send you a notification." />
      ) : null}
      {p.status === "REJECTED" ? (
        <Banner icon="error-outline" color={statusColors.danger} title="Not approved" message={p.rejectionReason ? `Reason: ${p.rejectionReason}` : "A moderator didn't approve this petition."} />
      ) : null}
      {p.status === "CLOSED" ? <Banner icon="lock-outline" color={statusColors.neutral} title="This petition is closed" message="It no longer takes signatures. Thank you to everyone who signed." /> : null}
      {p.status === "APPROVED" && !p.open ? <Banner icon="event-busy" color={statusColors.neutral} title="Signing has ended" message={p.closesAt ? `It closed on ${longDate(p.closesAt)}.` : undefined} /> : null}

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
          {p.isMine ? <StatusPill label="Yours" color={a.strong} /> : null}
        </View>
        <AppText variant="title" accessibilityRole="header">
          {p.title}
        </AppText>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(a.color, "1F") }}>
          <View style={{ width: 36, height: 36, borderRadius: radius.md, backgroundColor: alpha(a.color, "33"), alignItems: "center", justifyContent: "center" }}>
            <Icon name="account-balance" size={20} color={a.text} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
              Addressed to
            </AppText>
            <AppText style={{ fontWeight: "700" }}>{p.target}</AppText>
          </View>
        </View>
        {p.summary ? (
          <View style={{ borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.md }}>
            <AppText style={{ fontStyle: "italic" }} tone="muted">
              {p.summary}
            </AppText>
          </View>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Avatar uri={p.creatorAvatar} name={p.creatorName} size={28} color={a.color} ringColor={a.color} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            Started by <AppText variant="caption" style={{ fontWeight: "700" }}>{p.creatorName}</AppText> · {timeAgo(p.createdAt)}
          </AppText>
        </View>
      </View>

      {/* Progress + sign */}
      <Card padding={spacing.lg} style={{ gap: spacing.md }}>
        <PetitionProgress count={p.signatureCount} goal={p.goal} large />
        <AppText variant="label" style={{ color: a.text }}>
          {progressCopy(p)}
        </AppText>
        {p.open && p.closesAt ? (
          <AppText variant="caption" tone="muted">
            ⏳ {state.label} · closes {longDate(p.closesAt)}
          </AppText>
        ) : null}

        {p.hasSigned ? (
          <View style={{ gap: spacing.sm }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(statusColors.success, "1F") }}>
              <Icon name="check-circle" size={22} color={statusColors.success} />
              <AppText style={{ flex: 1, fontWeight: "700", color: statusColors.success }}>You signed ✓</AppText>
            </View>
            <Button title="Withdraw my signature" icon="undo" variant="ghost" color={colors.textMuted} loading={sign.isPending} onPress={() => void withdraw()} />
          </View>
        ) : p.open ? (
          <SignPanel petition={p} busy={sign.isPending} onSend={(b) => sign.mutate(b)} />
        ) : visible ? (
          <AppText variant="caption" tone="muted">
            This petition isn't taking signatures any more.
          </AppText>
        ) : null}

        {visible ? (
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, flexWrap: "wrap" }}>
            <ReactionButton reaction={reaction.reaction} count={reaction.count} onReact={(t) => void reaction.react(t)} color={a.text} />
            <Button title="Share" icon="share" variant="tonal" color={a.color} textColor={a.text} onPress={() => sharePetition(p)} />
          </View>
        ) : null}
      </Card>

      {p.isMine && p.status === "APPROVED" ? (
        <Card color={a.color} tinted padding={spacing.lg}>
          <AppText variant="cardTitle">Your petition 🛠️</AppText>
          <AppText variant="caption" tone="muted">
            Closing stops new signatures for good. Everything collected so far stays on the page.
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title="Close petition" icon="lock-outline" variant="danger" loading={close.isPending} onPress={() => void closePetition()} />
          </View>
        </Card>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Why it matters 💬" />
        <Markdown text={p.body} color={a.text} />
      </View>

      {visible ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={`Recent signers ✍️`} />
          {data.signatures.length === 0 ? (
            <AppText tone="muted">{p.signatureCount > 0 ? "Everyone so far signed anonymously." : "No one has signed yet — you could be first."}</AppText>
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
                  …and {(p.signatureCount - data.signatures.length).toLocaleString()} more (including anonymous signers)
                </AppText>
              ) : null}
            </Card>
          )}
        </View>
      ) : null}
    </Page>
  );
}

export default function PetitionDetailScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const q = usePetition(slug);

  if (q.isPending) return <LoadingView />;
  if (!q.data) {
    return (
      <Page area="petitions" title="Petition 📜" back>
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        <Button title="Browse petitions" variant="secondary" onPress={() => router.replace("/petitions")} />
      </Page>
    );
  }
  return <PetitionView data={q.data} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;
}
