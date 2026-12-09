import { useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { editHref, submissionKeys, submissionsApi } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openWebPath } from "@/lib/utils/web-path";
import { useStatusColors, useTheme, type statusColors } from "@/theme";
import { AppText, Button, Chip, EmptyState, ErrorView, LoadingView, PageList, StatusPill, toast, useCardLook, usePageGutter } from "@/ui";
import type { Account as A } from "@/types/api-types";

const KIND: Record<A.SubmissionKind, { label: Msg }> = {
  event: { label: msg("mobile.submissions.kindEvent", "Event") },
  petition: { label: msg("mobile.submissions.kindPetition", "Petition") },
  campaign: { label: msg("mobile.submissions.kindCampaign", "Campaign") },
  place: { label: msg("mobile.submissions.kindPlace", "Place") },
  hero: { label: msg("mobile.submissions.kindHero", "Town hero") },
};

const STATE: Record<A.Submission["state"], { label: Msg; tone: keyof typeof statusColors }> = {
  review: { label: msg("mobile.submissions.stateWaiting", "Waiting for review"), tone: "warning" },
  rejected: { label: msg("mobile.submissions.stateRejected", "Not approved"), tone: "danger" },
  live: { label: msg("mobile.submissions.stateApprovedLive", "Approved · live"), tone: "success" },
  ended: { label: msg("mobile.submissions.stateEnded", "Ended"), tone: "neutral" },
};

type Filter = "all" | A.Submission["state"];

const END: Record<A.SubmissionEndAction, { button: Msg; title: Msg; message: Msg; done: Msg }> = {
  delete: {
    button: msg("mobile.submissions.delete", "Delete"),
    title: msg("mobile.submissions.deleteTitle", "Delete this?"),
    message: msg("mobile.submissions.deleteMessage", "It's deleted for good, with its photos."),
    done: msg("mobile.submissions.deleted", "Deleted."),
  },
  cancel: {
    button: msg("mobile.submissions.cancelEvent", "Cancel event"),
    title: msg("mobile.submissions.cancelEventTitle", "Cancel this event?"),
    message: msg("mobile.submissions.cancelEventMessage", "Everyone going will be told. This can't be undone."),
    done: msg("mobile.submissions.cancelled", "Event cancelled. Everyone going has been told."),
  },
  close: {
    button: msg("mobile.submissions.close", "Close petition"),
    title: msg("mobile.submissions.closeTitle", "Close this petition?"),
    message: msg("mobile.submissions.closeMessage", "It stops taking signatures for good. The ones it has are kept."),
    done: msg("mobile.submissions.closed", "Petition closed."),
  },
  withdraw: {
    button: msg("mobile.submissions.withdraw", "Withdraw"),
    title: msg("mobile.submissions.withdrawTitle", "Withdraw this?"),
    message: msg("mobile.submissions.withdrawMessage", "It's taken off the site for good."),
    done: msg("mobile.submissions.withdrawn", "Withdrawn."),
  },
};

function Row({ item: s }: { item: A.Submission }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const qc = useQueryClient();
  const status = useStatusColors();
  const kind = KIND[s.kind];
  const state = STATE[s.state];
  const end = s.endAction ? END[s.endAction] : null;

  const remove = useMutation({
    mutationFn: () => submissionsApi.end(s.kind, s.id),
    onSuccess: (r) => {
      toast(t.msg(END[r.action].done), "success");
      void qc.invalidateQueries();
    },
    onError: (err) => {
      toast(errorMessage(err), "error");
      void qc.invalidateQueries({ queryKey: submissionKeys.all });
    },
  });

  const sent = t("mobile.submissions.sentOn", "Sent {date}", { date: t.date(s.createdAt, { day: "numeric", month: "short" }) });
  const meta = s.state === "review" ? `${sent} · ${t("mobile.submissions.reviewedWithinDay", "usually reviewed within a day")}` : sent;
  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md - 2 }]}>
      <Pressable
        disabled={!s.url}
        onPress={() => openWebPath(s.url)}
        accessible
        accessibilityRole={s.url ? "button" : undefined}
        accessibilityLabel={[t.msg(kind.label), s.title, meta, t.msg(state.label), s.note].filter(Boolean).join(". ")}
        style={({ pressed }) => ({ gap: spacing.xs, opacity: pressed ? 0.7 : 1 })}
      >
        <AppText style={{ color: gold, fontSize: 11, lineHeight: 14, fontWeight: "700", letterSpacing: 1.8, textTransform: "uppercase" }}>{t.msg(kind.label)}</AppText>
        <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{s.title}</AppText>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {meta}
        </AppText>
        {s.note ? (
          <AppText style={{ fontSize: 13.5, lineHeight: 19, color: status.text.danger }}>{t("mobile.submissions.reason", "Reason: {reason}", { reason: s.note })}</AppText>
        ) : null}
      </Pressable>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <StatusPill label={t.msg(state.label)} color={status.fill[state.tone]} />
        <View style={{ flex: 1 }} />
        {s.canEdit ? (
          <Button
            title={s.state === "live" ? t("mobile.submissions.changeTimePlace", "Change time or place") : t("mobile.submissions.edit", "Edit")}
            icon="edit"
            variant="secondary"
            size="sm"
            onPress={() => router.push(editHref(s.kind, s.id))}
          />
        ) : null}
        {end ? (
          <Button
            title={t.msg(end.button)}
            variant="danger"
            size="sm"
            loading={remove.isPending}
            onPress={async () => {
              if (await confirmAction({ title: t.msg(end.title), message: t.msg(end.message), confirmText: t.msg(end.button), destructive: true })) remove.mutate();
            }}
          />
        ) : null}
      </View>
    </View>
  );
}

export default function MySubmissionsScreen() {
  const { spacing } = useTheme();
  const gutter = usePageGutter();
  const t = useT();
  const q = useQuery({ queryKey: submissionKeys.list, queryFn: submissionsApi.list });
  const [filter, setFilter] = useState<Filter>("all");
  const all = q.data?.submissions ?? [];
  const data = filter === "all" ? all : all.filter((s) => s.state === filter);
  const filters: { value: Filter; label: string }[] = [
    { value: "all", label: t("mobile.submissions.filterAll", "All") },
    { value: "review", label: t("mobile.submissions.filterWaiting", "Waiting") },
    { value: "live", label: t("mobile.submissions.filterLive", "Live") },
    { value: "rejected", label: t("mobile.submissions.filterRejected", "Not approved") },
    ...(all.some((s) => s.state === "ended") ? [{ value: "ended" as const, label: t("mobile.submissions.filterEnded", "Ended") }] : []),
  ];

  return (
    <PageList
      area="profile"
      title={t("mobile.submissions.title", "My submissions")}
      back
      controls={
        all.length ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={{ marginHorizontal: -gutter }}
            contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.sm + 2 }}
            accessibilityRole="tablist"
          >
            {filters.map((f) => (
              <Chip key={f.value} label={f.label} active={filter === f.value} onPress={() => setFilter(f.value)} />
            ))}
          </ScrollView>
        ) : undefined
      }
      data={data}
      keyExtractor={(s) => `${s.kind}-${s.id}`}
      renderItem={({ item }) => <Row item={item} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md - 1 }} />}
      ListEmptyComponent={
        q.isPending ? (
          <LoadingView />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : all.length ? (
          <AppText tone="muted" align="center" style={{ paddingVertical: spacing.xl }}>
            {t("mobile.submissions.noneHere", "Nothing here right now.")}
          </AppText>
        ) : (
          <View style={{ paddingTop: spacing.lg }}>
            <EmptyState
              emoji="⭐"
              title={t("mobile.submissions.emptyTitleNew", "Nothing submitted yet")}
              message={t("mobile.submissions.emptyMessageNew", "Host an event, start a petition, suggest a place or nominate a hero.")}
              actionLabel={t("mobile.submissions.seeWhatToStart", "See what you can start")}
              onAction={() => router.push("/discover")}
            />
          </View>
        )
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    />
  );
}
