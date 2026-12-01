import { useMemo } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMyPetitions } from "@/features/content";
import { PetitionCard } from "@/features/content/components/PetitionCard";
import { useArea, useTheme } from "@/theme";
import { EmptyState, ErrorView, LoadingView, PageList, StatTile } from "@/ui";

export default function MyPetitionsScreen() {
  const { spacing } = useTheme();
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
      title="My petitions 🗂️"
      subtitle="Everything you've started, in every status."
      back
      action={{ label: "Start", icon: "add", onPress: () => router.push("/petitions/new") }}
      intro={
        list.length ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <StatTile emoji="✊" value={stats.live} label="Open" color={a.color} />
            <StatTile emoji="⏳" value={stats.review} label="In review" color={a.color} />
            <StatTile emoji="✍️" value={stats.signatures.toLocaleString()} label="Signatures" color={a.color} />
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
            title="You haven't started a petition yet"
            message="Got something that needs changing? Write it up and the community can sign."
            color={a.color}
            actionLabel="Start a petition"
            onAction={() => router.push("/petitions/new")}
          />
        )
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    />
  );
}
