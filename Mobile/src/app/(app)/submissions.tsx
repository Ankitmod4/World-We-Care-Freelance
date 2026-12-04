import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { editHref, submissionKeys, submissionsApi } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { openWebPath } from "@/lib/utils/web-path";
import { areas, useArea, useStatusColors, useTheme, type AreaName, type statusColors } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, LoadingView, PageList, StatusPill, toast } from "@/ui";
import type { Account as A } from "@/types/api-types";

const KIND: Record<A.SubmissionKind, { label: Msg; area: AreaName }> = {
  event: { label: msg("mobile.submissions.kindEvent", "Event"), area: "events" },
  petition: { label: msg("mobile.submissions.kindPetition", "Petition"), area: "petitions" },
  campaign: { label: msg("mobile.submissions.kindCampaign", "Campaign"), area: "campaigns" },
  place: { label: msg("mobile.submissions.kindPlace", "Place"), area: "places" },
  hero: { label: msg("mobile.submissions.kindHero", "Town hero"), area: "heroes" },
};

const STATE: Record<A.Submission["state"], { label: Msg; tone: keyof typeof statusColors }> = {
  review: { label: msg("mobile.submissions.stateReview", "In review"), tone: "warning" },
  rejected: { label: msg("mobile.submissions.stateRejected", "Not approved"), tone: "danger" },
  live: { label: msg("mobile.submissions.stateLive", "Public"), tone: "success" },
  ended: { label: msg("mobile.submissions.stateEnded", "Ended"), tone: "neutral" },
};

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
  const { spacing } = useTheme();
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

  return (
    <Card>
      <Pressable
        disabled={!s.url}
        onPress={() => openWebPath(s.url)}
        accessible
        accessibilityRole={s.url ? "button" : undefined}
        accessibilityLabel={[s.title, t.msg(kind.label), t.msg(state.label), s.note].filter(Boolean).join(". ")}
        style={({ pressed }) => ({ gap: spacing.sm, opacity: pressed ? 0.7 : 1 })}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
          <StatusPill label={t.msg(kind.label)} color={areas[kind.area].color} />
          <StatusPill label={t.msg(state.label)} color={status.fill[state.tone]} />
          <AppText variant="caption" tone="muted">
            {timeAgo(s.createdAt)}
          </AppText>
        </View>
        <AppText variant="cardTitle">{s.title}</AppText>
        {s.note ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.submissions.reason", "Reason: {reason}", { reason: s.note })}
          </AppText>
        ) : null}
      </Pressable>
      {s.canEdit || end ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {s.canEdit ? (
            <Button
              title={s.state === "live" ? t("mobile.submissions.changeTimePlace", "Change time or place") : t("mobile.submissions.edit", "Edit")}
              icon="edit"
              variant="tonal"
              size="sm"
              color={areas[kind.area].color}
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
      ) : null}
    </Card>
  );
}

export default function MySubmissionsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("profile");
  const q = useQuery({ queryKey: submissionKeys.list, queryFn: submissionsApi.list });
  return (
    <PageList
      area="profile"
      title={t("mobile.submissions.title", "My submissions")}
      subtitle={t("mobile.submissions.subtitle", "Edit, withdraw or check on what you've sent in.")}
      back
      data={q.data?.submissions ?? []}
      keyExtractor={(s) => `${s.kind}-${s.id}`}
      renderItem={({ item }) => <Row item={item} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={
        q.isPending ? (
          <LoadingView />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <EmptyState
            emoji="🌱"
            title={t("mobile.submissions.emptyTitle", "Nothing sent in yet")}
            message={t("mobile.submissions.emptyMessage", "Events, petitions, campaigns, places and town heroes you send in show up here.")}
            color={a.color}
          />
        )
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    />
  );
}
