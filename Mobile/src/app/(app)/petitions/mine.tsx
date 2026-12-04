import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMyPetitions } from "@/features/content";
import { PetitionCard } from "@/features/content/components/PetitionCard";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, StatTile } from "@/ui";

export default function MyPetitionsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("petitions");
  const q = useMyPetitions();
  const list = q.data ?? [];

  const stats = useMemo(
    () => ({
      live: list.filter((p) => p.status === "APPROVED" && p.open).length,
      review: list.filter((p) => p.status === "PENDING").length,
      signatures: list.reduce((n, p) => n + p.signatureCount, 0),
    }),
    [list],
  );

  return (
    <PageList
      area="petitions"
      title={t("mobile.petitions.mineTitle", "My petitions 🗂️")}
      subtitle={t("mobile.petitions.mineSubtitle", "Everything you've started, in every status.")}
      back
      action={{ label: t("mobile.petitions.start", "Start"), icon: "add", onPress: () => router.push("/petitions/new") }}
      intro={
        list.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="✊" value={stats.live} label={t("mobile.petitions.statusOpen", "Open")} color={a.color} />
            <StatTile emoji="⏳" value={stats.review} label={t("mobile.petitions.statusPending", "In review")} color={a.color} />
            <StatTile emoji="✍️" value={t.number(stats.signatures)} label={t.plural("mobile.petitions.signatureStatLabel", stats.signatures, { one: "Signature", other: "Signatures" })} color={a.color} />
          </View>
        ) : null
      }
      data={list}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PetitionCard petition={item} onPress={() => router.push(`/petitions/${item.slug}`)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        q.isPending ? (
          <LoadingView />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <EmptyState
            emoji="✊"
            title={t("mobile.petitions.mineEmptyTitle", "You haven't started a petition yet")}
            message={t("mobile.petitions.mineEmptyMessage", "Got something that needs changing? Write it up and the community can sign.")}
            color={a.color}
            actionLabel={t("mobile.petitions.startPetition", "Start a petition")}
            onAction={() => router.push("/petitions/new")}
          />
        )
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    />
  );
}
