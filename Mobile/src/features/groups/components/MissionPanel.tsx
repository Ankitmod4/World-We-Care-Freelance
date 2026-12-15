/**
 * The mission part of a campaign's page, for a group's mission: how many
 * responders it has and asks for, when and where, the "I'll respond"
 * button, and who's coming. Missions take no donations.
 *
 * Who can respond (server: lib/groups.ts, rule 8): the group's members and
 * any verified responder. The list of names is only sent to the organiser,
 * the group's members and the responders.
 */
import { ScrollView, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { openVerification } from "@/features/cavalry";
import { campaignsApi, compact, contentKeys } from "@/features/content";
import { BigStatCard, TileRow } from "@/features/money/components/CauseKit";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, Card, Icon, SectionHeader, toast } from "@/ui";
import type { Content as C } from "@/types/api-types";
import { groupKeys } from "../hooks";

/** "Sat 20 Dec, 10:00 – 13:00", or both dates when it runs over a day. */
export function missionWhen(startsAt: string | null, endsAt: string | null): string | null {
  if (!startsAt) return null;
  const t = getT();
  const day = (iso: string) => t.date(iso, { weekday: "short", day: "numeric", month: "short" }).replace(/(\w+) (\d+)/, "$1\u00a0$2");
  // t.date always prints the date as well, so the time comes from toLocaleTimeString.
  // Non-breaking spaces keep "5:30 PM" (and "Dec 27") from splitting across lines.
  const nb = (x: string) => x.replace(/ /g, "\u00a0");
  const time = (iso: string) => {
    try {
      return nb(new Date(iso).toLocaleTimeString(t.locale, { hour: "numeric", minute: "2-digit" }));
    } catch {
      return nb(new Date(iso).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }));
    }
  };
  if (!endsAt) return `${day(startsAt)}, ${time(startsAt)}`;
  const sameDay = new Date(startsAt).toDateString() === new Date(endsAt).toDateString();
  return sameDay ? `${day(startsAt)}, ${time(startsAt)} – ${time(endsAt)}` : `${day(startsAt)}, ${time(startsAt)} – ${day(endsAt)}, ${time(endsAt)}`;
}

/** "3 of 6 responders" / "3 responders". */
export function respondersLine(count: number, needed: number | null | undefined): string {
  const t = getT();
  return needed
    ? t("mobile.missions.respondersOf", "{count} of {needed} responders", { count: compact(count), needed: compact(needed) })
    : t.plural("mobile.missions.responders", count, { one: "{count} responder", other: "{count} responders" }, { count: compact(count) });
}

export function MissionPanel({ campaign: c, mission: m, by }: { campaign: C.CampaignDetail; mission: C.MissionInfo; by: string | null }) {
  const { spacing, colors, gold } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const respond = useMutation({
    mutationFn: (want: boolean) => campaignsApi.respond(c.slug, want),
    onSuccess: (r) => {
      toast(
        r.responding
          ? t("mobile.missions.respondedToast", "You're in. The organiser has been told you're coming.")
          : t("mobile.missions.withdrewToast", "You're no longer responding."),
        "success",
      );
    },
    onError: (err) => toast(errorMessage(err), "error"),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: contentKeys.campaigns.detail(c.slug) });
      void qc.invalidateQueries({ queryKey: groupKeys.all });
    },
  });

  const when = missionWhen(m.startsAt, m.endsAt);
  const verified = Math.min(m.verifiedCount ?? 0, m.responderCount);
  const members = m.responderCount - verified;
  const verifiedText = t.plural("mobile.missions.verifiedCount", verified, { one: "{count} verified responder", other: "{count} verified responders" }, { count: compact(verified) });
  const membersText = t.plural("mobile.missions.memberCount", members, { one: "{count} group member", other: "{count} group members" }, { count: compact(members) });
  // A long list scrolls inside its card, so the page doesn't run on.
  const scrollList = m.responders.length > LIST_ROWS;
  const left = m.respondersNeeded != null ? Math.max(0, m.respondersNeeded - m.responderCount) : null;
  const group = c.group;

  const withdraw = async () => {
    const ok = await confirmAction({
      title: t("mobile.missions.withdrawTitle", "Can't make it?"),
      message: t("mobile.missions.withdrawMessage", "Your spot opens up for someone else, and you can respond again while there's room."),
      confirmText: t("mobile.missions.withdraw", "Withdraw"),
      destructive: true,
    });
    if (ok) respond.mutate(false);
  };

  return (
    <>
      <BigStatCard
        value={compact(m.responderCount)}
        label={
          m.respondersNeeded != null
            ? t("mobile.missions.ofNeeded", "of {needed} responders", { needed: compact(m.respondersNeeded) })
            : t.plural("mobile.missions.responderWord", m.responderCount, { one: "responder", other: "responders" })
        }
        progress={m.respondersNeeded ? Math.min(1, m.responderCount / m.respondersNeeded) : null}
        inner={m.respondersNeeded && verified ? { value: verified / m.respondersNeeded, color: colors.success } : null}
        legend={
          verified ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg, rowGap: spacing.xs }}>
              <LegendDot color={colors.success} text={verifiedText} />
              {members ? <LegendDot color={gold} text={membersText} /> : null}
            </View>
          ) : null
        }
        footer={[left ? t.plural("mobile.missions.spotsLeft", left, { one: "{count} spot left", other: "{count} spots left" }) : null, by].filter(Boolean).join(" · ") || null}
        accessibilityLabel={[respondersLine(m.responderCount, m.respondersNeeded), verified ? verifiedText : null, verified && members ? membersText : null, by].filter(Boolean).join(". ")}
      />

      <Card padding={spacing.md} style={{ gap: 0 }}>
        {when ? <TileRow icon="event" title={when} sub={t("mobile.missions.whenLabel", "When")} divider={!!m.meetingPlace} /> : null}
        {m.meetingPlace ? <TileRow icon="place" title={m.meetingPlace} sub={t("mobile.missions.whereLabel", "Where to meet")} /> : null}
      </Card>

      {c.status === "PUBLISHED" ? (
        <View style={{ gap: spacing.sm }}>
          {m.responding ? (
            <>
              <Button title={t("mobile.missions.youreResponding", "You're responding")} icon="check-circle" variant="tonal" accessibilityState={{ selected: true }} onPress={() => void withdraw()} accessibilityHint={t("mobile.missions.withdrawHint", "Tap if you can't make it")} />
              <AppText variant="caption" tone="muted" align="center">
                {t("mobile.missions.respondingHint", "Can't make it after all? Tap the button to give your spot back.")}
              </AppText>
            </>
          ) : m.block === null ? (
            <>
              <Button title={t("mobile.missions.respond", "I'll respond")} icon="volunteer-activism" loading={respond.isPending} onPress={() => respond.mutate(true)} />
              {m.verifiedResponder && !m.isOrganiser ? (
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
                  <Icon name="verified-user" size={15} color={gold} />
                  <AppText variant="caption" tone="muted">
                    {t("mobile.missions.asVerified", "You'll show as a verified responder")}
                  </AppText>
                </View>
              ) : null}
            </>
          ) : m.block === "FULL" ? (
            <Button title={t("mobile.missions.full", "All {count} spots filled", { count: compact(m.respondersNeeded ?? m.responderCount) })} icon="check-circle" variant="secondary" disabled onPress={() => undefined} />
          ) : m.block === "ENDED" ? (
            <AppText tone="muted" align="center">
              {t("mobile.missions.ended", "This mission has ended. Thank you to everyone who came.")}
            </AppText>
          ) : m.block === "OWN" ? (
            <AppText variant="caption" tone="muted" align="center">
              {t("mobile.missions.youRunIt", "You're running this mission. You'll get a notification each time someone responds.")}
            </AppText>
          ) : m.block === "NOT_ELIGIBLE" ? (
            <Card padding={spacing.lg} style={{ gap: spacing.sm }}>
              <AppText variant="cardTitle">{t("mobile.missions.whoTitle", "Who can respond")}</AppText>
              <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
                {group
                  ? t("mobile.missions.whoMessage", "Members of {group}, and verified responders. Join the group, or get verified as a responder, to come and help.", { group: group.name })
                  : t("mobile.missions.whoMessageNoGroup", "Members of the group, and verified responders.")}
              </AppText>
              <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                {group ? <Button title={t("mobile.missions.seeGroup", "See the group")} icon="groups" size="sm" onPress={() => router.push(`/groups/${group.slug}`)} /> : null}
                <Button title={t("mobile.cavalry.getVerified", "Get verified")} icon="verified-user" size="sm" variant="secondary" onPress={openVerification} />
              </View>
            </Card>
          ) : null}
        </View>
      ) : null}

      {m.responders.length ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={scrollList ? t("mobile.missions.whosComingCount", "Who's coming ({count})", { count: compact(m.responders.length) }) : t("mobile.missions.whosComing", "Who's coming")} />
          <Card padding={0} style={{ gap: 0, overflow: "hidden" }}>
            <ScrollView
              nestedScrollEnabled
              scrollEnabled={scrollList}
              showsVerticalScrollIndicator={scrollList}
              style={scrollList ? { maxHeight: LIST_ROWS * ROW_H + ROW_H / 2 } : undefined}
              contentContainerStyle={{ paddingHorizontal: spacing.md, paddingVertical: spacing.xs }}
              accessibilityLabel={scrollList ? t("mobile.missions.listA11y", "Responders, scroll for more") : undefined}
            >
            {m.responders.map((r, i) => (
              <View
                key={r.id}
                style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: ROW_H, paddingVertical: spacing.sm, borderTopWidth: i ? 1 : 0, borderTopColor: colors.borderSoft }}
                accessible
                accessibilityLabel={[r.name, r.verified ? t("mobile.missions.verifiedResponder", "Verified responder") : null].filter(Boolean).join(". ")}
              >
                <Avatar uri={r.avatar} name={r.name} size={36} />
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{r.name}</AppText>
                  {r.verified ? (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
                      <Icon name="verified-user" size={14} color={gold} />
                      <AppText style={{ fontSize: 12.5, lineHeight: 16, color: gold, fontWeight: "600" }}>{t("mobile.missions.verifiedResponder", "Verified responder")}</AppText>
                    </View>
                  ) : null}
                </View>
              </View>
            ))}
            </ScrollView>
          </Card>
        </View>
      ) : null}
    </>
  );
}

/** Rows shown before the list scrolls; half of the next row peeks out to show there's more. */
const LIST_ROWS = 5;
const ROW_H = 58;

function LegendDot({ color, text }: { color: string; text: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: color }} />
      <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 18 }}>
        {text}
      </AppText>
    </View>
  );
}
