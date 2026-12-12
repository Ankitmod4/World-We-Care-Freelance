import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { AdminRow, adminKey, useAdminQuery, verificationsAdmin, type VerificationListStatus } from "@/features/admin";
import { useDebounced } from "@/features/places";
import { kinds as KINDS, statuses as STATUSES } from "@/features/verification/labels";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, StatusPill } from "@/ui";
import type { Verification as V } from "@/types/api-types";

type KindFilter = V.Kind | "ALL";
type Counted = Exclude<VerificationListStatus, "ALL">;

const STATUS_TABS: readonly VerificationListStatus[] = ["SUBMITTED", "NEEDS_INFO", "APPROVED", "REJECTED", "SUSPENDED", "ALL"];

/** Under review = the team's turn; more needed = the applicant's turn. */
const STATUS_COLOR: Record<V.Status, string> = {
  DRAFT: statusColors.neutral,
  SUBMITTED: statusColors.warning,
  NEEDS_INFO: statusColors.neutral,
  APPROVED: statusColors.success,
  REJECTED: statusColors.danger,
  SUSPENDED: statusColors.danger,
};

const KIND_EMOJI: Record<V.Kind, string> = { RESPONDER: "🚑", TEACHER: "🎓", ORGANIZATION: "🏛️" };

export default function AdminVerifications() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const [status, setStatus] = useState<VerificationListStatus>("SUBMITTED");
  const [kind, setKind] = useState<KindFilter>("ALL");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);
  const list = useAdminQuery(adminKey("verifications", status, kind, query, page), () =>
    verificationsAdmin.list({ status, kind: kind === "ALL" ? undefined : kind, q: query || undefined, page, perPage: 25 }),
  );
  const d = list.data;
  const counts = d?.counts;
  const allCount = counts ? Object.values(counts).reduce((n, c) => n + c, 0) : undefined;
  const reviewKinds = d?.kinds ?? [];

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.verify.title", "Verifications")}
      subtitle={
        counts
          ? t("mobile.admin.verify.subtitleCounts", "{waiting} waiting for review · {more} waiting on the applicant", { waiting: t.number(counts.SUBMITTED), more: t.number(counts.NEEDS_INFO) })
          : t("mobile.admin.verify.subtitle", "Responders, teachers and organisations")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <SearchField
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setPage(1);
            }}
            label={t("mobile.admin.verify.searchLabel", "Search applications")}
            placeholder={t("mobile.admin.verify.searchPlaceholder", "Search name, email or organisation")}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {STATUS_TABS.map((s) => (
              <Chip
                key={s}
                label={s === "ALL" ? t("mobile.admin.verify.filterAll", "All") : t.msg(STATUSES[s].label)}
                count={s === "ALL" ? allCount : counts?.[s as Counted]}
                color={a.color}
                activeColor={a.strong}
                textColor={a.text}
                active={status === s}
                onPress={() => {
                  setStatus(s);
                  setPage(1);
                }}
              />
            ))}
          </View>
          {reviewKinds.length > 1 ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
              {(["ALL", ...reviewKinds] as const).map((k) => (
                <Chip
                  key={k}
                  label={k === "ALL" ? t("mobile.admin.verify.allKinds", "All kinds") : t.msg(KINDS[k].short)}
                  emoji={k === "ALL" ? undefined : KIND_EMOJI[k]}
                  color={a.color}
                  activeColor={a.strong}
                  textColor={a.text}
                  active={kind === k}
                  onPress={() => {
                    setKind(k);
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
      renderItem={({ item }) => (
        <AdminRow
          title={item.title}
          subtitle={`${item.user.displayName} · ${item.user.email}`}
          pills={
            <>
              <StatusPill label={t.msg(STATUSES[item.status].label)} color={STATUS_COLOR[item.status]} />
              <StatusPill emoji={KIND_EMOJI[item.kind]} label={t.msg(KINDS[item.kind].short)} color={a.color} />
            </>
          }
          meta={[
            item.submittedAt ? t("mobile.admin.verify.sentAgo", "Sent {when}", { when: timeAgo(item.submittedAt) }) : null,
            item.decidedAt ? t("mobile.admin.verify.decidedAgo", "decided {when}", { when: timeAgo(item.decidedAt) }) : null,
            t.plural("mobile.admin.verify.documentCount", item.documentCount, { one: "{count} document", other: "{count} documents" }),
          ]
            .filter(Boolean)
            .join(" · ")}
          imageUrl={item.user.avatarUrl}
          emoji={KIND_EMOJI[item.kind]}
          gradient={[a.color, a.deep]}
          onPress={() => router.push({ pathname: "/admin/verifications/[id]", params: { id: item.id } })}
        />
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => list.refetch()} />
        ) : (
          <EmptyState
            emoji={status === "SUBMITTED" && !query ? "✅" : "🪪"}
            title={
              query
                ? t("mobile.admin.verify.noMatch", "Nothing for “{query}”", { query })
                : status === "SUBMITTED"
                  ? t("mobile.admin.verify.emptySubmitted", "Nothing waiting for review")
                  : t("mobile.admin.verify.emptyTitle", "No applications here")
            }
            message={t("mobile.admin.verify.emptyMessage", "Applications to be verified as a first responder, teacher or organisation show up here.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
