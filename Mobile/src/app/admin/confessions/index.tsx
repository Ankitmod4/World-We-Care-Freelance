/**
 * The Confession Wall queue (confessions.moderate): held, reported, live,
 * not published and taken-down confessions, with the "hold everything"
 * setting. Anonymous authors are never in this list.
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { adminKey, categoriesAdmin, CONFESSION_REPORTED, CONFESSION_STATUS, confessionsAdmin, HELD_REASON, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useDebounced } from "@/features/places";
import { useT } from "@/lib/i18n";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Chip, EmptyState, ErrorView, LoadingView, Pager, PageList, SearchField, SelectField, StatusPill, Toggle } from "@/ui";
import type { Confessions as C } from "@/types/api-types";

const STATUS_TABS: readonly C.AdminStatus[] = ["PENDING", "REPORTED", "APPROVED", "REJECTED", "REMOVED", "ALL"];

export default function AdminConfessions() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const qc = useQueryClient();
  const [status, setStatus] = useState<C.AdminStatus>("PENDING");
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const query = useDebounced(q.trim(), 300);

  const list = useAdminQuery(adminKey("confessions", status, category, query, page), () =>
    confessionsAdmin.list({ status, category: category || undefined, q: query || undefined, page, perPage: 25 }),
  );
  // Same key as the categories screen, so both share one copy.
  const categories = useAdminQuery(adminKey("categories", "confession"), () => categoriesAdmin.list("confession"));
  // The first page of open reports (same key as the report queue): only its count is used here.
  const reports = useAdminQuery(adminKey("confession-reports", "OPEN", 1), () => confessionsAdmin.reports({ status: "OPEN", page: 1, perPage: 20 }));
  const settingsKey = adminKey("confession-settings");
  const settings = useAdminQuery(settingsKey, confessionsAdmin.settings);
  const save = useAdminMutation((requireApproval: boolean) => confessionsAdmin.saveSettings({ requireApproval }), {
    success: (r) =>
      r.requireApproval
        ? t("mobile.admin.confess.holdOnToast", "New confessions now wait for a moderator")
        : t("mobile.admin.confess.holdOffToast", "New confessions now go live straight away"),
    invalidate: [],
    onSuccess: (r) => qc.setQueryData(settingsKey, r),
  });

  const d = list.data;
  const counts = d?.counts;
  const openReports = reports.data?.counts.OPEN;
  const requireApproval = save.isPending && save.variables !== undefined ? save.variables : settings.data?.requireApproval;

  const statusLabel = (s: C.AdminStatus) =>
    s === "ALL" ? t("mobile.admin.confess.filterAll", "All") : s === "REPORTED" ? t.msg(CONFESSION_REPORTED) : t.msg(CONFESSION_STATUS[s].label);

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.confess.title", "Confessions")}
      subtitle={
        counts
          ? t("mobile.admin.confess.subtitleCounts", "{waiting} waiting · {reported} reported", { waiting: t.number(counts.PENDING), reported: t.number(counts.REPORTED) })
          : t("mobile.admin.confess.subtitle", "The Confession Wall")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Button
              title={
                openReports
                  ? t("mobile.admin.confess.reportsWithCount", "Reports · {count}", { count: t.number(openReports) })
                  : t("mobile.admin.confess.reports", "Reports")
              }
              icon="flag"
              size="sm"
              variant="tonal"
              color={openReports ? statusColors.danger : a.color}
              textColor={openReports ? undefined : a.text}
              onPress={() => router.push("/admin/confessions/reports")}
            />
            <Button
              title={t("mobile.admin.confess.categories", "Categories")}
              icon="category"
              size="sm"
              variant="tonal"
              color={a.color}
              textColor={a.text}
              onPress={() => router.push({ pathname: "/admin/categories/[kind]", params: { kind: "confession" } })}
            />
          </View>
          <SearchField
            value={q}
            onChangeText={(v) => {
              setQ(v);
              setPage(1);
            }}
            label={t("mobile.admin.confess.searchLabel", "Search confessions")}
            placeholder={t("mobile.admin.confess.searchPlaceholder", "Search the words")}
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {STATUS_TABS.map((s) => (
              <Chip
                key={s}
                label={statusLabel(s)}
                count={counts?.[s]}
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
          {categories.data?.length ? (
            <SelectField
              label={t("mobile.admin.confess.categoryFilter", "Category")}
              value={category}
              options={[
                { value: "", label: t("mobile.admin.confess.allCategories", "All categories") },
                ...categories.data.map((c) => ({ value: c.slug, label: c.name, emoji: c.emoji ?? undefined })),
              ]}
              onChange={(v) => {
                setCategory(v);
                setPage(1);
              }}
            />
          ) : null}
        </View>
      }
      intro={
        <Card>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <AppText variant="label">{t("mobile.admin.confess.holdLabel", "Hold every new confession for review")}</AppText>
              <AppText variant="caption" tone="muted">
                {requireApproval
                  ? t("mobile.admin.confess.holdOn", "On: nothing new appears on the wall until a moderator approves it.")
                  : t("mobile.admin.confess.holdOff", "Off: new confessions go live straight away. Ones with a banned word still wait here.")}
              </AppText>
            </View>
            {settings.data ? (
              <Toggle
                value={!!requireApproval}
                onValueChange={(v) => save.mutate(v)}
                disabled={save.isPending}
                accessibilityLabel={t("mobile.admin.confess.holdLabel", "Hold every new confession for review")}
              />
            ) : null}
          </View>
          {settings.isError ? (
            <AppText variant="caption" tone="danger">
              {t("mobile.admin.confess.settingsError", "Couldn't load this setting. Pull to refresh.")}
            </AppText>
          ) : null}
        </Card>
      }
      data={d?.items ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => {
        const st = CONFESSION_STATUS[item.status];
        const author = item.isAnonymous
          ? t("mobile.admin.confess.anonymous", "Anonymous")
          : (item.author?.name ?? t("mobile.admin.confess.deletedAccount", "Deleted account"));
        const media = item.video ? t("mobile.admin.confess.hasVideo", "Video") : item.imageUrl ? t("mobile.admin.confess.hasPhoto", "Photo") : null;
        return (
          <Card
            color={st.color}
            onPress={() => router.push({ pathname: "/admin/confessions/[id]", params: { id: item.id } })}
            accessibilityLabel={`${t.msg(st.label)}. ${author}. ${item.body}`}
          >
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
              <StatusPill label={t.msg(st.label)} color={st.color} />
              {item.openReports > 0 ? (
                <StatusPill
                  emoji="🚩"
                  label={t.plural("mobile.admin.confess.openReports", item.openReports, { one: "{count} open report", other: "{count} open reports" })}
                  color={statusColors.danger}
                />
              ) : null}
              {item.category ? <StatusPill emoji={item.category.emoji} label={item.category.name} color={a.color} /> : null}
              {item.status === "PENDING" && item.heldReason ? <StatusPill label={t.msg(HELD_REASON[item.heldReason])} color={statusColors.warning} /> : null}
            </View>
            <AppText numberOfLines={4}>{item.body}</AppText>
            <AppText variant="caption" tone="muted">
              {[
                author,
                timeAgo(item.createdAt),
                item.editedAt ? t("mobile.admin.confess.edited", "edited") : null,
                media,
                t.plural("mobile.admin.confess.commentCount", item.commentCount, { one: "{count} comment", other: "{count} comments" }),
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
            emoji={status === "PENDING" && !query ? "✅" : "🤫"}
            title={
              query
                ? t("mobile.admin.confess.noMatch", "Nothing for “{query}”", { query })
                : status === "PENDING"
                  ? t("mobile.admin.confess.emptyPending", "Nothing waiting for review")
                  : status === "REPORTED"
                    ? t("mobile.admin.confess.emptyReported", "No reported confessions")
                    : t("mobile.admin.confess.emptyTitle", "No confessions here")
            }
            message={t("mobile.admin.confess.emptyMessage", "Confessions held for review, and ones members have reported, show up here.")}
            color={a.color}
          />
        )
      }
      ListFooterComponent={d ? <Pager page={d.page} pageCount={d.totalPages} total={d.total} onPage={setPage} color={a.color} /> : undefined}
      refreshing={list.isRefetching}
      onRefresh={() => [list, settings, reports, categories].forEach((x) => void x.refetch())}
    />
  );
}
