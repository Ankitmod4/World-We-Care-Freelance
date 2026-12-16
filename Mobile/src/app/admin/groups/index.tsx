/**
 * The group review queue (community.groups), like Admin → Groups on the
 * website: members create groups around a cause, and a new one stays
 * private to its creator until it's approved here. Then anyone can find
 * it and join, and it gets its own chat.
 *
 * "Waiting" is the default view: whoever has waited longest is first.
 * Tap a group to read what it's for, who runs it, and decide.
 */
import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { router } from "expo-router";
import { adminKey, GROUP_STATUS, groupsAdmin, useAdminQuery } from "@/features/admin";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, Emoji, EmptyState, ErrorView, LoadingView, PageList, SearchField, StatusPill } from "@/ui";
import type { AdminContent as AC } from "@/types/api-types";

const FILTERS: readonly AC.AdminGroupFilter[] = ["PENDING", "APPROVED", "REJECTED", "REMOVED", "ALL"];

const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const THUMB = 56;

export default function AdminGroups() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const [status, setStatus] = useState<AC.AdminGroupFilter>("PENDING");
  const [q, setQ] = useState("");
  const query = useDebounced(q.trim(), 300);

  const list = useAdminQuery(adminKey("groups", status, query), () => groupsAdmin.list({ status, q: query || undefined }));
  const d = list.data;
  const counts = d?.counts;
  const total = counts ? Object.values(counts).reduce((s, n) => s + (n ?? 0), 0) : undefined;

  const filterLabel = (f: AC.AdminGroupFilter) => (f === "ALL" ? t("mobile.admin.groups.filterAll", "All") : t.msg(GROUP_STATUS[f].label));
  const filterCount = (f: AC.AdminGroupFilter) => (f === "ALL" ? total : counts ? (counts[f] ?? 0) : undefined);

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.groups.title", "Groups")}
      subtitle={
        counts
          ? t("mobile.admin.groups.subtitleCounts", "{waiting} waiting · {live} live", { waiting: t.number(counts.PENDING ?? 0), live: t.number(counts.APPROVED ?? 0) })
          : t("mobile.admin.groups.subtitle", "Groups members create around a cause")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Button
              title={t("mobile.admin.groups.categories", "Categories")}
              icon="category"
              size="sm"
              variant="tonal"
              color={a.color}
              textColor={a.text}
              onPress={() => router.push("/admin/groups/categories")}
            />
          </View>
          <SearchField
            value={q}
            onChangeText={setQ}
            label={t("mobile.admin.groups.searchLabel", "Search groups")}
            placeholder={t("mobile.admin.groups.searchPlaceholder", "Search by name or creator")}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {FILTERS.map((f) => (
              <Chip
                key={f}
                label={filterLabel(f)}
                count={filterCount(f)}
                color={a.color}
                activeColor={a.strong}
                textColor={a.text}
                active={status === f}
                onPress={() => setStatus(f)}
              />
            ))}
          </View>
        </View>
      }
      data={d?.groups ?? []}
      keyExtractor={(g) => g.id}
      renderItem={({ item: g }) => {
        const st = GROUP_STATUS[g.status];
        const tint = g.category?.color && HEX_RE.test(g.category.color) ? g.category.color : a.color;
        const members = t.plural("mobile.admin.groups.memberCount", g.memberCount, { one: "{count} member", other: "{count} members" });
        return (
          <Card
            color={st.color}
            onPress={() => router.push({ pathname: "/admin/groups/[id]", params: { id: g.id } })}
            accessibilityLabel={t("mobile.admin.groups.rowA11y", "{name}. {status}. By {creator}. {members}.", {
              name: g.name,
              status: t.msg(st.label),
              creator: g.creatorNameSnapshot,
              members,
            })}
          >
            <View style={{ flexDirection: "row", gap: spacing.md }}>
              <View
                style={{
                  width: THUMB,
                  height: THUMB,
                  borderRadius: radius.md,
                  overflow: "hidden",
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor: g.coverUrl ? colors.surfaceMuted : alpha(tint, "22"),
                }}
              >
                {g.coverUrl ? (
                  <Image source={mediaUrl(g.coverUrl)} style={{ width: THUMB, height: THUMB }} contentFit="cover" accessible={false} />
                ) : (
                  <Emoji size={24} color={tint}>
                    {g.category?.emoji ?? "👥"}
                  </Emoji>
                )}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
                <AppText variant="cardTitle">{g.name}</AppText>
                {g.tagline ? (
                  <AppText variant="caption" tone="muted" numberOfLines={2}>
                    {g.tagline}
                  </AppText>
                ) : null}
              </View>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <StatusPill label={t.msg(st.label)} color={st.color} />
              {g.category ? (
                <StatusPill emoji={g.category.emoji} label={g.category.name} color={tint} />
              ) : (
                <StatusPill label={t("mobile.admin.groups.noCategory", "No category")} color={statusColors.warning} />
              )}
            </View>
            <AppText variant="caption" tone="muted">
              {[g.creatorNameSnapshot, timeAgo(g.createdAt), members].join(" · ")}
            </AppText>
            {(g.status === "REJECTED" || g.status === "REMOVED") && g.rejectionReason ? (
              <AppText variant="caption" tone="muted" numberOfLines={3}>
                {t("mobile.admin.groups.reasonGiven", "Reason given: {reason}", { reason: g.rejectionReason })}
              </AppText>
            ) : null}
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
            emoji={status === "PENDING" && !query ? "✅" : "👥"}
            title={
              query
                ? t("mobile.admin.groups.noMatch", "No groups match “{query}”", { query })
                : status === "PENDING"
                  ? t("mobile.admin.groups.emptyPending", "Nothing waiting for review")
                  : t("mobile.admin.groups.empty", "Nothing here")
            }
            message={
              status === "PENDING"
                ? t("mobile.admin.groups.emptyPendingMessage", "New groups from members land here.")
                : t("mobile.admin.groups.emptyMessage", "Try another filter.")
            }
            color={a.color}
          />
        )
      }
      refreshing={list.isRefetching}
      onRefresh={() => void list.refetch()}
    />
  );
}
