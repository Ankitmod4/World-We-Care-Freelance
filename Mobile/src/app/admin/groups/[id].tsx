/**
 * One group, for reviewers (community.groups): what the creator wrote, the
 * cover, who runs it, what's in it, and the decisions its status allows.
 *
 * The list row (name, status, creator, category, reason) comes from the
 * queue, which is in the cache when the group was opened from it; the
 * detail call adds the rest. Opened from elsewhere, the row is looked up
 * in the queue.
 *
 * REASONS. Rejecting or taking down needs a reason of 10+ characters; the
 * creator reads it. Approving can refile the group in another category,
 * since it decides where the group is browsed.
 */
import { useState } from "react";
import { View } from "react-native";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import {
  adminKey,
  GROUP_DECISION,
  GROUP_DECISIONS,
  GROUP_ROLE,
  GROUP_STATUS,
  groupsAdmin,
  MIN_GROUP_REASON,
  useAdminCan,
  useAdminMutation,
  useAdminQuery,
} from "@/features/admin";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, type ButtonProps, Card, EmptyState, ErrorView, Icon, LoadingView, Page, promptText, SelectField, StatusPill, toast } from "@/ui";
import type { AdminContent as AC } from "@/types/api-types";

const MAX_TEXT = 2000;

/** The row as the queue last showed it, from any cached list. */
function cachedRow(qc: QueryClient, id: string): AC.AdminGroupRow | undefined {
  for (const [, data] of qc.getQueriesData<AC.AdminGroupListResponse>({ queryKey: ["admin", "groups"] })) {
    const hit = data?.groups?.find((g) => g.id === id);
    if (hit) return hit;
  }
  return undefined;
}

/** The row, fresh from the server (the detail call carries it); null once the group is gone. */
async function loadRow(id: string): Promise<AC.AdminGroupRow | null> {
  try {
    return (await groupsAdmin.get(id)).group.row;
  } catch (e) {
    if (isApiError(e) && e.status === 404) return null;
    throw e;
  }
}

/** promptText that insists on MIN_GROUP_REASON characters; null when cancelled. */
async function askReason(o: { title: string; message: string; confirmText: string; placeholder: string; tooShort: string }): Promise<string | null> {
  let initial = "";
  for (;;) {
    const text = await promptText({
      title: o.title,
      message: o.message,
      confirmText: o.confirmText,
      placeholder: o.placeholder,
      required: true,
      destructive: true,
      multiline: true,
      maxLength: MAX_TEXT,
      initial,
    });
    if (text === null) return null;
    const v = text.trim();
    if (v.length >= MIN_GROUP_REASON) return v;
    toast(o.tooShort, "error");
    initial = text;
  }
}

export default function AdminGroupDetail() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const qc = useQueryClient();
  const canSeeMember = useAdminCan("members");
  const { id = "" } = useLocalSearchParams<{ id: string }>();

  const rowKey = adminKey("group-row", id);
  // Opens straight away with the row from the queue; fetched when it isn't there.
  const row = useQuery({
    queryKey: rowKey,
    queryFn: () => loadRow(id),
    initialData: () => cachedRow(qc, id),
  });
  const detail = useAdminQuery(adminKey("group", id), () => groupsAdmin.get(id).then((r) => r.group));
  const categories = useAdminQuery(adminKey("group-categories"), () => groupsAdmin.categories().then((r) => r.categories));
  const [picked, setPicked] = useState<string | null>(null);

  const lists = [["admin", "groups"], ["admin", "group-count"], ["admin", "group-categories"]];
  const decide = useAdminMutation(
    (b: AC.AdminGroupReviewRequest) =>
      groupsAdmin.review(id, b).then((r) => ({ ...r, action: b.action })).catch((e: unknown) => {
        // Someone else decided first: show where it stands now.
        if (isApiError(e) && (e.status === 404 || e.status === 409)) void Promise.all([row.refetch(), detail.refetch()]);
        throw e;
      }),
    {
      success: (r) =>
        r.status === "REJECTED"
          ? t("mobile.admin.groups.rejectedToast", "Rejected. The creator can read your reason.")
          : r.status === "REMOVED"
            ? t("mobile.admin.groups.removedToast", "Taken down. Its chat is read-only now.")
            : r.action === "restore"
              ? t("mobile.admin.groups.restoredToast", "Restored, with its chat.")
              : t("mobile.admin.groups.approvedToast", "Approved. The creator has been told."),
      invalidate: lists,
      onSuccess: () => {
        setPicked(null);
        void Promise.all([row.refetch(), detail.refetch()]);
      },
    },
  );

  const g = row.data;
  if (row.isPending) return <LoadingView />;
  if (!g) {
    return row.isError ? (
      <ErrorView error={row.error} onRetry={() => row.refetch()} />
    ) : (
      <Page area="admin" title={t("mobile.admin.groups.detailTitle", "Group")}>
        <EmptyState
          emoji="👥"
          title={t("mobile.admin.groups.gone", "That group isn't there any more")}
          message={t("mobile.admin.groups.goneMessage", "Go back to the list and refresh it.")}
          color={a.color}
        />
      </Page>
    );
  }

  const st = GROUP_STATUS[g.status];
  const info = detail.data;
  const busy = decide.isPending;
  const canPick = g.status === "PENDING" || g.status === "REJECTED";
  // Active ones, plus the group's own even when it has been retired since.
  const choices = (categories.data ?? []).filter((c) => c.isActive || c.id === g.category?.id);
  const categoryId = picked ?? g.category?.id ?? null;
  const tooShort = t("mobile.admin.groups.reasonTooShort", "Write at least {min} characters. The creator reads it.", { min: t.number(MIN_GROUP_REASON) });

  const run = async (action: AC.AdminGroupDecision) => {
    if (action === "approve") {
      if (!categoryId) {
        toast(t("mobile.admin.groups.pickCategory", "Pick a category before approving, so members can find it."), "error");
        return;
      }
      decide.mutate({ action, categoryId });
      return;
    }
    if (action === "restore") {
      decide.mutate({ action });
      return;
    }
    const reason =
      action === "reject"
        ? await askReason({
            title: t("mobile.admin.groups.rejectTitle", "Reject “{name}”?", { name: g.name }),
            message: t("mobile.admin.groups.rejectMessage", "The creator reads this on their group's page and in a notification. Say what to change if they could try again."),
            confirmText: t.msg(GROUP_DECISION.reject),
            placeholder: t("mobile.admin.groups.reasonPlaceholder", "Reason (at least {min} characters)", { min: t.number(MIN_GROUP_REASON) }),
            tooShort,
          })
        : await askReason({
            title: t("mobile.admin.groups.removeTitle", "Take down “{name}”?", { name: g.name }),
            message: t.plural(
              "mobile.admin.groups.removeMessage",
              g.memberCount,
              {
                one: "Nobody can open the group, and its chat becomes read-only. Its {count} member is told it's gone; the creator also gets your reason. Nothing is deleted: you can restore it later.",
                other: "Nobody can open the group, and its chat becomes read-only. Its {count} members are told it's gone; the creator also gets your reason. Nothing is deleted: you can restore it later.",
              },
            ),
            confirmText: t.msg(GROUP_DECISION.remove),
            placeholder: t("mobile.admin.groups.reasonPlaceholder", "Reason (at least {min} characters)", { min: t.number(MIN_GROUP_REASON) }),
            tooShort,
          });
    if (reason === null) return;
    decide.mutate({ action, reason });
  };

  const decisionButton = (action: AC.AdminGroupDecision) => {
    const look: Pick<ButtonProps, "icon" | "variant" | "color" | "textColor"> =
      action === "approve"
        ? { icon: "check", color: statusColors.success }
        : action === "restore"
          ? { icon: "restore", color: statusColors.success }
          : action === "reject"
            ? { icon: "undo", variant: "tonal", color: a.color, textColor: a.text }
            : { icon: "remove-circle-outline", variant: "danger" };
    return (
      <Button
        key={action}
        size="sm"
        title={t.msg(GROUP_DECISION[action])}
        {...look}
        disabled={busy}
        loading={busy && decide.variables?.action === action}
        onPress={() => void run(action)}
      />
    );
  };

  const memberButton = (userId: string, label: string) =>
    canSeeMember ? (
      <Button
        title={t("mobile.admin.groups.openMember", "Member page")}
        icon="open-in-new"
        size="sm"
        variant="ghost"
        color={a.text}
        onPress={() => router.push({ pathname: "/admin/users/[id]", params: { id: userId } })}
        accessibilityLabel={t("mobile.admin.groups.openMemberA11y", "Open {name}'s member page", { name: label })}
      />
    ) : null;

  const facts: Array<[string, string]> = info
    ? [
        ...(info.country ? ([[t("mobile.admin.groups.factCountry", "Country"), info.country.name]] as Array<[string, string]>) : []),
        [t("mobile.admin.groups.factPetitions", "Petitions posted"), t.number(info.petitions)],
        [t("mobile.admin.groups.factBacked", "Backed by the group"), t.number(info.backedPetitions)],
        [t("mobile.admin.groups.factMissions", "Missions"), t.number(info.missions)],
        [t("mobile.admin.groups.factRemovedMembers", "Members removed by the group"), t.number(info.removedMembers)],
        [t("mobile.admin.groups.factOtherGroups", "Other groups by the creator"), t.number(info.otherGroupsByCreator)],
      ]
    : [];

  return (
    <Page
      area="admin"
      title={t("mobile.admin.groups.detailTitle", "Group")}
      subtitle={`${g.creatorNameSnapshot} · ${timeAgo(g.createdAt)}`}
      refreshing={row.isRefetching || detail.isRefetching}
      onRefresh={() => [row, detail, categories].forEach((x) => void x.refetch())}
    >
      <Card color={st.color} tinted>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <StatusPill label={t.msg(st.label)} color={st.color} />
          {g.category ? (
            <StatusPill emoji={g.category.emoji} label={g.category.name} color={a.color} />
          ) : (
            <StatusPill label={t("mobile.admin.groups.noCategory", "No category")} color={statusColors.warning} />
          )}
        </View>
        <AppText variant="cardTitle" selectable>
          {g.name}
        </AppText>
        {g.tagline ? (
          <AppText tone="muted" selectable>
            {g.tagline}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted">
          {[
            t("mobile.admin.groups.createdOn", "Created {date}", { date: t.date(g.createdAt, { dateStyle: "medium", timeStyle: "short" }) }),
            t.plural("mobile.admin.groups.memberCount", g.memberCount, { one: "{count} member", other: "{count} members" }),
          ].join(" · ")}
        </AppText>
        {(g.status === "REJECTED" || g.status === "REMOVED") && g.rejectionReason ? (
          <View style={{ gap: spacing.xxs }}>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.groups.reasonLabel", "Reason the creator was given")}
            </AppText>
            <AppText selectable>{g.rejectionReason}</AppText>
          </View>
        ) : null}
        {g.reviewedAt ? (
          <AppText variant="caption" tone="muted">
            {info?.reviewedBy
              ? t("mobile.admin.groups.reviewedBy", "Last decided by {name} · {date}", {
                  name: info.reviewedBy,
                  date: t.date(g.reviewedAt, { dateStyle: "medium", timeStyle: "short" }),
                })
              : t("mobile.admin.groups.reviewed", "Last decided {date}", { date: t.date(g.reviewedAt, { dateStyle: "medium", timeStyle: "short" }) })}
          </AppText>
        ) : null}
        {canPick ? (
          <SelectField
            label={t("mobile.admin.groups.categoryLabel", "Category")}
            value={categoryId}
            options={choices.map((c) => ({ value: c.id, label: c.name, emoji: c.emoji ?? undefined }))}
            onChange={(v) => setPicked(v)}
            placeholder={t("mobile.admin.groups.noCategory", "No category")}
            hint={t("mobile.admin.groups.categoryHint", "The creator's pick. Change it on approval if it fits another one better: it decides where the group is browsed.")}
            disabled={busy || !categories.data}
          />
        ) : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>{GROUP_DECISIONS[g.status].map(decisionButton)}</View>
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.groups.aboutTitle", "What it's for")}</AppText>
        {detail.isPending ? (
          <LoadingView />
        ) : !info ? (
          <ErrorView error={detail.error} onRetry={() => detail.refetch()} />
        ) : (
          <>
            {info.coverUrl ? (
              <Image
                source={mediaUrl(info.coverUrl)}
                style={{ width: "100%", aspectRatio: 16 / 9, maxHeight: 320, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}
                contentFit="cover"
                accessibilityLabel={t("mobile.admin.groups.coverA11y", "Group cover")}
              />
            ) : null}
            {/* Plain text: exactly what was typed. */}
            <AppText selectable>{info.about}</AppText>
          </>
        )}
      </Card>

      <Card>
        <AppText variant="cardTitle">{t("mobile.admin.groups.teamTitle", "Runs it")}</AppText>
        {!info?.team.length && g.creatorUserId ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
            <Icon name="person-outline" size={18} color={a.text} />
            <AppText variant="label" style={{ flex: 1, minWidth: 120 }}>
              {g.creatorNameSnapshot}
            </AppText>
            {memberButton(g.creatorUserId, g.creatorNameSnapshot)}
          </View>
        ) : null}
        {!g.creatorUserId && !info?.team.length ? (
          <AppText tone="muted">{t("mobile.admin.groups.creatorGone", "{name} (the account is gone)", { name: g.creatorNameSnapshot })}</AppText>
        ) : null}
        {(info?.team ?? []).map((m) => (
          <View
            key={m.id}
            style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft }}
          >
            <Icon name="person-outline" size={18} color={a.text} />
            <View style={{ flex: 1, minWidth: 120, gap: spacing.xxs }}>
              <AppText variant="label">{m.name}</AppText>
              <AppText variant="caption" tone="muted">
                {t.msg(GROUP_ROLE[m.role])}
              </AppText>
            </View>
            {memberButton(m.id, m.name)}
          </View>
        ))}
      </Card>

      {info ? (
        <Card>
          <AppText variant="cardTitle">{t("mobile.admin.groups.factsTitle", "In the group")}</AppText>
          {facts.map(([k, v]) => (
            <View key={k} style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md, paddingTop: spacing.xs, borderTopWidth: 1, borderTopColor: colors.borderSoft }}>
              <AppText tone="muted" style={{ flex: 1 }}>
                {k}
              </AppText>
              <AppText variant="label" style={{ fontVariant: ["tabular-nums"], flexShrink: 1, textAlign: "right" }}>
                {v}
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}
    </Page>
  );
}
