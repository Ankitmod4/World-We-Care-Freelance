/**
 * One help request (Rescue) or incident report (First Responders):
 * GET /api/user/cavalry/requests/[id] → { item } (404 when missing, taken down or blocked).
 *
 * Top to bottom: the emergency card (incidents), the request (kind, urgency,
 * status, title, author, description, photo, place, linked broadcast), the
 * author's actions (edit, change status with a note), volunteers / responders
 * (the author accepts or declines offers; everyone else sees the accepted
 * ones and can offer, or reads why they can't), and the updates timeline.
 * Which buttons show comes from `item.me`; the server decides, not the app.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { Image } from "expo-image";
import * as WebBrowser from "expo-web-browser";
import {
  AID_STATUS,
  AID_STATUS_CHOICES,
  acceptCavalryPolicy,
  needsCavalryPolicy,
  AidReportSheet,
  CavalryNotice,
  EmergencyCard,
  REQUEST_SECTION,
  UPDATE_ROLE,
  URGENCY,
  VOLUNTEER_STATUS,
  AID_LIMITS,
  cavalryApi,
  cavalryKeys,
  editAidRequest,
  kindMeta,
  placeLabel,
  useAidAddUpdate,
  useAidDecide,
  useAidRemoveUpdate,
  useAidRequest,
  useAidStatus,
  useAidVolunteer,
  useAidWithdraw,
} from "@/features/cavalry";
import { AidGifts } from "@/features/cavalry/components/AidGifts";
import { OwnContentWarningButton } from "@/features/content";
import { ActionSheet } from "@/features/feed/components/ActionSheet";
import { LivePill } from "@/features/live";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { mediaUrl } from "@/lib/utils/media";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, EmptyState, Emoji, ErrorView, GroupHeading, Icon, IconButton, LoadingView, Page, SensitiveBadge, SensitiveGate, StatusPill, TextField, promptText, toast, useCardLook } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/cavalry/requests" as Href));

const openProfile = (id: string) => router.push({ pathname: "/u/[id]", params: { id } });
const openDm = (userId: string, name: string) => router.push({ pathname: "/messages/[userId]", params: { userId, name } });

/** Responder / organisation badge next to a name (teachers don't count here). */
function VerifiedMark({ kinds }: { kinds: string[] }) {
  const { gold } = useTheme();
  if (!kinds.includes("RESPONDER") && !kinds.includes("ORGANIZATION")) return null;
  return <Icon name="verified" size={15} color={gold} />;
}

export default function AidRequestScreen() {
  const { id = "" } = useLocalSearchParams<{ id: string }>();
  const t = useT();
  const q = useAidRequest(id);
  const [reporting, setReporting] = useState(false);

  if (!q.data) {
    const missing = !id || (isApiError(q.error) && q.error.status === 404);
    return (
      <Page area="live" title={t("mobile.cavalry.req.detailTitle", "Request")} back>
        {missing ? (
          <EmptyState
            emoji="🍃"
            title={t("mobile.cavalry.req.missingTitle", "This isn't here")}
            message={t("mobile.cavalry.req.missingMessage", "It may have been taken down, or it's still waiting for a moderator.")}
            actionLabel={t("mobile.cavalry.req.back", "Go back")}
            onAction={goBack}
          />
        ) : q.isPending ? (
          <LoadingView />
        ) : (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        )}
      </Page>
    );
  }

  const item = q.data;
  const words = REQUEST_SECTION[item.section];
  const incident = item.section === "FIRST_RESPONDERS";

  return (
    <Page
      area="live"
      title={t.msg(words.detailTitle)}
      back
      right={
        item.me.canReport && !item.me.reported ? (
          <IconButton icon="outlined-flag" label={t("mobile.cavalry.req.report", "Report this")} tone="glass" onPress={() => setReporting(true)} />
        ) : undefined
      }
      refreshing={q.isRefetching}
      onRefresh={() => void q.refetch()}
    >
      {incident ? <EmergencyCard emergency={item.emergency} /> : null}
      <StatusBanner item={item} />
      <RequestCard item={item} />
      <AuthorActions item={item} />
      <AidGifts item={item} />
      <Volunteers item={item} />
      <Updates item={item} />
      {item.me.reported ? (
        <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.cavalry.req.youReported", "You reported this. Our moderators will take a look.")}
        </AppText>
      ) : null}
      {item.me.canReport ? (
        <AidReportSheet
          visible={reporting}
          title={t("mobile.cavalry.req.reportTitle", "Report this request")}
          onClose={() => setReporting(false)}
          onSubmit={(b) => cavalryApi.report(item.id, b)}
          onReported={() => void q.refetch()}
        />
      ) : null}
    </Page>
  );
}

/** Your own request while it waits for a moderator, or after it came down. */
function StatusBanner({ item }: { item: Cv.AidRequestDetail }) {
  const t = useT();
  if (!item.isOwn) return null;
  if (item.status === "PENDING") {
    return (
      <CavalryNotice tone="warning" icon="hourglass-empty" title={t("mobile.cavalry.req.pendingTitle", "Waiting for a quick check")}>
        {item.heldReason === "WORDS"
          ? t("mobile.cavalry.req.pendingWords", "It has a word from our filter list, so a moderator will look at it before it goes up. Only you can see it until then. You can edit it meanwhile.")
          : t("mobile.cavalry.req.pendingReview", "A moderator will look at it before it goes up. Only you can see it until then.")}
      </CavalryNotice>
    );
  }
  if (item.status === "REMOVED") {
    return (
      <CavalryNotice tone="danger" icon="remove-circle-outline" title={t("mobile.cavalry.req.removedTitle", "Taken down by a moderator")}>
        {t("mobile.cavalry.req.removedMessage", "It's no longer visible to others. Only you can see it.")}
      </CavalryNotice>
    );
  }
  return null;
}

/** Kind, urgency and status; title; author; description; photo; place; linked broadcast. */
function RequestCard({ item }: { item: Cv.AidRequestDetail }) {
  const { colors, spacing, radius, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const kind = kindMeta(item.section, item.kind);
  const urgency = URGENCY[item.urgency];
  const status = AID_STATUS[item.status];
  const photo = mediaUrl(item.photoUrl);
  const place = placeLabel(item, t.locale);
  const hasCoords = item.lat !== null && item.lng !== null;
  const author = item.author;
  const stream = item.liveStream;
  const doneAt = item.status === "RESOLVED" ? item.resolvedAt : item.status === "CLOSED" ? item.closedAt : null;

  const openMap = () => {
    if (!hasCoords) return;
    void WebBrowser.openBrowserAsync(`https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lng}#map=13/${item.lat}/${item.lng}`);
  };

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md - 2 }]}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm + 2, rowGap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Emoji size={18} color={gold}>
            {kind.emoji}
          </Emoji>
          <AppText style={{ color: gold, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }}>{t.msg(kind.label)}</AppText>
        </View>
        <StatusPill label={t("mobile.cavalry.req.urgencyPill", "{urgency} urgency", { urgency: t.msg(urgency.label) })} color={urgency.color} />
        <StatusPill label={t.msg(status.label)} color={status.color} />
        <SensitiveBadge sensitive={item.sensitive} />
      </View>

      <AppText accessibilityRole="header" style={{ fontSize: 20, lineHeight: 26, fontWeight: "700" }} selectable>
        {item.title}
      </AppText>

      <Pressable
        onPress={author ? () => openProfile(author.id) : undefined}
        disabled={!author}
        accessibilityRole={author ? "link" : "text"}
        accessibilityLabel={author ? t("mobile.cavalry.req.openProfile", "Open {name}'s profile", { name: item.authorName }) : item.authorName}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.sm, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar uri={author?.avatarUrl} name={item.authorName} size={32} />
        <View style={{ flex: 1, gap: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <AppText style={{ flexShrink: 1, fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={1}>
              {item.authorName}
              {item.isOwn ? " (" + t("mobile.cavalry.req.you", "you") + ")" : ""}
            </AppText>
            <VerifiedMark kinds={author?.verified ?? []} />
          </View>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
            {timeAgo(item.createdAt)}
            {item.updatedAt !== item.createdAt ? " · " + t("mobile.cavalry.req.updatedAgo", "updated {ago}", { ago: timeAgo(item.updatedAt) }) : ""}
          </AppText>
        </View>
      </Pressable>

      <AppText selectable style={{ fontSize: 15.5, lineHeight: 22 }}>
        {item.body}
      </AppText>

      {photo ? (
        <View style={{ gap: spacing.xs }}>
          <SensitiveGate key={item.id} gate={item.contentGate} previewUri={photo} aspectRatio={4 / 3} rounded={radius.lg}>
            <View style={{ borderRadius: radius.lg, overflow: "hidden", aspectRatio: 4 / 3, backgroundColor: colors.surfaceMuted }}>
              <Image
                source={photo}
                style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
                contentFit="cover"
                cachePolicy="memory-disk"
                transition={150}
                accessibilityLabel={t("mobile.cavalry.req.photoA11y", "Photo with the request")}
              />
            </View>
          </SensitiveGate>
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
            {t("mobile.cavalry.req.photoConsented", "Shared with the consent of everyone recognisable in it.")}
          </AppText>
        </View>
      ) : item.contentGate === "SIGN_IN" && item.sensitive ? (
        <SensitiveGate gate="SIGN_IN" aspectRatio={16 / 9} rounded={radius.lg}>
          {null}
        </SensitiveGate>
      ) : null}

      {place || hasCoords ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name="place" size={18} color={colors.textMuted} />
          <View style={{ flex: 1, gap: 1 }}>
            {place ? <AppText style={{ fontSize: 14.5, lineHeight: 19 }}>{place}</AppText> : null}
            {hasCoords ? (
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
                {t("mobile.cavalry.req.approxLocation", "Approximate location, rounded to about 1 km")}
              </AppText>
            ) : null}
          </View>
          {hasCoords ? <Button title={t("mobile.cavalry.req.openMap", "Map")} icon="map" variant="ghost" size="sm" onPress={openMap} accessibilityLabel={t("mobile.cavalry.req.openMapA11y", "Open the approximate location on a map")} /> : null}
        </View>
      ) : null}

      {doneAt ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name={item.status === "RESOLVED" ? "check-circle" : "highlight-off"} size={18} color={status.color} />
          <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 18 }}>
            {item.status === "RESOLVED"
              ? t("mobile.cavalry.req.resolvedOn", "Resolved {date}", { date: t.date(doneAt, { day: "numeric", month: "long", year: "numeric" }) })
              : t("mobile.cavalry.req.closedOn", "Closed {date}", { date: t.date(doneAt, { day: "numeric", month: "long", year: "numeric" }) })}
          </AppText>
        </View>
      ) : null}

      {stream ? (
        <Pressable
          onPress={() => router.push(`/live/${stream.slug}`)}
          accessibilityRole="link"
          accessibilityLabel={t("mobile.cavalry.req.streamA11y", "Linked broadcast: {title}. Open", { title: stream.title })}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            gap: spacing.md,
            padding: spacing.md,
            borderRadius: radius.lg,
            backgroundColor: colors.surfaceMuted,
            opacity: pressed ? 0.75 : 1,
          })}
        >
          <Icon name="sensors" size={22} color={gold} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 1, textTransform: "uppercase" }}>
              {t("mobile.cavalry.req.linkedStream", "Linked broadcast")}
            </AppText>
            <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }} numberOfLines={2}>
              {stream.title}
            </AppText>
          </View>
          {stream.status === "LIVE" ? <LivePill small /> : <Icon name="chevron-right" size={20} color={colors.textMuted} />}
        </Pressable>
      ) : null}
    </View>
  );
}

/** Author: edit, and move the request to open / in progress / resolved / closed with an optional note. */
function AuthorActions({ item }: { item: Cv.AidRequestDetail }) {
  const { spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const [picking, setPicking] = useState(false);
  const status = useAidStatus(item.id);
  if (!item.me.canEdit && !item.me.canChangeStatus && !item.isOwn) return null;

  const choose = async (next: Cv.AidStatusRequest["status"]) => {
    const label = t.msg(AID_STATUS[next].label);
    const note = await promptText({
      title: t("mobile.cavalry.req.statusPromptTitle", "Mark as {status}?", { status: label }),
      message: t("mobile.cavalry.req.statusPromptMessage", "Add a note for the people following this, if you like. It goes on the updates timeline."),
      placeholder: t("mobile.cavalry.req.statusNotePlaceholder", "Optional note"),
      confirmText: t("mobile.cavalry.req.statusConfirm", "Change status"),
      multiline: true,
      maxLength: AID_LIMITS.updateMax,
    });
    if (note === null) return;
    status.mutate(
      { status: next, ...(note.trim() ? { note: note.trim() } : {}) },
      {
        onSuccess: () => toast(t("mobile.cavalry.req.statusChanged", "Status changed to {status}.", { status: label }), "success"),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  const choices = AID_STATUS_CHOICES.filter((c) => c.value !== item.status);

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {item.me.canEdit ? <Button title={t("mobile.cavalry.req.edit", "Edit")} icon="edit" variant="secondary" size="sm" onPress={() => editAidRequest(item.id)} /> : null}
      {item.me.canChangeStatus ? (
        <Button
          title={t("mobile.cavalry.req.changeStatus", "Change status")}
          icon="sync"
          variant="secondary"
          size="sm"
          loading={status.isPending}
          onPress={() => setPicking(true)}
        />
      ) : null}
      {item.isOwn ? (
        <OwnContentWarningButton
          kind="aid"
          id={item.id}
          sensitive={item.sensitive}
          locked={item.sensitiveLocked}
          onChanged={(r) => {
            qc.setQueryData<Cv.AidRequestDetail>(cavalryKeys.request(item.id), (old) => (old ? { ...old, sensitive: r.sensitive, sensitiveLocked: r.sensitiveLocked } : old));
            void qc.invalidateQueries({ queryKey: cavalryKeys.requests });
            void qc.invalidateQueries({ queryKey: cavalryKeys.hub });
          }}
        />
      ) : null}
      <ActionSheet
        visible={picking}
        title={t("mobile.cavalry.req.changeStatus", "Change status")}
        onClose={() => setPicking(false)}
        actions={choices.map((c) => ({
          label: t.msg(AID_STATUS[c.value].label),
          hint: t.msg(c.hint),
          icon: c.value === "RESOLVED" ? "check-circle" : c.value === "CLOSED" ? "highlight-off" : c.value === "IN_PROGRESS" ? "hourglass-top" : "restore",
          onPress: () => void choose(c.value),
        }))}
      />
    </View>
  );
}

/** One volunteer / responder: avatar, name, badge, status (author), message (author), and actions. */
function VolunteerRow({ item, v, divider }: { item: Cv.AidRequestDetail; v: Cv.AidVolunteer; divider: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const decide = useAidDecide(item.id);
  const st = VOLUNTEER_STATUS[v.status];

  const answer = async (action: "accept" | "decline") => {
    if (action === "decline") {
      const ok = await confirmAction({
        title: t("mobile.cavalry.req.declineTitle", "Decline {name}'s offer?", { name: v.name }),
        message: t("mobile.cavalry.req.declineMessage", "They'll be told you don't need their help this time."),
        confirmText: t("mobile.cavalry.req.decline", "Decline"),
        destructive: true,
      });
      if (!ok) return;
    }
    decide.mutate(
      { volunteerId: v.id, action },
      {
        onSuccess: () =>
          toast(
            action === "accept"
              ? t("mobile.cavalry.req.accepted", "Accepted. {name} has been told, and you can message each other.", { name: v.name })
              : t("mobile.cavalry.req.declined", "Offer declined."),
            "success",
          ),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  return (
    <View
      style={{
        gap: spacing.sm,
        paddingVertical: spacing.md - 2,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
      <Pressable
        onPress={() => openProfile(v.userId)}
        accessibilityRole="link"
        accessibilityLabel={t("mobile.cavalry.req.openProfile", "Open {name}'s profile", { name: v.name })}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar uri={v.avatarUrl} name={v.name} size={40} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <AppText style={{ flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: "600" }} numberOfLines={1}>
              {v.name}
            </AppText>
            <VerifiedMark kinds={v.verified} />
          </View>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
            {timeAgo(v.createdAt)}
          </AppText>
        </View>
        {item.isOwn ? <StatusPill label={t.msg(st.label)} color={st.color} /> : null}
      </Pressable>
      {v.message ? (
        <AppText selectable style={{ fontSize: 14.5, lineHeight: 20 }}>
          “{v.message}”
        </AppText>
      ) : null}
      {item.isOwn ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {v.status === "OFFERED" ? (
            <>
              <Button title={t("mobile.cavalry.req.accept", "Accept")} icon="check" size="sm" loading={decide.isPending} onPress={() => void answer("accept")} />
              <Button title={t("mobile.cavalry.req.decline", "Decline")} icon="close" variant="secondary" size="sm" disabled={decide.isPending} onPress={() => void answer("decline")} />
            </>
          ) : null}
          {v.status === "ACCEPTED" ? (
            <Button title={t("mobile.cavalry.req.message", "Message")} icon="mail-outline" variant="secondary" size="sm" onPress={() => openDm(v.userId, v.name)} accessibilityLabel={t("mobile.cavalry.req.messageA11y", "Message {name}", { name: v.name })} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** Offers (author) or accepted helpers (everyone else), and your own offer. */
function Volunteers({ item }: { item: Cv.AidRequestDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const words = REQUEST_SECTION[item.section];
  const rescue = item.section === "RESCUE";
  const list = item.isOwn ? item.volunteers : item.volunteers.filter((v) => v.status === "ACCEPTED");
  const asking = item.volunteersNeeded > 0;
  if (!asking && !list.length && !item.me.volunteer) return null;

  const heading = asking
    ? t("mobile.cavalry.req.acceptedOfNeeded", "{title} · {count} of {needed}", {
        title: t.msg(words.volunteersTitle),
        count: t.number(item.volunteerCount),
        needed: t.number(item.volunteersNeeded),
      })
    : t.msg(words.volunteersTitle);

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <GroupHeading label={heading} />
        <AppText variant="caption" tone="muted">
          {rescue
            ? t("mobile.cavalry.req.rescueRule", "Any member can offer to help. The person who asked chooses whose offer to accept.")
            : t("mobile.cavalry.req.incidentRule", "Anyone can report an incident. Only verified first responders can respond to it.")}
        </AppText>
      </View>

      {list.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
          {list.map((v, i) => (
            <VolunteerRow key={v.id} item={item} v={v} divider={i < list.length - 1} />
          ))}
        </View>
      ) : item.isOwn ? (
        <AppText variant="caption" tone="muted">
          {rescue ? t("mobile.cavalry.req.noOffersYet", "No offers yet. We'll tell you when someone offers to help.") : t("mobile.cavalry.req.noRespondersYet", "No responders yet. We'll tell you when one responds.")}
        </AppText>
      ) : null}

      {item.isOwn ? null : <MyOffer item={item} />}
    </View>
  );
}

/** Offer / respond with an optional message, or why you can't; withdraw; message the author once accepted. */
function MyOffer({ item }: { item: Cv.AidRequestDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const words = REQUEST_SECTION[item.section];
  const [message, setMessage] = useState("");
  const offer = useAidVolunteer(item.id);
  const withdraw = useAidWithdraw(item.id);
  const mine = item.me.volunteer;
  const active = mine && (mine.status === "OFFERED" || mine.status === "ACCEPTED");
  const author = item.author;

  const pull = async () => {
    const ok = await confirmAction({
      title: t("mobile.cavalry.req.withdrawTitle", "Withdraw your offer?"),
      message: t("mobile.cavalry.req.withdrawMessage", "{name} will see that you can't help after all.", { name: item.authorName }),
      confirmText: t("mobile.cavalry.req.withdraw", "Withdraw"),
      destructive: true,
    });
    if (!ok) return;
    withdraw.mutate(undefined, {
      onSuccess: () => toast(t("mobile.cavalry.req.withdrawn", "Offer withdrawn."), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  if (active) {
    const accepted = mine.status === "ACCEPTED";
    return (
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
        <View style={{ gap: 2 }}>
          <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
            {accepted ? t("mobile.cavalry.req.youAccepted", "{name} accepted your offer", { name: item.authorName }) : t.msg(words.offered)}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {accepted
              ? t("mobile.cavalry.req.youAcceptedHint", "Message them to sort out the details. Post updates below so everyone following knows how it's going.")
              : t("mobile.cavalry.req.waitingAnswer", "Waiting for {name} to answer. We'll tell you when they do.", { name: item.authorName })}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {accepted && author ? (
            <Button
              title={t("mobile.cavalry.req.message", "Message")}
              icon="mail-outline"
              size="sm"
              onPress={() => openDm(author.id, item.authorName)}
              accessibilityLabel={t("mobile.cavalry.req.messageA11y", "Message {name}", { name: item.authorName })}
            />
          ) : null}
          <Button title={t("mobile.cavalry.req.withdraw", "Withdraw")} icon="close" variant="secondary" size="sm" loading={withdraw.isPending} onPress={() => void pull()} />
        </View>
      </View>
    );
  }

  if (item.me.volunteerBlockedReason) {
    return (
      <CavalryNotice tone="neutral" icon="info-outline" title={t.msg(words.offer)}>
        {item.me.volunteerBlockedReason}
      </CavalryNotice>
    );
  }

  const send = () =>
    offer.mutate(
      message.trim() ? { message: message.trim() } : {},
      {
        onSuccess: () => {
          setMessage("");
          toast(t("mobile.cavalry.req.offerSent", "Sent. {name} will be told and can accept your offer.", { name: item.authorName }), "success");
        },
        onError: (err) => {
          // The participation policy first, once; then the offer goes again.
          if (needsCavalryPolicy(err)) {
            void acceptCavalryPolicy().then((ok) => {
              if (ok) send();
            });
            return;
          }
          toast(errorMessage(err), "error");
        },
      },
    );

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <TextField
        label={t("mobile.cavalry.req.offerMessageLabel", "Message to {name} (optional)", { name: item.authorName })}
        value={message}
        onChangeText={(v) => setMessage(v.slice(0, AID_LIMITS.volunteerMessageMax))}
        multiline
        placeholder={t("mobile.cavalry.req.offerMessagePlaceholder", "How you can help, and when")}
        hint={`${t.number(message.length)} / ${t.number(AID_LIMITS.volunteerMessageMax)}`}
      />
      <Button title={t.msg(words.offer)} icon="volunteer-activism" variant="aurora" loading={offer.isPending} onPress={send} />
    </View>
  );
}

/** The timeline: who posted (with their role), when, the update or status change; add one; delete your own. */
function Updates({ item }: { item: Cv.AidRequestDetail }) {
  const { colors, spacing, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [body, setBody] = useState("");
  const add = useAidAddUpdate(item.id);
  const remove = useAidRemoveUpdate(item.id);
  const text = body.trim();

  const post = () => {
    if (text.length < AID_LIMITS.updateMin || add.isPending) return;
    add.mutate(
      { body: text },
      {
        onSuccess: () => {
          setBody("");
          toast(t("mobile.cavalry.req.updatePosted", "Update posted."), "success");
        },
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  const del = async (u: Cv.AidUpdate) => {
    const ok = await confirmAction({
      title: t("mobile.cavalry.req.deleteUpdateTitle", "Delete this update?"),
      message: t("mobile.cavalry.req.deleteUpdateMessage", "It will be removed from the timeline for everyone."),
      confirmText: t("mobile.cavalry.req.delete", "Delete"),
      destructive: true,
    });
    if (!ok) return;
    remove.mutate(u.id, {
      onSuccess: () => toast(t("mobile.cavalry.req.updateDeleted", "Update deleted."), "success"),
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  if (!item.updates.length && !item.me.canUpdate) return null;

  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.cavalry.req.updatesTitle", "Updates")} count={item.updates.length || undefined} />

      {item.updates.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
          {item.updates.map((u, i) => {
            const role = UPDATE_ROLE[u.authorRole];
            const change = u.statusChange ? AID_STATUS[u.statusChange] : null;
            const authorId = u.authorId;
            return (
              <View
                key={u.id}
                style={{
                  gap: spacing.xs + 2,
                  paddingVertical: spacing.md - 2,
                  borderBottomWidth: i < item.updates.length - 1 ? 1 : 0,
                  borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
                }}
              >
                <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
                  <Pressable
                    onPress={authorId ? () => openProfile(authorId) : undefined}
                    disabled={!authorId}
                    accessibilityRole={authorId ? "link" : "text"}
                    hitSlop={6}
                    style={{ flexShrink: 1 }}
                  >
                    <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={1}>
                      {u.authorName}
                    </AppText>
                  </Pressable>
                  <StatusPill label={t.msg(role.label)} color={role.color} />
                  <AppText tone="muted" style={{ flex: 1, fontSize: 13, lineHeight: 17 }}>
                    {timeAgo(u.createdAt)}
                  </AppText>
                  {u.canDelete ? (
                    <Pressable
                      onPress={() => void del(u)}
                      disabled={remove.isPending}
                      accessibilityRole="button"
                      accessibilityLabel={t("mobile.cavalry.req.deleteUpdate", "Delete your update")}
                      hitSlop={8}
                      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                    >
                      <Icon name="delete-outline" size={18} color={colors.textMuted} />
                    </Pressable>
                  ) : null}
                </View>
                {change ? (
                  <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs + 2 }}>
                    <Icon name="sync" size={15} color={colors.textMuted} />
                    <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
                      {t("mobile.cavalry.req.markedAs", "Marked as {status}", { status: t.msg(change.label) })}
                    </AppText>
                  </View>
                ) : null}
                {u.body ? (
                  <AppText selectable style={{ fontSize: 15, lineHeight: 21 }}>
                    {u.body}
                  </AppText>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <AppText variant="caption" tone="muted">
          {t("mobile.cavalry.req.noUpdates", "No updates yet.")}
        </AppText>
      )}

      {item.me.canUpdate ? (
        <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
          <TextField
            label={t("mobile.cavalry.req.addUpdateLabel", "Post an update")}
            value={body}
            onChangeText={(v) => setBody(v.slice(0, AID_LIMITS.updateMax))}
            multiline
            placeholder={t("mobile.cavalry.req.addUpdatePlaceholder", "What's changed? Everyone following this is told.")}
            hint={`${t.number(body.length)} / ${t.number(AID_LIMITS.updateMax)}`}
          />
          <Button
            title={t("mobile.cavalry.req.postUpdate", "Post update")}
            icon="send"
            size="sm"
            loading={add.isPending}
            disabled={text.length < AID_LIMITS.updateMin}
            onPress={post}
            style={{ alignSelf: "flex-start" }}
          />
        </View>
      ) : null}
    </View>
  );
}
