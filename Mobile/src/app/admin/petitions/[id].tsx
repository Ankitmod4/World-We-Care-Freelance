import { ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, humanize, petitionsAdmin, readableDateTime, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { VideoPlayer } from "@/features/content";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, LoadingView, Markdown, Page, promptText, StatTile, StatusPill } from "@/ui";

export default function PetitionDetail() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const detail = useAdminQuery(adminKey("petition", id), () => petitionsAdmin.get(id));
  const p = detail.data?.petition;
  const invalidate = [["admin", "petitions"], ["admin", "petition", id]];

  const review = useAdminMutation((b: { action: "approve" | "reject" | "close"; reason?: string }) => petitionsAdmin.review(id, b), {
    success: (r) =>
      r.status === "APPROVED"
        ? t("mobile.admin.petitionsApprovedToast", "Approved — it's live 🎉")
        : r.status === "REJECTED"
          ? t("mobile.admin.petitionsRejectedToast", "Rejected. The creator was told why.")
          : t("mobile.admin.petitionsClosedToast", "Petition closed."),
    invalidate,
  });
  const remove = useAdminMutation(() => petitionsAdmin.remove(id), {
    success: t("mobile.admin.petitionsDeleted", "Petition deleted."),
    invalidate,
    onSuccess: () => router.replace("/admin/petitions"),
  });

  if (detail.isPending) return <LoadingView />;
  if (!p) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  const reject = async () => {
    const reason = await promptText({
      maxLength: 2000,
      title: t("mobile.admin.petitionsRejectTitle", "Why isn't it approved?"),
      message: t("mobile.admin.petitionsRejectMessage", "The creator sees this reason."),
      confirmText: t("mobile.admin.petitionsReject", "Reject"),
      destructive: true,
    });
    if (reason !== null) review.mutate({ action: "reject", reason: reason ? reason.slice(0, 2000) : undefined });
  };
  const close = async () => {
    if (await confirmAction({
        title: t("mobile.admin.petitionsCloseConfirmTitle", "Close this petition?"),
        message: t("mobile.admin.petitionsCloseConfirmMessage", "It stops taking signatures. Existing signatures are kept."),
        confirmText: t("mobile.admin.petitionsClose", "Close"),
      })) review.mutate({ action: "close" });
  };
  const del = async () => {
    if (await confirmAction({
        title: t("mobile.admin.petitionsDeleteConfirmTitle", "Delete this petition?"),
        message: t("mobile.admin.petitionsDeleteConfirmMessage", "This permanently deletes it with every signature and its media."),
        confirmText: t("mobile.admin.petitionsDelete", "Delete"),
        destructive: true,
      })) remove.mutate(undefined);
  };

  const photos = [p.coverUrl, ...(p.photos ?? []).map((x) => x.url)].filter((u): u is string => !!u);

  return (
    <Page
      area="petitions"
      title={p.title}
      subtitle={t("mobile.admin.petitionsTo", "To: {target}", { target: p.target })}
      back
      action={p.status === "APPROVED" || p.status === "CLOSED" ? { label: t("mobile.admin.petitionsView", "View"), icon: "open-in-new", onPress: () => openOnWeb(`/petitions/${p.slug}`) } : undefined}
    >
      <Card color={statusColor(p.status)} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={humanize(p.status)} color={statusColor(p.status)} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {t("mobile.admin.petitionsByAgo", "By {name} · {when}", { name: p.creatorNameSnapshot, when: readableDateTime(p.createdAt) })}
          </AppText>
        </View>
        {p.rejectionReason ? <AppText tone="muted">{t("mobile.admin.petitionsReason", "Reason: {reason}", { reason: p.rejectionReason })}</AppText> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {p.status === "PENDING" || p.status === "REJECTED" ? (
            <Button title={t("mobile.admin.petitionsApprove", "Approve")} icon="check" color={statusColors.success} loading={review.isPending} onPress={() => review.mutate({ action: "approve" })} />
          ) : null}
          {p.status === "PENDING" ? <Button title={t("mobile.admin.petitionsReject", "Reject")} icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} /> : null}
          {p.status === "APPROVED" ? <Button title={t("mobile.admin.petitionsClosePetition", "Close petition")} icon="lock" variant="secondary" color={a.color} disabled={review.isPending} onPress={() => void close()} /> : null}
        </View>
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="✍️" value={p.signatureCount} label={p.goal ? t("mobile.admin.petitionsOfGoal", "of {goal} signatures", { goal: t.number(p.goal) }) : t("mobile.admin.petitionsSignatures", "Signatures")} color={a.color} />
        <StatTile emoji="💛" value={p.reactionCount} label={t("mobile.admin.petitionsReactions", "Reactions")} color={a.color} />
        {p.closesAt ? <StatTile emoji="⏳" value={t.date(p.closesAt)} label={t("mobile.admin.petitionsCloses", "Closes")} color={a.color} /> : null}
      </View>

      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {photos.map((u) => (
            <Image key={u} source={mediaUrl(u)} style={{ width: 220, aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }} contentFit="cover" />
          ))}
        </ScrollView>
      ) : null}

      {p.video ? (
        <View style={{ gap: spacing.xs }}>
          <VideoPlayer
            videoUrl={p.video.url}
            posterUrl={p.video.posterUrl ?? p.coverUrl}
            aspectRatio={p.video.width && p.video.height ? p.video.width / p.video.height : undefined}
            title={p.title}
            color={a.color}
          />
          {p.video.durationSec ? (
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.petitionsVideoDuration", "Video · {seconds}s", { seconds: Math.round(p.video.durationSec) })}
            </AppText>
          ) : null}
        </View>
      ) : null}

      <Card padding={spacing.lg}>
        {p.summary ? <AppText style={{ fontStyle: "italic" }} tone="muted">{p.summary}</AppText> : null}
        <Markdown text={p.body} color={a.text} />
      </Card>

      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">{t("mobile.admin.petitionsDangerZone", "Danger zone ⚠️")}</AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title={t("mobile.admin.petitionsDeletePetition", "Delete petition")} icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
        </View>
      </Card>
    </Page>
  );
}
