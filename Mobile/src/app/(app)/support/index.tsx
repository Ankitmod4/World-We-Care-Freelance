/**
 * Help & support: your requests (help, complaints, payment problems and
 * appeals), newest activity first: GET /api/user/support/tickets.
 * A dot marks a team reply you haven't opened. All / open / finished chips.
 */
import { useCallback, useState } from "react";
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { isOpenStatus, TicketCard, TICKET_SCOPES, useMyTickets, type TicketScope } from "@/features/support";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Chip, EmptyState, ErrorView, PageList, SkeletonCard } from "@/ui";
import type { Support as S } from "@/types/api-types";

const compose = () => router.push("/support/new" as Href);

export default function SupportListScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const q = useMyTickets();
  const [scope, setScope] = useState<TicketScope>("all");

  const all = q.data?.tickets ?? [];
  const unread = all.filter((x) => x.unread).length;
  const list = scope === "all" ? all : all.filter((x) => (scope === "open" ? isOpenStatus(x.status) : !isOpenStatus(x.status)));

  const open = useCallback((item: S.TicketSummary) => router.push({ pathname: "/support/[id]", params: { id: item.id } } as Href), []);

  const intro = (
    <View style={{ gap: spacing.md, marginTop: -spacing.xs }}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
        {t("mobile.support.listIntro", "Ask us anything, tell us when something went wrong, sort out a payment or appeal a decision. A real person answers.")}
      </AppText>
      {all.length ? (
        <View accessibilityRole="tablist" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {TICKET_SCOPES.map((s) => (
            <Chip key={s.value} label={t.msg(s.label)} active={scope === s.value} onPress={() => setScope(s.value)} />
          ))}
        </View>
      ) : null}
      {unread ? (
        <AppText variant="caption" tone="muted" accessibilityLiveRegion="polite">
          {t.plural("mobile.support.unreadCount", unread, { one: "{count} request has a new reply", other: "{count} requests have a new reply" })}
        </AppText>
      ) : null}
    </View>
  );

  const empty = q.isPending ? (
    <View style={{ gap: spacing.md }}>
      <SkeletonCard />
      <SkeletonCard />
    </View>
  ) : q.isError ? (
    <ErrorView error={q.error} onRetry={() => void q.refetch()} />
  ) : all.length ? (
    <EmptyState
      emoji="🗂️"
      title={scope === "open" ? t("mobile.support.emptyOpen", "Nothing open right now") : t("mobile.support.emptyDone", "Nothing finished yet")}
      message={t("mobile.support.emptyScopeHint", "Your other requests are under “All”.")}
      actionLabel={t("mobile.support.showAll", "Show all")}
      onAction={() => setScope("all")}
    />
  ) : (
    <EmptyState
      emoji="🎧"
      title={t("mobile.support.emptyTitle", "No requests yet")}
      message={t("mobile.support.emptyMessage", "When you need a hand, want to complain, have a payment problem or want a decision looked at again, start here.")}
      actionLabel={t("mobile.support.newRequest", "New request")}
      onAction={compose}
    />
  );

  return (
    <PageList<S.TicketSummary>
      area="profile"
      title={t("mobile.support.title", "Help & support")}
      action={{ label: t("mobile.support.newRequest", "New request"), icon: "add", onPress: compose }}
      intro={intro}
      data={q.isError && !q.data ? [] : list}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => <TicketCard ticket={item} onPress={() => open(item)} />}
      ItemSeparatorComponent={() => <View style={{ height: spacing.md }} />}
      ListEmptyComponent={empty}
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    />
  );
}
