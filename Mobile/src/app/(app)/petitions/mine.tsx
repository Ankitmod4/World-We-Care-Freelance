import { useMemo, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { contentKeys, petitionsApi, useMyPetitions } from "@/features/content";
import { PetitionCard } from "@/features/content/components/PetitionCard";
import { ChipRow } from "@/features/money/components/CauseKit";
import { editHref } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { Button, Chip, EmptyState, ErrorView, PageList, SkeletonCard, toast } from "@/ui";
import type { Content as C } from "@/types/api-types";

type Filter = "all" | "waiting" | "live" | "rejected";

const matches: Record<Filter, (p: C.PetitionCard) => boolean> = {
  all: () => true,
  waiting: (p) => p.status === "PENDING",
  live: (p) => p.status === "APPROVED" && p.open,
  rejected: (p) => p.status === "REJECTED",
};

export default function MyPetitionsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const q = useMyPetitions();
  const [filter, setFilter] = useState<Filter>("all");
  const all = q.data ?? [];
  const list = useMemo(() => all.filter(matches[filter]), [all, filter]);

  const close = useMutation({
    mutationFn: (slug: string) => petitionsApi.close(slug),
    onSuccess: () => {
      toast(getT()("mobile.petitions.closed", "Petition closed. Its signatures are kept."), "success");
      void qc.invalidateQueries({ queryKey: contentKeys.petitions.all });
    },
    onError: (err) => toast(errorMessage(err), "error"),
  });

  const askClose = async (p: C.PetitionCard) => {
    if (
      await confirmAction({
        title: t("mobile.petitions.closeTitle", "Close this petition?"),
        message: t("mobile.petitions.closeMessage", "It stops taking new signatures for good. The page, signatures and count are kept."),
        confirmText: t("mobile.petitions.closePetition", "Close petition"),
        destructive: true,
      })
    )
      close.mutate(p.slug);
  };

  const footerFor = (p: C.PetitionCard) => {
    if (p.status === "APPROVED" && p.open)
      return (
        <Button
          title={t("mobile.petitions.closePetition", "Close petition")}
          variant="secondary"
          style={{ minHeight: 42, borderRadius: 14 }}
          loading={close.isPending && close.variables === p.slug}
          onPress={() => void askClose(p)}
         
        />
      );
    if (p.status === "PENDING" || p.status === "REJECTED")
      return <Button title={t("mobile.submissions.edit", "Edit")} icon="edit" variant="secondary" style={{ minHeight: 42, borderRadius: 14 }} onPress={() => router.push(editHref("petition", p.id))} />;
    return undefined;
  };

  const chips: { value: Filter; label: string }[] = [
    { value: "all", label: t("mobile.petitions.scopeAll", "All") },
    { value: "waiting", label: t("mobile.petitions.filterWaiting", "Waiting") },
    { value: "live", label: t("mobile.petitions.filterLive", "Live") },
    { value: "rejected", label: t("mobile.petitions.statusRejected", "Not approved") },
  ];

  return (
    <PageList
      area="petitions"
      title={t("mobile.petitions.mineTitle", "My petitions")}
      back
      action={{ label: t("mobile.petitions.startPetition", "Start a petition"), icon: "add", onPress: () => router.push("/petitions/new") }}
      controls={
        all.length ? (
          <ChipRow accessibilityLabel={t("mobile.petitions.filtersA11y", "Filter petitions")}>
            {chips.map((c) => (
              <Chip key={c.value} label={c.label} active={filter === c.value} onPress={() => setFilter(c.value)} />
            ))}
          </ChipRow>
        ) : undefined
      }
      data={list}
      keyExtractor={(p) => p.id}
      renderItem={({ item }) => <PetitionCard petition={item} mine onPress={() => router.push(`/petitions/${item.slug}`)} footer={footerFor(item)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        q.isPending ? (
          <SkeletonCard artHeight={0} />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : all.length ? (
          <EmptyState
            emoji="🔍"
            title={t("mobile.petitions.mineFilterEmpty", "Nothing here")}
            message={t("mobile.petitions.mineFilterEmptyMessage", "None of your petitions are in this state right now.")}
            actionLabel={t("mobile.petitions.showAll", "Show all")}
            onAction={() => setFilter("all")}
          />
        ) : (
          <EmptyState
            emoji="✊"
            title={t("mobile.petitions.mineEmptyTitle", "You haven't started a petition yet")}
            message={t("mobile.petitions.mineEmptyMessage", "Got something that needs changing? Write it up and the community can sign.")}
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
