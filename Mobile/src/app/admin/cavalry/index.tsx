/**
 * The Cavalry queue: Rescue help requests (rescue.manage) and First
 * Responders incident reports (responders.manage). Super Admins see both
 * and get a section switch; everyone else sees only their own section,
 * because the server filters by role (`sections` in the response).
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import {
  adminKey,
  AID_FILTER,
  AID_FILTERS,
  AID_HELD_REASON,
  AID_STATUS,
  AID_URGENCY,
  aidKindLabel,
  CAVALRY_SECTION,
  cavalryRequestsAdmin,
  humanize,
  useAdminQuery,
} from "@/features/admin";
import { AdminCompletedStats } from "@/features/cavalry/components/AdminCompletedStats";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, StatusPill } from "@/ui";
import type { Cavalry as Cv, MessagingLive as ML } from "@/types/api-types";

type SectionFilter = ML.CavalrySection | "ALL";

const PER_PAGE = 25;

export default function AdminCavalryRequests() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const [filter, setFilter] = useState<Cv.AidAdminFilter>("PENDING");
  const [section, setSection] = useState<SectionFilter>("ALL");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);

  const list = useAdminQuery(adminKey("cavalry-requests", filter, section, query, page), () =>
    cavalryRequestsAdmin.list({ filter, section: section === "ALL" ? undefined : section, q: query || undefined, page, perPage: PER_PAGE }),
  );
  // The first page of open reports (same key as the report queue): only its total is used here.
  const reports = useAdminQuery(adminKey("cavalry-reports", "OPEN", 1), () => cavalryRequestsAdmin.reports({ status: "OPEN", page: 1, perPage: 20 }));

  const d = list.data;
  const counts = d?.counts;
  const sections = d?.sections ?? [];
  const both = sections.length > 1;
  const openReports = reports.data?.total;
  const pageCount = d ? Math.max(1, Math.ceil(d.total / Math.max(1, d.perPage))) : 1;

  const title =
    sections.length === 1 && sections[0] === "RESCUE"
      ? t("mobile.admin.cavalry.req.titleRescue", "Help requests")
      : sections.length === 1 && sections[0] === "FIRST_RESPONDERS"
        ? t("mobile.admin.cavalry.req.titleResponders", "Incident reports")
        : t("mobile.admin.cavalry.req.title", "Cavalry requests");

  return (
    <PageList
      area="admin"
      title={title}
      subtitle={
        counts
          ? t("mobile.admin.cavalry.req.subtitleCounts", "{waiting} waiting · {reported} reported", { waiting: t.number(counts.PENDING), reported: t.number(counts.REPORTED) })
          : t("mobile.admin.cavalry.req.subtitle", "Rescue help requests and First Responders incidents")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Button
              title={
                openReports
                  ? t("mobile.admin.cavalry.req.reportsWithCount", "Reports · {count}", { count: t.number(openReports) })
                  : t("mobile.admin.cavalry.req.reports", "Reports")
              }
              icon="flag"
              size="sm"
              variant="tonal"
              color={openReports ? statusColors.danger : a.color}
              textColor={openReports ? undefined : a.text}
              onPress={() => router.push("/admin/cavalry/reports")}
            />
          </View>
          <AdminCompletedStats
            stats={d?.completed}
            onShowCompleted={() => {
              setFilter("COMPLETED");
              setPage(1);
            }}
          />
          <SearchField
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setPage(1);
            }}
            label={t("mobile.admin.cavalry.req.searchLabel", "Search requests")}
            placeholder={t("mobile.admin.cavalry.req.searchPlaceholder", "Search the title, words or city")}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {AID_FILTERS.map((f) => (
              <Chip
                key={f}
                label={t.msg(AID_FILTER[f])}
                count={counts?.[f]}
                color={a.color}
                activeColor={a.strong}
                textColor={a.text}
                active={filter === f}
                onPress={() => {
                  setFilter(f);
                  setPage(1);
                }}
              />
            ))}
          </View>
          {both ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(["ALL", ...sections] as const).map((s) => (
                <Chip
                  key={s}
                  label={s === "ALL" ? t("mobile.admin.cavalry.req.allSections", "Both sections") : t.msg(CAVALRY_SECTION[s].label)}
                  emoji={s === "ALL" ? undefined : CAVALRY_SECTION[s].emoji}
                  color={a.color}
                  activeColor={a.strong}
                  textColor={a.text}
                  active={section === s}
                  onPress={() => {
                    setSection(s);
                    setPage(1);
                  }}
                />
              ))}
            </View>
          ) : null}
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => {
        const st = AID_STATUS[item.status];
        const urg = AID_URGENCY[item.urgency];
        const kind = aidKindLabel(item.section, item.kind);
        const sec = CAVALRY_SECTION[item.section];
        const place = [item.city, item.country ? `${item.country.emojiFlag ? `${item.country.emojiFlag} ` : ""}${item.country.name}` : null].filter(Boolean).join(", ");
        const held = item.status === "PENDING" && item.heldReason ? AID_HELD_REASON[item.heldReason] : undefined;
        return (
          <Card
            color={st.color}
            onPress={() => router.push({ pathname: "/admin/cavalry/[id]", params: { id: item.id } })}
            accessibilityLabel={`${t.msg(st.label)}. ${t.msg(urg.label)}. ${item.title}. ${item.author.name}`}
          >
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <StatusPill label={t.msg(st.label)} color={st.color} />
              <StatusPill label={t.msg(urg.label)} color={urg.color} />
              {both ? <StatusPill emoji={sec.emoji} label={t.msg(sec.label)} color={sec.color} /> : null}
              <StatusPill emoji={kind?.emoji} label={kind ? t.msg(kind.label) : humanize(item.kind)} color={a.color} />
              {item.openReports > 0 ? (
                <StatusPill
                  emoji="🚩"
                  label={t.plural("mobile.admin.cavalry.req.openReports", item.openReports, { one: "{count} open report", other: "{count} open reports" })}
                  color={statusColors.danger}
                />
              ) : null}
              {item.status === "PENDING" && item.heldReason ? (
                <StatusPill label={held ? t.msg(held) : humanize(item.heldReason)} color={statusColors.warning} />
              ) : null}
            </View>
            <AppText variant="label" numberOfLines={2}>
              {item.title}
            </AppText>
            <AppText numberOfLines={3} tone="muted">
              {item.excerpt}
            </AppText>
            <AppText variant="caption" tone="muted">
              {[
                item.author.name,
                place || null,
                timeAgo(item.createdAt),
                t.plural("mobile.admin.cavalry.req.volunteerCount", item.volunteerCount, { one: "{count} helper", other: "{count} helpers" }),
                t.plural("mobile.admin.cavalry.req.updateCount", item.updateCount, { one: "{count} update", other: "{count} updates" }),
              ]
                .filter(Boolean)
                .join(" · ")}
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
            emoji={filter === "PENDING" && !query ? "✅" : "🛟"}
            title={
              query
                ? t("mobile.admin.cavalry.req.noMatch", "Nothing for “{query}”", { query })
                : filter === "PENDING"
                  ? t("mobile.admin.cavalry.req.emptyPending", "Nothing waiting for review")
                  : filter === "REPORTED"
                    ? t("mobile.admin.cavalry.req.emptyReported", "No reported requests")
                    : t("mobile.admin.cavalry.req.emptyTitle", "No requests here")
            }
            message={t("mobile.admin.cavalry.req.emptyMessage", "Help requests and incident reports held for review, and ones members have reported, show up here.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={pageCount} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => [list, reports].forEach((x) => void x.refetch())}
    />
  );
}
