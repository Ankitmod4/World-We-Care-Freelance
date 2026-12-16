/**
 * Announcements: write one title and message and send it to every member or
 * to one audience, as an ANNOUNCEMENT notification (in-app list, and push for
 * members who keep the Announcements switch on). Needs members.announce.
 * Contract: NotificationSettings in @/types/api-types.
 */
import { useState } from "react";
import { View } from "react-native";
import { adminKey, announcementsAdmin, readableDateTime, useAdminMutation, useAdminQuery } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useArea, useTheme } from "@/theme";
import { AppText, Card, Chip, EmptyState, ErrorView, GradientButton, GroupHeading, LoadingView, Pager, PageList, StatusPill, TextField } from "@/ui";
import type { NotificationSettings as N } from "@/types/api-types";

const AUDIENCES: readonly N.Audience[] = ["ALL", "TEACHERS", "RESPONDERS", "ORGANIZATIONS", "PARENTS", "STUDENTS"];

const AUDIENCE_LABEL: Record<N.Audience, Msg> = {
  ALL: msg("mobile.admin.announce.audienceAll", "All members"),
  TEACHERS: msg("mobile.admin.announce.audienceTeachers", "Teachers"),
  RESPONDERS: msg("mobile.admin.announce.audienceResponders", "First responders"),
  ORGANIZATIONS: msg("mobile.admin.announce.audienceOrganizations", "Organisations"),
  PARENTS: msg("mobile.admin.announce.audienceParents", "Parents"),
  STUDENTS: msg("mobile.admin.announce.audienceStudents", "Students"),
};

const TITLE_MAX = 120;
const BODY_MAX = 1000;
const MIN = 3;

/** The server takes a site path ("/events") or an https link. */
function linkOk(v: string): boolean {
  if (v.startsWith("/")) return !v.startsWith("//");
  return /^https:\/\/[^\s/]+\.[^\s]+/i.test(v);
}

export default function AdminAnnouncements() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const [page, setPage] = useState(1);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [audience, setAudience] = useState<N.Audience>("ALL");
  const [tried, setTried] = useState(false);

  const key = adminKey("announcements");
  const list = useAdminQuery(adminKey("announcements", page), () => announcementsAdmin.list(page));
  const d = list.data;
  const reach = d?.audiences[audience];

  const send = useAdminMutation(announcementsAdmin.send, {
    success: (r) => t.plural("mobile.admin.announce.sent", r.recipients, { one: "Sent to {count} member.", other: "Sent to {count} members." }),
    invalidate: [key],
    onSuccess: () => {
      setTitle("");
      setBody("");
      setLink("");
      setTried(false);
      setPage(1);
    },
  });

  const cleanTitle = title.trim();
  const cleanBody = body.trim();
  const cleanLink = link.trim();
  const titleError = tried && (cleanTitle.length < MIN || cleanTitle.length > TITLE_MAX) ? t("mobile.admin.announce.titleError", "Between 3 and 120 characters.") : undefined;
  const bodyError = tried && (cleanBody.length < MIN || cleanBody.length > BODY_MAX) ? t("mobile.admin.announce.bodyError", "Between 3 and 1,000 characters.") : undefined;
  const linkError = tried && cleanLink && !linkOk(cleanLink) ? t("mobile.admin.announce.linkError", "Use a site path like /events, or a full https:// link.") : undefined;

  const submit = async () => {
    setTried(true);
    const valid = cleanTitle.length >= MIN && cleanTitle.length <= TITLE_MAX && cleanBody.length >= MIN && cleanBody.length <= BODY_MAX && (!cleanLink || linkOk(cleanLink));
    if (!valid || send.isPending) return;
    const ok = await confirmAction({
      title:
        reach !== undefined
          ? t.plural("mobile.admin.announce.confirmTitle", reach, { one: "Send to {count} member?", other: "Send to {count} members?" })
          : t("mobile.admin.announce.confirmTitleUnknown", "Send this announcement?"),
      message: t("mobile.admin.announce.confirmMessage", "“{title}” goes to {audience} straight away. It can't be taken back.", { title: cleanTitle, audience: t.msg(AUDIENCE_LABEL[audience]) }),
      confirmText: t("mobile.admin.announce.confirmSend", "Send"),
    });
    if (ok) send.mutate({ title: cleanTitle, body: cleanBody, audience, actionUrl: cleanLink || null });
  };

  const pageCount = d ? Math.max(1, Math.ceil(d.total / Math.max(1, d.perPage))) : 1;

  return (
    <PageList
      area="admin"
      title={t("mobile.admin.announce.title", "Announcements")}
      subtitle={t("mobile.admin.announce.subtitle", "Tell members something, all at once")}
      intro={
        <View style={{ gap: spacing.lg }}>
          <Card padding={spacing.lg}>
            <AppText variant="cardTitle">{t("mobile.admin.announce.composeTitle", "New announcement")}</AppText>
            <AppText variant="caption" tone="muted">
              {t("mobile.admin.announce.composeHintEmail", "Lands in each member's notifications, as a push for those who keep announcements on, and by email for those who allow it.")}
            </AppText>
            <TextField
              label={t("mobile.admin.announce.fieldTitle", "Title")}
              value={title}
              onChangeText={setTitle}
              maxLength={TITLE_MAX}
              error={titleError}
              hint={t("mobile.admin.announce.counter", "{used} / {max}", { used: t.number(title.length), max: t.number(TITLE_MAX) })}
            />
            <TextField
              label={t("mobile.admin.announce.fieldBody", "Message")}
              value={body}
              onChangeText={setBody}
              multiline
              maxLength={BODY_MAX}
              error={bodyError}
              hint={t("mobile.admin.announce.counter", "{used} / {max}", { used: t.number(body.length), max: t.number(BODY_MAX) })}
            />
            <TextField
              label={t("mobile.admin.announce.fieldLink", "Link (optional)")}
              value={link}
              onChangeText={setLink}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              placeholder="/events"
              error={linkError}
              hint={t("mobile.admin.announce.linkHint", "Where tapping it goes: a site path like /events, or an https:// link.")}
            />
            <View style={{ gap: spacing.sm }}>
              <AppText variant="label">{t("mobile.admin.announce.audience", "Who gets it")}</AppText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="radiogroup">
                {AUDIENCES.map((au) => (
                  <Chip
                    key={au}
                    label={t.msg(AUDIENCE_LABEL[au])}
                    count={d?.audiences[au]}
                    color={a.color}
                    activeColor={a.strong}
                    textColor={a.text}
                    active={audience === au}
                    onPress={() => setAudience(au)}
                    accessibilityLabel={
                      d
                        ? t.plural("mobile.admin.announce.audienceA11y", d.audiences[au], { one: "{audience}, {count} member", other: "{audience}, {count} members" }, { audience: t.msg(AUDIENCE_LABEL[au]) })
                        : t.msg(AUDIENCE_LABEL[au])
                    }
                  />
                ))}
              </View>
              {reach === 0 ? (
                <AppText variant="caption" tone="danger">
                  {t("mobile.admin.announce.nobody", "Nobody is in this audience yet.")}
                </AppText>
              ) : null}
            </View>
            <GradientButton
              title={
                reach !== undefined
                  ? t.plural("mobile.admin.announce.sendCount", reach, { one: "Send to {count} member", other: "Send to {count} members" })
                  : t("mobile.admin.announce.send", "Send announcement")
              }
              loadingTitle={t("mobile.admin.announce.sending", "Sending…")}
              loading={send.isPending}
              disabled={reach === 0 || !cleanTitle || !cleanBody}
              gradient={[a.strong, a.deep]}
              onPress={() => void submit()}
            />
          </Card>
          <GroupHeading label={t("mobile.admin.announce.history", "Sent")} count={d?.total} />
        </View>
      }
      data={d?.items ?? []}
      keyExtractor={(x) => x.id}
      renderItem={({ item }) => (
        <Card color={a.color} accessibilityLabel={`${item.title}. ${item.body}`}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.xs }}>
            <StatusPill label={t.msg(AUDIENCE_LABEL[item.audience] ?? AUDIENCE_LABEL.ALL)} color={a.color} />
            <AppText variant="caption" tone="muted">
              {t.plural("mobile.admin.announce.recipients", item.recipientCount, { one: "{count} member", other: "{count} members" })}
            </AppText>
          </View>
          <AppText variant="label">{item.title}</AppText>
          <AppText tone="muted" numberOfLines={4}>
            {item.body}
          </AppText>
          {item.actionUrl ? (
            <AppText variant="caption" tone="muted" numberOfLines={1}>
              {t("mobile.admin.announce.linksTo", "Opens {link}", { link: item.actionUrl })}
            </AppText>
          ) : null}
          <AppText variant="caption" tone="muted">
            {t("mobile.admin.announce.sentBy", "{name} · {when}", { name: item.sentByName, when: readableDateTime(item.createdAt) })}
          </AppText>
        </Card>
      )}
      ItemSeparatorComponent={() => <View style={{ height: spacing.sm }} />}
      ListEmptyComponent={
        list.isPending ? (
          <LoadingView />
        ) : list.isError ? (
          <ErrorView error={list.error} onRetry={() => void list.refetch()} />
        ) : (
          <EmptyState
            emoji="📢"
            title={t("mobile.admin.announce.emptyTitle", "No announcements yet")}
            message={t("mobile.admin.announce.emptyMessage", "What you send shows up here, with how many members it reached.")}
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
