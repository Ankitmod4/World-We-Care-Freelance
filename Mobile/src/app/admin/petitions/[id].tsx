import { ScrollView, View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { adminKey, humanize, petitionsAdmin, readableDateTime, statusColor, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, Icon, LoadingView, Page, promptText, StatTile, StatusPill } from "@/ui";

export default function PetitionDetail() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("petitions");
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const detail = useAdminQuery(adminKey("petition", id), () => petitionsAdmin.get(id));
  const p = detail.data?.petition;
  const invalidate = [["admin", "petitions"], ["admin", "petition", id]];

  const review = useAdminMutation((b: { action: "approve" | "reject" | "close"; reason?: string }) => petitionsAdmin.review(id, b), {
    success: (r) => (r.status === "APPROVED" ? "Approved — it's live 🎉" : r.status === "REJECTED" ? "Rejected. The creator was told why." : "Petition closed."),
    invalidate,
  });
  const remove = useAdminMutation(() => petitionsAdmin.remove(id), { success: "Petition deleted.", invalidate, onSuccess: () => router.replace("/admin/petitions") });

  if (detail.isPending) return <LoadingView />;
  if (!p) return <ErrorView error={detail.error} onRetry={() => detail.refetch()} />;

  const reject = async () => {
    const reason = await promptText({ title: "Why isn't it approved?", message: "The creator sees this reason.", confirmText: "Reject", destructive: true });
    if (reason !== null) review.mutate({ action: "reject", reason: reason || undefined });
  };
  const close = async () => {
    if (await confirmAction({ title: "Close this petition?", message: "It stops taking signatures. Existing signatures are kept.", confirmText: "Close" })) review.mutate({ action: "close" });
  };
  const del = async () => {
    if (await confirmAction({ title: "Delete this petition?", message: "This permanently deletes it with every signature and its media.", confirmText: "Delete", destructive: true })) remove.mutate(undefined);
  };

  const photos = [p.coverUrl, ...(p.photos ?? []).map((x) => x.url)].filter((u): u is string => !!u);

  return (
    <Page
      area="petitions"
      title={p.title}
      subtitle={`To: ${p.target}`}
      back
      action={p.status === "APPROVED" || p.status === "CLOSED" ? { label: "View", icon: "open-in-new", onPress: () => openOnWeb(`/petitions/${p.slug}`) } : undefined}
    >
      <Card color={statusColor(p.status)} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={humanize(p.status)} color={statusColor(p.status)} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            By {p.creatorNameSnapshot} · {readableDateTime(p.createdAt)}
          </AppText>
        </View>
        {p.rejectionReason ? <AppText tone="muted">Reason: {p.rejectionReason}</AppText> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {p.status === "PENDING" || p.status === "REJECTED" ? (
            <Button title="Approve" icon="check" color={statusColors.success} loading={review.isPending} onPress={() => review.mutate({ action: "approve" })} />
          ) : null}
          {p.status === "PENDING" ? <Button title="Reject" icon="close" variant="danger" disabled={review.isPending} onPress={() => void reject()} /> : null}
          {p.status === "APPROVED" ? <Button title="Close petition" icon="lock" variant="secondary" color={a.color} disabled={review.isPending} onPress={() => void close()} /> : null}
        </View>
      </Card>

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <StatTile emoji="✍️" value={p.signatureCount} label={p.goal ? `of ${p.goal} signatures` : "Signatures"} color={a.color} />
        <StatTile emoji="💛" value={p.reactionCount} label="Reactions" color={a.color} />
        {p.closesAt ? <StatTile emoji="⏳" value={new Date(p.closesAt).toLocaleDateString()} label="Closes" color={a.color} /> : null}
      </View>

      {photos.length ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.sm }}>
          {photos.map((u) => (
            <Image key={u} source={mediaUrl(u)} style={{ width: 220, aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.surfaceMuted }} contentFit="cover" />
          ))}
        </ScrollView>
      ) : null}

      {p.video ? (
        <Card onPress={() => openOnWeb(p.video?.url ?? "")} accessibilityLabel="Play the petition video" color={a.color}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
            <Icon name="play-circle-outline" size={28} color={a.text} />
            <AppText style={{ flex: 1 }}>Video{p.video.durationSec ? ` · ${Math.round(p.video.durationSec)}s` : ""}</AppText>
            <Icon name="open-in-new" size={18} />
          </View>
        </Card>
      ) : null}

      <Card padding={spacing.lg}>
        {p.summary ? <AppText style={{ fontStyle: "italic" }} tone="muted">{p.summary}</AppText> : null}
        <AppText>{p.body}</AppText>
      </Card>

      <Card color={statusColors.danger} tinted>
        <AppText variant="cardTitle">Danger zone ⚠️</AppText>
        <View style={{ flexDirection: "row" }}>
          <Button title="Delete petition" icon="delete-outline" variant="danger" loading={remove.isPending} onPress={() => void del()} />
        </View>
      </Card>
    </Page>
  );
}
