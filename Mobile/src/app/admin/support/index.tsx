/**
 * The support queue: help requests, complaints, payment disputes and appeals.
 * Support admins (support.manage) see every ticket; Finance admins
 * (finance.donations) see payment disputes only (the server filters).
 * Status chips with counts, kind and assignee chips, and search (ref,
 * subject, member). `?assigned=me`, `?kind=` and `?q=` preselect.
 */
import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import {
  adminKey,
  humanize,
  SUPPORT_CATEGORY,
  SUPPORT_FILTER,
  SUPPORT_FILTERS,
  SUPPORT_KIND,
  SUPPORT_PRIORITY,
  SUPPORT_STATUS,
  SUPPORT_TARGET,
  SUPPORT_TICKET_KINDS,
  supportAdmin,
  useAdminCan,
  useAdminQuery,
} from "@/features/admin";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, StatusPill } from "@/ui";
import type { Support as S } from "@/types/api-types";

type Assigned = "" | "me" | "none";

const PER_PAGE = 25;
const KIND_VALUES: readonly string[] = SUPPORT_TICKET_KINDS;

export default function AdminSupportQueue() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const all = useAdminCan("supportAll");
  const params = useLocalSearchParams<{ assigned?: string; kind?: string; q?: string; filter?: string }>();
  const [filter, setFilter] = useState<S.Filter>(params.filter && (SUPPORT_FILTERS as readonly string[]).includes(params.filter) ? (params.filter as S.Filter) : "ACTIVE");
  const [kind, setKind] = useState<S.Kind | "">(params.kind && KIND_VALUES.includes(params.kind) ? (params.kind as S.Kind) : "");
  const [assigned, setAssigned] = useState<Assigned>(params.assigned === "me" || params.assigned === "none" ? params.assigned : "");
  const [q, setQ] = useState(params.q ?? "");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);

  const list = useAdminQuery(adminKey("support-tickets", filter, kind, assigned, query, page), () =>
    supportAdmin.list({ filter, kind: kind || undefined, assigned: assigned || undefined, q: query || undefined, page, perPage: PER_PAGE }),
  );

  const d = list.data;
  const counts = d?.counts;
  const pageCount = d ? Math.max(1, Math.ceil(d.total / Math.max(1, d.perPage))) : 1;
  const filtered = !!(kind || assigned || query);

  const chip = <V,>(value: V, current: V, set: (v: V) => void) => ({
    color: a.color,
    activeColor: a.strong,
    textColor: a.text,
    active: current === value,
    onPress: () => {
      set(value);
      setPage(1);
    },
  });

  return (
    <PageList
      area="admin"
      title={all ? t("mobile.admin.support.title", "Support tickets") : t("mobile.admin.support.titleDisputes", "Payment disputes")}
      subtitle={
        counts
          ? t("mobile.admin.support.subtitleCounts", "{open} need a reply · {waiting} waiting for members", { open: t.number(counts.OPEN), waiting: t.number(counts.WAITING_MEMBER) })
          : t("mobile.admin.support.subtitle", "Help, complaints, payment disputes and appeals")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setPage(1);
            }}
            label={t("mobile.admin.support.searchLabel", "Search tickets")}
            placeholder={t("mobile.admin.support.searchPlaceholder", "Ref, subject, member name or email")}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {SUPPORT_FILTERS.map((f) => (
              <Chip key={f} label={t.msg(SUPPORT_FILTER[f])} count={counts?.[f]} {...chip(f, filter, setFilter)} />
            ))}
          </View>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Chip label={t("mobile.admin.support.assignedAny", "Anyone's")} {...chip<Assigned>("", assigned, setAssigned)} />
            <Chip label={t("mobile.admin.support.assignedMe", "Mine")} emoji="🙋" {...chip<Assigned>("me", assigned, setAssigned)} />
            <Chip label={t("mobile.admin.support.assignedNone", "Unassigned")} {...chip<Assigned>("none", assigned, setAssigned)} />
          </View>
          {all ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              <Chip label={t("mobile.admin.support.allKinds", "All kinds")} {...chip<S.Kind | "">("", kind, setKind)} />
              {SUPPORT_TICKET_KINDS.map((k) => (
                <Chip key={k} label={t.msg(SUPPORT_KIND[k].label)} emoji={SUPPORT_KIND[k].emoji} {...chip<S.Kind | "">(k, kind, setKind)} />
              ))}
            </View>
          ) : null}
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => {
        const st = SUPPORT_STATUS[item.status];
        const pr = SUPPORT_PRIORITY[item.priority];
        const kd = SUPPORT_KIND[item.kind];
        const topic = item.category ? t.msg(SUPPORT_CATEGORY[item.category]) : item.targetType ? (SUPPORT_TARGET[item.targetType] ? t.msg(SUPPORT_TARGET[item.targetType]!) : humanize(item.targetType)) : null;
        return (
          <Card
            color={st.color}
            onPress={() => router.push({ pathname: "/admin/support/[id]", params: { id: item.id } })}
            accessibilityLabel={`${item.ref}. ${t.msg(st.label)}. ${t.msg(pr.label)}. ${item.subject}. ${item.member.name}`}
          >
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <StatusPill label={t.msg(st.label)} color={st.color} />
              {item.priority !== "NORMAL" ? <StatusPill label={t.msg(pr.label)} color={pr.color} /> : null}
              <StatusPill emoji={kd?.emoji} label={kd ? t.msg(kd.label) : humanize(item.kind)} color={a.color} />
              {topic ? <StatusPill label={topic} color={a.color} /> : null}
            </View>
            <AppText variant="label" numberOfLines={2}>
              {item.subject}
            </AppText>
            <AppText variant="caption" tone="muted">
              {[
                item.ref,
                item.member.name,
                item.assignedTo ? t("mobile.admin.support.assignedTo", "with {name}", { name: item.assignedTo.name }) : t("mobile.admin.support.unassigned", "unassigned"),
                timeAgo(item.lastMessageAt),
              ].join(" · ")}
            </AppText>
          </Card>
        );
      }}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState
            emoji={!filtered && (filter === "ACTIVE" || filter === "OPEN") ? "✅" : "🎧"}
            title={
              query
                ? t("mobile.admin.support.noMatch", "Nothing for “{query}”", { query })
                : !filtered && (filter === "ACTIVE" || filter === "OPEN")
                  ? t("mobile.admin.support.emptyActive", "Nobody is waiting on us")
                  : t("mobile.admin.support.emptyTitle", "No tickets here")
            }
            message={t("mobile.admin.support.emptyMessage", "Members open tickets from Help & support in the app or on the website.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={pageCount} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
