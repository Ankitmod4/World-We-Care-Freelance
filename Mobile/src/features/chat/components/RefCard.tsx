/**
 * A petition or campaign (a group's mission) shared in chat: thumbnail, kind
 * and numbers, title, and a progress bar for a petition with a goal. Tapping
 * opens it. `RefChip` is the small version the composer shows before sending.
 */
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { compact } from "@/features/content";
import { PhotoHero } from "@/features/money/components/CauseKit";
import { getT, useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText, Icon, ProgressBar, useCardLook, type IconName } from "@/ui";
import type { MessagingLive as M } from "@/types/api-types";

export const refIcon = (r: Pick<M.ChatRef, "kind">): IconName => (r.kind === "petition" ? "draw" : "campaign");

/** "Petition", "Mission", "Campaign"; for a group vote, where the vote stands. */
export function refKind(r: M.ChatRef): string {
  const t = getT();
  if (r.vote) {
    return r.vote.status === "BACKED"
      ? t("mobile.chat.refVoteBacked", "Backed by the group")
      : r.vote.status === "REMOVED"
        ? t("mobile.chat.refVoteRemoved", "Taken out of the group")
        : t("mobile.chat.refVoteOpen", "Up for a group vote");
  }
  if (r.kind === "petition") return t("mobile.chat.refPetition", "Petition");
  return r.groupName ? t("mobile.chat.refMission", "Mission") : t("mobile.chat.refCampaign", "Campaign");
}

/** "1.4K signatures · closed", "82 supporters". */
export function refStats(r: M.ChatRef): string {
  const t = getT();
  if (r.vote?.status === "OPEN") {
    return t("mobile.chat.refVoteTally", "{count} of {needed} supports", { count: t.number(r.vote.support), needed: t.number(r.vote.needed) });
  }
  if (r.kind === "petition") {
    const sigs = t.plural("mobile.chat.refSignatures", r.signatureCount ?? 0, { one: "{count} signature", other: "{count} signatures" }, { count: compact(r.signatureCount ?? 0) });
    return [sigs, r.open ? null : t("mobile.chat.refClosed", "closed")].filter(Boolean).join(" · ");
  }
  if (r.mission) {
    const m = r.mission;
    const who = m.respondersNeeded
      ? t("mobile.missions.respondersOf", "{count} of {needed} responders", { count: compact(m.responderCount), needed: compact(m.respondersNeeded) })
      : t.plural("mobile.missions.responders", m.responderCount, { one: "{count} responder", other: "{count} responders" }, { count: compact(m.responderCount) });
    const when = m.startsAt ? t.date(m.startsAt, { weekday: "short", day: "numeric", month: "short" }) : null;
    return [who, when, r.open ? null : t("mobile.chat.refEnded", "ended")].filter(Boolean).join(" · ");
  }
  const people = t.plural("mobile.chat.refSupporters", r.supporterCount ?? 0, { one: "{count} supporter", other: "{count} supporters" }, { count: compact(r.supporterCount ?? 0) });
  return [people, r.open ? null : t("mobile.chat.refEnded", "ended")].filter(Boolean).join(" · ");
}

/** "Petition · 1.4K signatures": the picker's one-line meta and the a11y text. */
export const refKicker = (r: M.ChatRef) => `${refKind(r)} · ${refStats(r)}`;

export function openRef(r: Pick<M.ChatRef, "kind" | "slug">) {
  router.push(r.kind === "petition" ? `/petitions/${r.slug}` : `/campaigns/${r.slug}`);
}

export function RefCard({ r, width, onLongPress }: { r: M.ChatRef; width: number; onLongPress?: () => void }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const kicker = refKicker(r);
  const voting = r.vote?.status === "OPEN" ? r.vote : null;
  // A vote's bar shows supports against the two thirds needed; otherwise signatures against the goal.
  const pct = voting
    ? Math.min(1, voting.support / Math.max(1, voting.needed))
    : r.kind === "petition" && r.goal
      ? Math.min(1, (r.signatureCount ?? 0) / r.goal)
      : null;
  return (
    <Pressable
      onPress={() => openRef(r)}
      onLongPress={onLongPress}
      delayLongPress={300}
      accessibilityRole="link"
      accessibilityLabel={`${kicker}. ${r.title}`}
      accessibilityHint={r.kind === "petition" ? t("mobile.chat.refOpenPetition", "Opens the petition") : t("mobile.chat.refOpenCampaign", "Opens the campaign")}
      style={({ pressed }) => ({ ...card, width, padding: spacing.sm + 2, gap: spacing.sm, borderRadius: 16, opacity: pressed ? 0.85 : 1 })}
    >
      <View style={{ flexDirection: "row", gap: spacing.sm + 2, alignItems: "center" }}>
        <View style={{ width: 56 }}>
          <PhotoHero uri={r.coverUrl} fallbackId={r.id} aspectRatio={1} radius={12} alt="" thumb />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <Icon name={refIcon(r)} size={13} color={gold} />
            <AppText numberOfLines={1} style={{ flex: 1, fontSize: 11.5, lineHeight: 15, fontWeight: "700", color: gold, textTransform: "uppercase", letterSpacing: 0.4 }}>
              {refKind(r)}
            </AppText>
          </View>
          <AppText numberOfLines={3} style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700" }}>
            {r.title}
          </AppText>
          <AppText numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 16, color: colors.textMuted }}>
            {refStats(r)}
          </AppText>
        </View>
        <Icon name="chevron-right" size={18} color={gold} />
      </View>
      {pct !== null ? <ProgressBar value={voting ? pct : Math.max(pct, (r.signatureCount ?? 0) > 0 ? 0.03 : 0)} height={5} /> : null}
      {voting ? (
        <Pressable
          onPress={() => router.push(`/groups/${voting.groupSlug}`)}
          accessibilityRole="button"
          accessibilityLabel={t("mobile.chat.refVoteA11y", "Vote on {title} in the group", { title: r.title })}
          style={({ pressed }) => ({
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: spacing.xs,
            minHeight: 40,
            borderRadius: 12,
            backgroundColor: gold,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Icon name="how-to-vote" size={17} color={colors.onAccent} />
          <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", color: colors.onAccent }}>{t("mobile.chat.refVote", "Vote")}</AppText>
        </Pressable>
      ) : null}
    </Pressable>
  );
}

/** Picked-but-not-sent: icon, one-line title and a remove button. */
export function RefChip({ r, onRemove }: { r: M.ChatRef; onRemove: () => void }) {
  const { spacing, gold, radius } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.xs, paddingLeft: spacing.sm + 2, borderRadius: radius.pill, borderColor: alpha(gold, "66"), maxWidth: 260 }}>
      <Icon name={refIcon(r)} size={15} color={gold} />
      <AppText numberOfLines={1} style={{ flexShrink: 1, fontSize: 13, lineHeight: 17, fontWeight: "600" }}>
        {r.title}
      </AppText>
      <Pressable onPress={onRemove} accessibilityRole="button" accessibilityLabel={t("mobile.chat.refRemoveA11y", "Don't share {title}", { title: r.title })} style={{ width: 36, height: 36, alignItems: "center", justifyContent: "center" }}>
        <Icon name="close" size={15} />
      </Pressable>
    </View>
  );
}
