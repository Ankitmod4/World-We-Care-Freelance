/**
 * Every report that isn't about a feed post or a place
 * (GET /api/admin/comment-reports, PATCH /api/admin/comment-reports/[id]).
 * Same look and flow as the feed report queue (admin/reports.tsx).
 */
import { useState } from "react";
import { ScrollView, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { AdminPhotos, adminKey, adminRouteFor, commentReportsAdmin, humanize, statusColor, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { openWebPath } from "@/lib/utils/web-path";
import { timeAgo } from "@/lib/utils/time-ago";
import { useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, Icon, LoadingView, Pager, PageList, promptText, SegmentedControl, SelectField, StatusPill } from "@/ui";
import type { AdminCore } from "@/types/api-types";

type Status = AdminCore.AdminCommentReportStatus;
type Kind = AdminCore.AdminCommentReportKind;
type Report = AdminCore.AdminCommentReport;
type Outcome = "remove" | "resolve" | "dismiss";

const KINDS: readonly { value: Kind; label: Msg; emoji: string }[] = [
  { value: "MEMBER", label: msg("mobile.admin.commentReports.kindMember", "Members"), emoji: "👤" },
  { value: "DIRECT_MESSAGE", label: msg("mobile.admin.commentReports.kindMessage", "Private messages"), emoji: "✉️" },
  { value: "CHAT_MESSAGE", label: msg("mobile.admin.commentReports.kindChat", "Chat rooms"), emoji: "💬" },
  { value: "ARTICLE_COMMENT", label: msg("mobile.admin.commentReports.kindArticle", "Article comments"), emoji: "📄" },
  { value: "CLIP_COMMENT", label: msg("mobile.admin.commentReports.kindClip", "Library comments"), emoji: "🎬" },
  { value: "GRATITUDE_COMMENT", label: msg("mobile.admin.commentReports.kindGratitude", "Gratitude comments"), emoji: "💛" },
  { value: "GRATITUDE_POST", label: msg("mobile.admin.commentReports.kindGratitudePost", "Gratitude posts"), emoji: "💛" },
  { value: "EVENT", label: msg("mobile.admin.commentReports.kindEvent", "Events"), emoji: "📅" },
  { value: "PETITION", label: msg("mobile.admin.commentReports.kindPetition", "Petitions"), emoji: "📜" },
  { value: "CAMPAIGN", label: msg("mobile.admin.commentReports.kindCampaign", "Campaigns"), emoji: "📣" },
  { value: "TOWN_HERO", label: msg("mobile.admin.commentReports.kindHero", "Town heroes"), emoji: "🦸" },
  { value: "LIVE_STREAM", label: msg("mobile.admin.commentReports.kindLive", "Live streams"), emoji: "📡" },
  { value: "LIVE_COMMENT", label: msg("mobile.admin.commentReports.kindLiveComment", "Live chat"), emoji: "💬" },
  { value: "CLASS_MESSAGE", label: msg("mobile.admin.commentReports.kindClassMessage", "Class chat"), emoji: "🎓" },
  { value: "GROUP", label: msg("mobile.admin.commentReports.kindGroup", "Groups"), emoji: "👥" },
];

/** Where "Open" goes: the admin page that manages it, or else its own page. */
function openTarget(r: Report) {
  const admin = adminRouteFor(r.adminUrl);
  if (admin) return router.push(admin);
  if (r.url) return openWebPath(r.url);
  const tg = r.target;
  if (!tg) return;
  if (tg.kind === "ARTICLE_COMMENT" && tg.articleSlug) router.push({ pathname: "/articles/[slug]", params: { slug: tg.articleSlug } });
  else if (tg.kind === "CLIP_COMMENT" && tg.clipId && tg.themeSlug) router.push({ pathname: "/library/clip/[id]", params: { id: tg.clipId, theme: tg.themeSlug } });
  else if (tg.kind === "GRATITUDE_COMMENT" && tg.entryId) router.push({ pathname: "/gratitude/[id]", params: { id: tg.entryId } });
}

export default function CommentReports() {
  const { colors, spacing } = useTheme();
  const sc = useStatusColors();
  const t = useT();
  const a = useArea("danger");
  // Without the community team's permission, only their own team's kinds:
  // broadcasts, class chat, groups (the server enforces it: reportKindsFor).
  const everything = useAdminCan("posts");
  const live = useAdminCan("liveReports");
  const classes = useAdminCan("classReports");
  const groups = useAdminCan("groupReports");
  const kinds = everything
    ? KINDS
    : KINDS.filter((k) => (live && (k.value === "LIVE_STREAM" || k.value === "LIVE_COMMENT")) || (classes && k.value === "CLASS_MESSAGE") || (groups && k.value === "GROUP"));
  const wanted = useLocalSearchParams<{ kind?: string }>().kind;
  const [status, setStatus] = useState<Status>("OPEN");
  const [kind, setKind] = useState<Kind | null>(kinds.some((k) => k.value === wanted) ? (wanted as Kind) : null);
  const [page, setPage] = useState(1);
  const list = useAdminQuery(adminKey("comment-reports", status, kind ?? "all", page), () =>
    commentReportsAdmin.list({ status, kind: kind ?? undefined, page, perPage: 20 }),
  );
  const act = useAdminMutation(({ id, b }: { id: string; b: AdminCore.AdminCommentReportActionRequest }) => commentReportsAdmin.act(id, b), {
    success: (r) =>
      r.commentRemoved
        ? t("mobile.admin.commentReports.removedDone", "Removed, and the report is resolved")
        : r.status === "DISMISSED"
          ? t("mobile.admin.commentReports.dismissedToast", "Report dismissed")
          : t("mobile.admin.commentReports.resolvedToast", "Report resolved"),
    invalidate: [["admin", "comment-reports"], ["admin", "dashboard"], ["admin", "article-comments"], ["admin", "clip-comments"]],
  });
  const d = list.data;
  const counts = d?.counts;

  const kindLabel = (k: Kind) => {
    const found = KINDS.find((x) => x.value === k);
    return found ? t.msg(found.label) : humanize(k);
  };

  const handle = async (r: Report, outcome: Outcome) => {
    const note = await promptText({
      title:
        outcome === "remove"
          ? t("mobile.admin.commentReports.removeAsk", "Remove it and resolve?")
          : outcome === "resolve"
            ? t("mobile.admin.commentReports.resolveAsk", "Resolve and leave it up?")
            : t("mobile.admin.commentReports.dismissTitle", "Dismiss this report?"),
      message:
        outcome === "remove" && r.kind === "GRATITUDE_COMMENT"
          ? t("mobile.admin.commentReports.removeGratitudeMessage", "Gratitude comments are deleted, with their replies. Note for the team (optional); the reporter isn't notified.")
          : outcome === "remove" && r.kind === "MEMBER"
            ? t("mobile.admin.commentReports.removeMemberMessage", "This clears their bio, location and photos. To ban them, open their page instead.")
            : t("mobile.admin.commentReports.noteMessage", "Note for the team (optional). The reporter isn't notified."),
      confirmText:
        outcome === "remove"
          ? t("mobile.admin.commentReports.remove", "Remove")
          : outcome === "resolve"
            ? t("mobile.admin.commentReports.resolve", "Resolve")
            : t("mobile.admin.commentReports.dismiss", "Dismiss"),
      destructive: outcome === "remove",
      multiline: true,
      maxLength: 2000,
    });
    if (note === null) return;
    act.mutate({
      id: r.id,
      b: {
        action: outcome === "dismiss" ? "dismiss" : "resolve",
        ...(outcome === "remove" ? { removeComment: true } : {}),
        ...(note.trim() ? { resolution: note.trim() } : {}),
      },
    });
  };

  const statusLabel = (s: Status, label: string) => (counts ? t("mobile.admin.commentReports.filterWithCount", "{label} · {count}", { label, count: t.number(counts[s]) }) : label);

  return (
    <PageList
      area="danger"
      title={t("mobile.admin.commentReports.heading", "Other reports")}
      subtitle={
        d
          ? status === "OPEN"
            ? t.plural("mobile.admin.commentReports.countOpen", d.total, { one: "{count} open report", other: "{count} open reports" })
            : status === "RESOLVED"
              ? t.plural("mobile.admin.commentReports.countResolved", d.total, { one: "{count} resolved report", other: "{count} resolved reports" })
              : t.plural("mobile.admin.commentReports.countDismissed", d.total, { one: "{count} dismissed report", other: "{count} dismissed reports" })
          : t("mobile.admin.commentReports.about", "Members, messages, comments and more")
      }
      controls={
        <View style={{ gap: spacing.sm }}>
          <SegmentedControl<Status>
            options={[
              { value: "OPEN", label: statusLabel("OPEN", t("mobile.admin.commentReports.filterOpen", "Open")) },
              { value: "RESOLVED", label: statusLabel("RESOLVED", t("mobile.admin.commentReports.filterResolved", "Resolved")) },
              { value: "DISMISSED", label: statusLabel("DISMISSED", t("mobile.admin.commentReports.filterDismissed", "Dismissed")) },
            ]}
            value={status}
            onChange={(v) => {
              setStatus(v);
              setPage(1);
            }}
            color={sc.fill.danger}
          />
          <SelectField
            label={t("mobile.admin.commentReports.kindFilter", "What was reported")}
            value={kind ?? ""}
            options={[
              { value: "", label: everything ? t("mobile.admin.commentReports.kindAll", "All") : live && !classes && !groups ? t("mobile.admin.commentReports.kindAllLive", "Broadcasts and live chat") : t("mobile.admin.commentReports.kindAllYours", "All you can see") },
              ...kinds.map((k) => ({ value: k.value, label: t.msg(k.label), emoji: k.emoji })),
            ]}
            onChange={(v) => {
              setKind((v || null) as Kind | null);
              setPage(1);
            }}
          />
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(r) => r.id}
      renderItem={({ item: r }) => {
        const urgent = r.reason === "SELF_HARM" && r.status === "OPEN";
        const c = r.comment;
        const canOpen = !!(r.target?.articleSlug || r.target?.clipId || r.target?.entryId || r.url || adminRouteFor(r.adminUrl));
        const author = c ? (c.isAnonymous ? t("mobile.admin.commentReports.anonymousAuthor", "{name} (anonymous)", { name: c.authorName }) : c.authorName) : null;
        return (
          <Card color={urgent ? sc.fill.danger : undefined} tinted={urgent}>
            {urgent ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                <Icon name="sos" size={18} color={sc.text.danger} />
                <AppText variant="label" style={{ color: sc.text.danger }}>
                  {t("mobile.admin.commentReports.selfHarmWarning", "Possible self-harm — check on this first")}
                </AppText>
              </View>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs, alignItems: "center" }}>
              <StatusPill label={humanize(r.reason)} color={sc.fill.danger} />
              <StatusPill label={kindLabel(r.kind)} color={a.second} />
              <StatusPill label={humanize(r.status)} color={statusColor(r.status)} />
              <AppText variant="caption" tone="muted">
                {r.reporterName
                  ? t("mobile.admin.commentReports.reportedBy", "{ago} · by {name}", { ago: timeAgo(r.createdAt), name: r.reporterName })
                  : t("mobile.admin.commentReports.reportedByMember", "{ago} · by a member", { ago: timeAgo(r.createdAt) })}
              </AppText>
            </View>
            {r.target?.title ? (
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.commentReports.onTarget", "On: {title}", { title: r.target.title })}
              </AppText>
            ) : null}
            {c ? (
              <>
                <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
                  <AppText variant="caption" tone="muted">
                    {r.kind === "MEMBER" ? t("mobile.admin.commentReports.profileCopy", "Their profile when reported:") : t("mobile.admin.commentReports.authorWrote", "{name} wrote:", { name: author ?? "" })}
                  </AppText>
                  {c.status === "REMOVED" ? <StatusPill label={humanize(c.status)} color={statusColor(c.status)} /> : null}
                </View>
                <ScrollView nestedScrollEnabled style={{ maxHeight: 260, borderLeftWidth: 3, borderLeftColor: a.color, paddingLeft: spacing.sm }}>
                  <AppText>{c.body}</AppText>
                </ScrollView>
                {c.photos?.length ? <AdminPhotos urls={c.photos} dimmed={c.status === "REMOVED"} /> : null}
              </>
            ) : (
              <AppText tone="muted" style={{ fontStyle: "italic" }}>
                {t("mobile.admin.commentReports.commentGone", "It no longer exists.")}
              </AppText>
            )}
            {r.notes ? <AppText tone="muted">{t("mobile.admin.commentReports.reporterNote", "Reporter: “{note}”", { note: r.notes })}</AppText> : null}
            {r.status !== "OPEN" && r.resolution ? (
              <AppText variant="caption" tone="muted">
                {r.resolvedByName
                  ? t("mobile.admin.commentReports.resolution", "{name}: {resolution}", { name: r.resolvedByName, resolution: r.resolution })
                  : t("mobile.admin.commentReports.resolutionByAdmin", "An admin: {resolution}", { resolution: r.resolution })}
              </AppText>
            ) : r.status !== "OPEN" && r.resolvedByName && r.resolvedAt ? (
              <AppText variant="caption" tone="muted">
                {t("mobile.admin.commentReports.closedBy", "Closed by {name} {ago}", { name: r.resolvedByName, ago: timeAgo(r.resolvedAt) })}
              </AppText>
            ) : null}
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, borderTopWidth: 1, borderTopColor: colors.borderSoft, paddingTop: spacing.sm }}>
              {canOpen ? (
                <Button
                  title={t("mobile.admin.commentReports.open", "Open")}
                  icon="open-in-new"
                  variant="ghost"
                  size="sm"
                  color={a.text}
                  onPress={() => openTarget(r)}
                  accessibilityLabel={t("mobile.admin.commentReports.openA11y", "Open where it was posted")}
                />
              ) : null}
              {r.status === "OPEN" ? (
                <>
                  {r.canRemove ? (
                    <Button
                      title={
                        r.kind === "MEMBER"
                          ? t("mobile.admin.commentReports.clearProfile", "Clear profile & resolve")
                          : r.kind === "CLASS_MESSAGE"
                            ? t("mobile.admin.commentReports.hideIt", "Hide message & resolve")
                            : t("mobile.admin.commentReports.removeIt", "Remove & resolve")
                      }
                      icon="remove-circle-outline"
                      variant="danger"
                      size="sm"
                      disabled={act.isPending}
                      onPress={() => void handle(r, "remove")}
                    />
                  ) : null}
                  <Button
                    title={t("mobile.admin.commentReports.resolve", "Resolve")}
                    icon="check"
                    variant="tonal"
                    size="sm"
                    color={sc.fill.success}
                    textColor={sc.text.success}
                    disabled={act.isPending}
                    onPress={() => void handle(r, "resolve")}
                    accessibilityLabel={t("mobile.admin.commentReports.resolveA11y", "Resolve and leave it up")}
                  />
                  <Button
                    title={t("mobile.admin.commentReports.dismiss", "Dismiss")}
                    icon="close"
                    variant="ghost"
                    size="sm"
                    color={colors.textMuted}
                    disabled={act.isPending}
                    onPress={() => void handle(r, "dismiss")}
                  />
                </>
              ) : null}
            </View>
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
            emoji="🕊️"
            title={status === "OPEN" ? t("mobile.admin.commentReports.emptyOpen", "No open reports") : t("mobile.admin.commentReports.emptyOther", "Nothing here")}
            message={t("mobile.admin.commentReports.emptyMessage", "When members report somebody, a message, a comment or an event, it shows up here.")}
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
