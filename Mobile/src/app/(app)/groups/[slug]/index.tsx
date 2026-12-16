/**
 * A group's page: cover, name and numbers, Join, then what the group is
 * doing — missions on now, petitions it backs, past missions — and what
 * it's about. Members get "Start a mission" and "Post a petition"; the
 * second shows when the weekly limit allows the next one.
 */
import { type ReactNode } from "react";
import { Pressable, Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { env } from "@/config/env";
import { compact } from "@/features/content";
import { DetailScroll, PhotoHero } from "@/features/money/components/CauseKit";
import { groupStatusMeta, missionWhen, respondersLine, supportNeeded, useGroup, useMembership, useRemoveGroupPetition, useVote } from "@/features/groups";
import { ReportGroupButton } from "@/features/privacy";
import { isApiError } from "@/lib/api";
import { timeAgo } from "@/lib/utils/time-ago";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, fonts, statusColors, statusTextFor, useTheme } from "@/theme";
import {
  AppText,
  AvatarStack,
  Button,
  Card,
  EmptyState,
  ErrorView,
  Icon,
  IconButton,
  Page,
  PageSkeleton,
  ProgressBar,
  SectionHeader,
  StatusPill,
  useCardLook,
  type IconName,
} from "@/ui";
import type { Groups as G } from "@/types/api-types";

function shareGroup(g: G.GroupDetail) {
  const url = `${env.apiUrl}/groups/${g.slug}`;
  const t = getT();
  void Share.share({ title: g.name, message: t("mobile.groups.shareMessage", "Join \"{name}\" on WorldWeCare — {url}", { name: g.name, url }), url }).catch(() => undefined);
}

/** Tinted notice card (in review / not approved). */
function Notice({ icon, color, title, children }: { icon: IconName; color: string; title: string; children: ReactNode }) {
  const { spacing, scheme } = useTheme();
  const card = useCardLook();
  return (
    <View style={{ ...card, padding: spacing.lg, gap: spacing.sm, borderColor: alpha(color, scheme === "dark" ? "55" : "66") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityRole="alert">
        <Icon name={icon} size={20} color={statusTextFor(color, scheme)} />
        <AppText variant="cardTitle" style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      {children}
    </View>
  );
}

/** One number over its label, unboxed (same look as the profile stats). */
function Stat({ value, label }: { value: string; label: string }) {
  const { gold } = useTheme();
  return (
    <View>
      <AppText style={{ fontFamily: fonts.display, fontWeight: "700", fontSize: 24, lineHeight: 28, color: gold, fontVariant: ["tabular-nums"] }}>{value}</AppText>
      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 17 }}>
        {label}
      </AppText>
    </View>
  );
}

/** "3 of 6 responders · Sat 20 Dec, 10:00 – 13:00 · by Jamal". */
function missionLine(m: G.Mission, past: boolean): string {
  const t = getT();
  const people = respondersLine(m.responderCount ?? 0, m.respondersNeeded);
  const when = past
    ? m.endsAt
      ? t("mobile.groups.endedOn", "ended {date}", { date: t.date(m.endsAt, { day: "numeric", month: "short", year: "numeric" }) })
      : null
    : missionWhen(m.startsAt ?? null, m.endsAt);
  const by = m.startedBy ? t("mobile.groups.byName", "by {name}", { name: m.startedBy }) : null;
  return [people, when, by].filter(Boolean).join(" · ");
}

/** A mission running now: photo, title, numbers. */
function MissionCard({ m }: { m: G.Mission }) {
  const { spacing } = useTheme();
  const line = missionLine(m, false);
  return (
    <Card padding={spacing.md} style={{ gap: spacing.md }}>
      <Pressable onPress={() => router.push(`/campaigns/${m.slug}`)} accessibilityRole="button" accessibilityLabel={`${m.title}. ${line}`} style={({ pressed }) => ({ gap: spacing.md, opacity: pressed ? 0.85 : 1 })}>
        <PhotoHero uri={m.coverUrl} fallbackId={m.id} aspectRatio={2.4} radius={14} alt={m.title} thumb />
        <View style={{ gap: 4 }}>
          <AppText style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "700" }}>{m.title}</AppText>
          {m.summary ? (
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }} numberOfLines={2}>
              {m.summary}
            </AppText>
          ) : null}
          <AppText variant="caption" style={{ fontWeight: "600" }}>
            {line}
          </AppText>
        </View>
      </Pressable>
    </Card>
  );
}

/** The viewer's own mission waiting for review (or turned down): only they see it. */
function MissionInReview({ m }: { m: NonNullable<G.GroupDetail["myMissionsInReview"]>[number] }) {
  const { spacing, colors } = useTheme();
  const t = useT();
  const pending = m.status === "PENDING";
  const label = pending ? t("mobile.groups.missionInReview", "In review") : t("mobile.groups.statusRejected", "Not approved");
  const line = pending
    ? t("mobile.groups.missionInReviewHint", "Only you can see it until our team approves it.")
    : m.reviewNote
      ? t("mobile.groups.reason", "Reason: {note}", { note: m.reviewNote })
      : t("mobile.groups.missionRejectedHint", "Open it to edit and send it again.");
  return (
    <Card padding={spacing.md}>
      <Pressable
        onPress={() => router.push(`/campaigns/${m.slug}`)}
        accessibilityRole="button"
        accessibilityLabel={`${m.title}. ${label}. ${line}`}
        style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.85 : 1 })}
      >
        <View style={{ width: 56 }}>
          <PhotoHero uri={m.coverUrl} fallbackId={m.id} aspectRatio={1} radius={12} alt="" thumb />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <View style={{ flexDirection: "row" }}>
            <StatusPill label={label} color={pending ? statusColors.warning : statusColors.danger} />
          </View>
          <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>{m.title}</AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {line}
          </AppText>
        </View>
        <Icon name="chevron-right" size={18} color={colors.textMuted} />
      </Pressable>
    </Card>
  );
}

/** A finished mission: small row with a thumbnail. */
function PastMissionRow({ m, divider }: { m: G.Mission; divider: boolean }) {
  const { spacing, colors } = useTheme();
  const line = missionLine(m, true);
  return (
    <Pressable
      onPress={() => router.push(`/campaigns/${m.slug}`)}
      accessibilityRole="button"
      accessibilityLabel={`${m.title}. ${line}`}
      style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.md, borderBottomWidth: divider ? 1 : 0, borderBottomColor: colors.border, opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ width: 64 }}>
        <PhotoHero uri={m.coverUrl} fallbackId={m.id} aspectRatio={1} radius={12} alt="" thumb />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "600" }} numberOfLines={2}>
          {m.title}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {line}
        </AppText>
      </View>
      <Icon name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

/** A petition the group backs: title, target, progress, who posted it and why. */
function PetitionRow({ p, divider }: { p: G.GroupPetition; divider: boolean }) {
  const { spacing, colors, gold } = useTheme();
  const t = useT();
  const pct = p.goal ? Math.min(1, p.signatureCount / p.goal) : 0;
  const count = p.goal
    ? t("mobile.groups.signaturesOfGoal", "{count} of {goal} signatures", { count: compact(p.signatureCount), goal: compact(p.goal) })
    : t.plural("mobile.groups.signatures", p.signatureCount, { one: "{count} signature", other: "{count} signatures" }, { count: compact(p.signatureCount) });
  return (
    <Pressable
      onPress={() => router.push(`/petitions/${p.slug}`)}
      accessibilityRole="button"
      accessibilityLabel={[p.title, t("mobile.groups.toTarget", "To {target}", { target: p.target }), count].join(". ")}
      style={({ pressed }) => ({ gap: spacing.sm, paddingVertical: spacing.md, borderBottomWidth: divider ? 1 : 0, borderBottomColor: colors.border, opacity: pressed ? 0.8 : 1 })}
    >
      <View style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
        <Icon name="draw" size={20} color={gold} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "600" }}>{p.title}</AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t("mobile.groups.toTarget", "To {target}", { target: p.target })}
          </AppText>
        </View>
        {!p.open ? <StatusPill label={t("mobile.groups.closed", "Closed")} color={statusColors.neutral} /> : null}
      </View>
      {p.goal ? <ProgressBar value={Math.max(pct, p.signatureCount > 0 ? 0.03 : 0)} height={6} /> : null}
      <AppText variant="caption" style={{ fontWeight: "600" }}>
        {count}
      </AppText>
      {p.note ? (
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19, fontStyle: "italic" }}>
          “{p.note}” — {p.sharedBy}
        </AppText>
      ) : (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.groups.postedBy", "Posted by {name}", { name: p.sharedBy })}
        </AppText>
      )}
      {p.endorsedAt ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="verified" size={15} color={gold} />
          <AppText style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "600", color: gold }}>
            {t("mobile.groups.backedSince", "Group-backed since {date}", { date: t.date(p.endorsedAt, { day: "numeric", month: "short" }) })}
          </AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * A petition up for the members' vote: what it is, the tally against what's
 * needed (two thirds of the members), and Support / Not now. Changing your
 * mind is fine until the group backs it.
 */
function VoteCard({ p, slug }: { p: G.VotePetition; slug: string }) {
  const { spacing, colors } = useTheme();
  const t = useT();
  const vote = useVote(slug);
  const remove = useRemoveGroupPetition(slug);
  const left = Math.max(0, p.needed - p.support);
  const tally = [
    t("mobile.groups.supportOfNeeded", "{count} of {needed} supports", { count: t.number(p.support), needed: t.number(p.needed) }),
    p.against ? t.plural("mobile.groups.againstCount", p.against, { one: "{count} not now", other: "{count} not now" }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  const cast = (support: boolean) => {
    if (p.myVote === support || vote.isPending) return;
    vote.mutate({ petitionId: p.id, support });
  };
  const takeOut = async () => {
    const ok = await confirmAction({
      title: t("mobile.groups.takeOutTitle", "Take this petition out of the group?"),
      message: t("mobile.groups.takeOutMessage", "The vote ends and it leaves the group's page. Posting it again isn't possible."),
      confirmText: t("mobile.groups.takeOut", "Take it out"),
      destructive: true,
    });
    if (ok) remove.mutate(p.id);
  };
  return (
    <Card padding={spacing.md} style={{ gap: spacing.md }}>
      <Pressable
        onPress={() => router.push(`/petitions/${p.slug}`)}
        accessibilityRole="button"
        accessibilityLabel={[p.title, t("mobile.groups.toTarget", "To {target}", { target: p.target })].join(". ")}
        accessibilityHint={t("mobile.groups.openPetitionHint", "Opens the petition")}
        style={({ pressed }) => ({ flexDirection: "row", gap: spacing.md, alignItems: "center", opacity: pressed ? 0.85 : 1 })}
      >
        <View style={{ width: 56 }}>
          <PhotoHero uri={p.coverUrl} fallbackId={p.id} aspectRatio={1} radius={12} alt="" thumb />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>{p.title}</AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t("mobile.groups.toTarget", "To {target}", { target: p.target })}
          </AppText>
        </View>
        <Icon name="chevron-right" size={18} color={colors.textMuted} />
      </Pressable>

      {p.note ? (
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19, fontStyle: "italic" }}>
          “{p.note}” — {p.sharedBy}
        </AppText>
      ) : (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.groups.postedBy", "Posted by {name}", { name: p.sharedBy })}
        </AppText>
      )}

      <View style={{ gap: 6 }} accessible accessibilityLabel={`${tally}. ${left ? t.plural("mobile.groups.moreNeeded", left, { one: "{count} more needed", other: "{count} more needed" }) : ""}`}>
        <ProgressBar value={Math.min(1, p.support / Math.max(1, p.needed))} height={6} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.sm }}>
          <AppText variant="caption" style={{ fontWeight: "600" }}>
            {tally}
          </AppText>
          {left ? (
            <AppText variant="caption" tone="muted">
              {t.plural("mobile.groups.moreNeeded", left, { one: "{count} more needed", other: "{count} more needed" })}
            </AppText>
          ) : null}
        </View>
      </View>

      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Button
          title={p.myVote === true ? t("mobile.groups.supportingShort", "Supporting") : t("mobile.groups.support", "Support")}
          icon={p.myVote === true ? "check-circle" : "thumb-up-off-alt"}
          variant={p.myVote === true ? "primary" : "secondary"}
          size="sm"
          style={{ flex: 1 }}
          accessibilityState={{ selected: p.myVote === true }}
          onPress={() => cast(true)}
        />
        <Button
          title={t("mobile.groups.notNow", "Not now")}
          icon={p.myVote === false ? "check-circle" : undefined}
          variant={p.myVote === false ? "tonal" : "secondary"}
          size="sm"
          style={{ flex: 1 }}
          accessibilityState={{ selected: p.myVote === false }}
          onPress={() => cast(false)}
        />
      </View>
      {p.canRemove ? (
        <AppText variant="caption" tone="muted" align="center" onPress={() => void takeOut()} accessibilityRole="button" style={{ textDecorationLine: "underline" }}>
          {t("mobile.groups.takeOut", "Take it out")}
        </AppText>
      ) : null}
    </Card>
  );
}

/** "22 Dec": the next date the weekly petition limit allows. */
function shortDate(iso: string): string {
  return getT().date(iso, { day: "numeric", month: "short" });
}

/** Half-width action: gold icon over a one-line label and a small hint. Fits down to 320 wide. */
function ActionTile({ icon, label, sub, disabled, onPress }: { icon: IconName; label: string; sub: string; disabled?: boolean; onPress: () => void }) {
  const { spacing, gold, motion } = useTheme();
  const card = useCardLook();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={`${label}. ${sub}`}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => ({
        ...card,
        flex: 1,
        paddingVertical: spacing.md,
        paddingHorizontal: spacing.sm,
        alignItems: "center",
        gap: 4,
        opacity: disabled ? motion.disabledOpacity : 1,
        transform: [{ scale: pressed ? motion.pressScale.button : 1 }],
      })}
    >
      <Icon name={icon} size={24} color={gold} />
      <AppText numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>
        {label}
      </AppText>
      <AppText tone="muted" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontSize: 12.5, lineHeight: 16 }}>
        {sub}
      </AppText>
    </Pressable>
  );
}

/** Members only: the group's chat, with the newest message and an unread count. */
function GroupChatCard({ chat, name }: { chat: NonNullable<G.GroupDetail["chat"]>; name: string }) {
  const { colors, spacing, gold, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const last = chat.last;
  const preview = last
    ? last.mission && !last.body
      ? t("mobile.groups.chatMissionLive", "{name}'s mission is live", { name: last.authorName })
      : last.vote && !last.body
      ? t("mobile.groups.chatVotePosted", "{name} posted a petition for a vote", { name: last.authorName })
      : `${last.authorName}: ${last.body || t("mobile.groups.chatShared", "shared something")}`
    : t("mobile.groups.chatEmpty", "No messages yet. Say hello!");
  return (
    <Pressable
      onPress={() => router.push(`/chatrooms/${chat.slug}`)}
      accessibilityRole="button"
      accessibilityLabel={[
        t("mobile.groups.chatA11y", "{name} chat", { name }),
        chat.unread ? t.plural("mobile.groups.chatUnread", chat.unread, { one: "{count} unread message", other: "{count} unread messages" }) : null,
        preview,
      ]
        .filter(Boolean)
        .join(". ")}
      style={({ pressed }) => ({ ...card, flexDirection: "row", alignItems: "center", gap: spacing.md, padding: spacing.md, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: alpha(gold, "22"), alignItems: "center", justifyContent: "center" }}>
        <Icon name="forum" size={22} color={gold} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <AppText numberOfLines={1} style={{ flex: 1, fontSize: 16, lineHeight: 21, fontWeight: "700" }}>
            {t("mobile.groups.chatTitle", "Group chat")}
          </AppText>
          {last ? (
            <AppText variant="caption" tone="muted">
              {timeAgo(last.createdAt)}
            </AppText>
          ) : null}
        </View>
        <AppText tone="muted" numberOfLines={2} style={[{ fontSize: 14, lineHeight: 19 }, chat.unread ? { color: colors.text } : null]}>
          {preview}
        </AppText>
      </View>
      {chat.unread ? (
        <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: gold, alignItems: "center", justifyContent: "center" }}>
          <AppText style={{ fontSize: 12, lineHeight: 15, fontWeight: "700", color: colors.onAccent }}>{chat.unread > 99 ? "99+" : String(chat.unread)}</AppText>
        </View>
      ) : (
        <Icon name="chevron-right" size={20} color={gold} />
      )}
    </Pressable>
  );
}

function GroupView({ group: g, refreshing, onRefresh }: { group: G.GroupDetail; refreshing: boolean; onRefresh: () => void }) {
  const { colors, spacing, typography } = useTheme();
  const t = useT();
  const membership = useMembership(g.slug);
  const approved = g.status === "APPROVED";
  const member = !!g.myRole;
  const owner = g.myRole === "OWNER";
  const status = groupStatusMeta(g.status);
  // The numbers under the name are what's on now: missions not yet over, petitions still collecting.
  const missionsNow = g.liveMissions;
  const petitionsNow = g.openPetitionCount ?? g.petitionCount;

  const leave = async () => {
    const ok = await confirmAction({
      title: t("mobile.groups.leaveTitle", "Leave {name}?", { name: g.name }),
      message: t("mobile.groups.leaveMessage", "You can join again any time."),
      confirmText: t("mobile.groups.leave", "Leave"),
      destructive: true,
    });
    if (ok) membership.mutate(false);
  };

  const nextAt = g.nextPetitionAt;

  return (
    <DetailScroll
      accessibilityLabel={g.name}
      right={approved ? <IconButton icon="ios-share" label={t("mobile.groups.shareThis", "Share this group")} tone="glass" onPress={() => shareGroup(g)} /> : undefined}
      refreshing={refreshing}
      onRefresh={onRefresh}
    >
      {g.status === "PENDING" ? (
        <Notice icon="hourglass-top" color={statusColors.warning} title={t("mobile.groups.bannerPendingTitle", "In review")}>
          <AppText tone="muted">{t("mobile.groups.bannerPendingMessage", "Only you can see this for now. Our team will check it, usually within a day, and you'll get a notification when it's live.")}</AppText>
        </Notice>
      ) : null}
      {g.status === "REJECTED" ? (
        <Notice icon="error-outline" color={statusColors.danger} title={t("mobile.groups.statusRejected", "Not approved")}>
          <AppText tone="muted">{g.rejectionReason ? t("mobile.groups.reason", "Reason: {note}", { note: g.rejectionReason }) : t("mobile.groups.rejectedNoReason", "Our team didn't approve this group.")}</AppText>
        </Notice>
      ) : null}

      <PhotoHero uri={g.coverUrl} fallbackId={g.id} label={g.category?.name} alt={g.name} />

      <View style={{ gap: spacing.xs, marginTop: -spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexWrap: "wrap" }}>
          <AppText style={[typography.page, { fontSize: 26, lineHeight: 32, flexShrink: 1 }]} accessibilityRole="header">
            {g.name}
          </AppText>
          {status ? <StatusPill label={status.label} color={status.color} /> : null}
        </View>
        {g.tagline ? (
          <AppText tone="muted" style={{ fontSize: 15.5, lineHeight: 22 }}>
            {g.tagline}
          </AppText>
        ) : null}
      </View>

      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.xl + 4, rowGap: spacing.sm }}>
        <Stat value={compact(g.memberCount)} label={t.plural("mobile.groups.memberWord", g.memberCount, { one: "Member", other: "Members" })} />
        <Stat value={compact(missionsNow)} label={t.plural("mobile.groups.missionWord", missionsNow, { one: "Mission", other: "Missions" })} />
        <Stat value={compact(petitionsNow)} label={t.plural("mobile.groups.petitionWord", petitionsNow, { one: "Petition", other: "Petitions" })} />
      </View>

      {g.memberPreview.length ? (
        <Pressable
          onPress={approved || owner ? () => router.push(`/groups/${g.slug}/members`) : undefined}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.groups.seeMembersA11y", "See all {count} members. Started by {name}", { count: t.number(g.memberCount), name: g.creator.name })}
          style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.md, opacity: pressed ? 0.8 : 1 })}
        >
          <AvatarStack people={g.memberPreview.map((m) => ({ id: m.id, name: m.name, uri: m.avatar }))} size={30} max={6} />
          <AppText tone="muted" style={{ flex: 1, fontSize: 13.5, lineHeight: 18 }}>
            {t("mobile.groups.startedBy", "Started by {name}", { name: g.creator.name })}
          </AppText>
          <AppText style={{ fontSize: 13.5, lineHeight: 18, fontWeight: "600", color: colors.accentInk }}>{t("mobile.groups.seeAll", "See all")}</AppText>
        </Pressable>
      ) : null}

      {approved ? (
        <View style={{ gap: spacing.sm }}>
          {!member ? (
            <Button
              title={t("mobile.groups.join", "Join group")}
              icon="group-add"
              loading={membership.isPending}
              onPress={() => membership.mutate(true)}
              accessibilityLabel={t("mobile.groups.joinA11y", "Join {name}", { name: g.name })}
            />
          ) : (
            <View style={{ flexDirection: "row", gap: spacing.sm }}>
              <ActionTile
                icon="campaign"
                label={t("mobile.groups.startMission", "Start a mission")}
                sub={t("mobile.groups.startMissionAsk", "Call for responders")}
                onPress={() => router.push({ pathname: "/campaigns/new", params: { group: g.slug } })}
              />
              <ActionTile
                icon="draw"
                label={t("mobile.groups.postPetition", "Post a petition")}
                sub={nextAt ? t("mobile.groups.nextOn", "Next on {date}", { date: shortDate(nextAt) }) : t("mobile.groups.onePerWeek", "One a week")}
                disabled={!!nextAt}
                onPress={() => router.push(`/groups/${g.slug}/post-petition`)}
              />
            </View>
          )}
          {member ? (
            <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs }}>
              <Icon name="check-circle" size={16} color={statusColors.success} />
              <AppText variant="caption" tone="muted">
                {owner ? t("mobile.groups.youRunIt", "You run this group") : t("mobile.groups.youreIn", "You're a member")}
              </AppText>
              {!owner ? (
                <AppText variant="caption" style={{ color: colors.accentInk, fontWeight: "600" }} onPress={() => void leave()} accessibilityRole="button">
                  {" · "}
                  {t("mobile.groups.leave", "Leave")}
                </AppText>
              ) : null}
            </View>
          ) : null}
          {member && g.chat ? <GroupChatCard chat={g.chat} name={g.name} /> : null}
          {!member ? (
            <AppText variant="caption" tone="muted" style={{ textAlign: "center" }}>
              {t("mobile.groups.joinHint", "Members chat together, start missions and back each other's petitions.")}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {/* Votes first: they're what a member can act on today. */}
      {member && g.votes?.length ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={t("mobile.groups.upForVote", "Up for a vote")} />
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20, marginTop: -spacing.xs }}>
            {t("mobile.groups.upForVoteHint", "The group supports a petition once two thirds of its members vote for it: {needed} of {members}.", {
              needed: t.number(supportNeeded(g.memberCount)),
              members: t.number(g.memberCount),
            })}
          </AppText>
          {g.votes.map((p) => (
            <VoteCard key={p.id} p={p} slug={g.slug} />
          ))}
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.groups.missionsNow", "Missions on now")} />
        {g.myMissionsInReview?.map((m) => <MissionInReview key={m.id} m={m} />)}
        {g.currentMissions.length ? (
          g.currentMissions.map((m) => <MissionCard key={m.id} m={m} />)
        ) : (
          <Card padding={spacing.lg} style={{ gap: spacing.xs }}>
            <AppText variant="cardTitle">{t("mobile.groups.noMissionTitle", "No mission running")}</AppText>
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
              {member ? t("mobile.groups.noMissionMember", "Start one: a cause the group can rally around, with fundraising if it needs it.") : t("mobile.groups.noMissionGuest", "When members start a mission or a fundraiser, it shows up here.")}
            </AppText>
          </Card>
        )}
      </View>

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title={t("mobile.groups.petitionsHeading", "Petitions the group backs")} />
        {g.petitions.length ? (
          <Card padding={spacing.md} style={{ paddingVertical: 0 }}>
            {g.petitions.map((p, i) => (
              <PetitionRow key={p.id} p={p} divider={i < g.petitions.length - 1} />
            ))}
          </Card>
        ) : (
          <Card padding={spacing.lg} style={{ gap: spacing.xs }}>
            <AppText variant="cardTitle">{t("mobile.groups.noPetitionsTitle", "No petitions yet")}</AppText>
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
              {t("mobile.groups.noPetitionsVoteMessage", "Members post petitions here and vote on them. When two thirds of the group supports one, it shows here and on the petition.")}
            </AppText>
          </Card>
        )}
      </View>

      {g.pastMissions.length ? (
        <View style={{ gap: spacing.sm }}>
          <SectionHeader title={t("mobile.groups.pastMissions", "Past missions")} />
          <Card padding={spacing.md} style={{ paddingVertical: 0 }}>
            {g.pastMissions.map((m, i) => (
              <PastMissionRow key={m.id} m={m} divider={i < g.pastMissions.length - 1} />
            ))}
          </Card>
        </View>
      ) : null}

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title={t("mobile.groups.aboutHeading", "About")} />
        <AppText style={{ fontSize: 15.5, lineHeight: 23 }}>{g.about}</AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.groups.since", "Group since {date}", { date: t.date(g.createdAt, { month: "long", year: "numeric" }) })}
        </AppText>
      </View>

      {approved ? <Button title={t("mobile.groups.shareThis", "Share this group")} icon="ios-share" variant="tonal" onPress={() => shareGroup(g)} /> : null}
      {approved && !owner ? <ReportGroupButton id={g.id} /> : null}
    </DetailScroll>
  );
}

export default function GroupDetailScreen() {
  const { slug = "" } = useLocalSearchParams<{ slug: string }>();
  const t = useT();
  const q = useGroup(slug);

  if (q.isPending) return <PageSkeleton layout="detail" />;
  if (!q.data) {
    return (
      <Page area="groups" title={t("mobile.groups.detailTitle", "Group")} back>
        {isApiError(q.error) && q.error.status === 404 ? (
          <EmptyState
            emoji="👥"
            title={t("mobile.groups.missingTitle", "This group isn't here")}
            message={t("mobile.groups.missingMessage", "It may still be in review, or the link is wrong.")}
            actionLabel={t("mobile.groups.browse", "Browse groups")}
            onAction={() => router.replace("/groups")}
          />
        ) : (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        )}
      </Page>
    );
  }
  return <GroupView group={q.data} refreshing={q.isRefetching} onRefresh={() => void q.refetch()} />;
}
