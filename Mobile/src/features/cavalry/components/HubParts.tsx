/**
 * Pieces shared by the Cavalry hub and its two section screens (Rescue,
 * First Responders): the section boxes on the hub, a section's live
 * categories and broadcasts, its open requests, the chat rooms and the
 * verified organisations, and the small helpers the section screens use
 * (stat tiles, kind tiles, bullet rules).
 */
import type { ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { memberCount, RoomEmoji, roomColor, useTierStyles } from "@/features/chat";
import { LivePill, LiveRail } from "@/features/live";
import { countryLabel } from "@/features/places";
import { verifyLabels } from "@/features/verification";
import { useT } from "@/lib/i18n";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, Chip, Emoji, GroupHeading, Icon, IconButton, ListRow, SectionHeader, useCardLook, useTileMinWidth } from "@/ui";
import type { Cavalry as Cv, MessagingLive as L } from "@/types/api-types";
import { BROADCAST_RULE_NOTE, kindMeta, REQUEST_SECTION, SECTIONS } from "../labels";
import { AidRequestCard } from "./AidRequestCard";
import { VerifiedOnlyNote } from "./Notices";
import { DonateButton } from "@/features/money";

/** Live cards scroll sideways at this width. */
const CARD_WIDTH = 210;

export const sectionPath = (s: L.CavalrySection): Href => (s === "RESCUE" ? "/cavalry/rescue" : "/cavalry/responders") as Href;
const openRequest = (id: string) => router.push({ pathname: "/cavalry/requests/[id]", params: { id } } as Href);

/* ── the two boxes on the hub ─────────────────────────────── */

/** Rescue or First Responders on the hub: what it is for, what is happening now, and the way in. */
export function SectionDoor({ section, responderCount }: { section: Cv.Section; responderCount: number }) {
  const { spacing, gold, radius, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const rescue = section.section === "RESCUE";
  const live = section.categories.reduce((n, c) => n + c.liveCount, 0);
  const open = section.requests.open;
  const title = rescue ? t("mobile.cavalry.door.rescue", "Rescue") : t("mobile.cavalry.door.responders", "First Responders");
  const facts = [
    t.plural("mobile.cavalry.door.live", live, { one: "{count} live now", other: "{count} live now" }, { count: t.number(live) }),
    rescue
      ? t.plural("mobile.cavalry.door.openRequests", open, { one: "{count} open help request", other: "{count} open help requests" }, { count: t.number(open) })
      : t.plural("mobile.cavalry.door.openIncidents", open, { one: "{count} open incident", other: "{count} open incidents" }, { count: t.number(open) }),
    ...(rescue
      ? []
      : [t.plural("mobile.cavalry.door.responderCount", responderCount, { one: "{count} verified responder", other: "{count} verified responders" }, { count: t.number(responderCount) })]),
  ];
  return (
    <Pressable
      onPress={() => router.push(sectionPath(section.section))}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.cavalry.door.a11y", "{title}. {facts}. Open", { title, facts: facts.join(", ") })}
      style={({ pressed }) => ({ ...card, padding: spacing.lg, gap: spacing.sm + 2, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <View style={{ width: 48, height: 48, borderRadius: radius.lg, alignItems: "center", justifyContent: "center", backgroundColor: alpha(rescue ? statusColors.gold : statusColors.danger, "22") }}>
          <Emoji size={24} color={rescue ? gold : statusColors.danger}>
            {rescue ? "🛟" : "🚑"}
          </Emoji>
        </View>
        <AppText variant="title" style={{ flex: 1, fontSize: 22, lineHeight: 28 }}>
          {title}
        </AppText>
        <Icon name="chevron-right" size={20} color={gold} />
      </View>
      <AppText variant="caption" tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
        {rescue
          ? t("mobile.cavalry.door.rescueBlurb", "Helping homeless people, food distribution, feeding and rescuing animals, and supporting vulnerable people and families.")
          : t("mobile.cavalry.door.respondersBlurb", "Disasters, accidents, emergency rescue and community safety, with verified responders and reports anyone can make.")}
      </AppText>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs + 2 }}>
        {facts.map((f) => (
          <View key={f} style={{ paddingHorizontal: spacing.sm + 2, paddingVertical: 5, borderRadius: radius.pill, backgroundColor: alpha(statusColors.neutral, "1F") }}>
            <AppText variant="caption" style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "600" }}>
              {f}
            </AppText>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

/* ── a section's requests ────────────────────────────────── */

/**
 * A section's open help requests (Rescue) or incident reports (First
 * Responders): count, the most urgent, See all, and the ask button.
 * `big` puts it under a section heading with a line about it (the hub).
 */
export function RequestsBlock({ section, big = false }: { section: Cv.Section; big?: boolean }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const words = REQUEST_SECTION[section.section];
  const { open, recent } = section.requests;
  const seeAll = () => router.push({ pathname: "/cavalry/requests", params: { section: section.section } } as Href);
  const ask = () => router.push({ pathname: "/cavalry/requests/new", params: { section: section.section } } as Href);
  const rescue = section.section === "RESCUE";

  return (
    <View style={{ gap: spacing.sm + 2 }}>
      {big ? (
        <View style={{ gap: spacing.xs }}>
          <SectionHeader
            title={`${rescue ? t("mobile.cavalry.hub.helpRequests", "Help requests") : t("mobile.cavalry.hub.incidentReports", "Incident reports")} · ${t.number(open)}`}
            emoji={words.emoji}
            actionLabel={t("mobile.cavalry.req.seeAll", "See all")}
            onAction={seeAll}
          />
          <AppText variant="caption" tone="muted">
            {rescue
              ? t("mobile.cavalry.hub.helpRequestsBlurb", "People, families and animals who need a hand, and the volunteers helping.")
              : t("mobile.cavalry.hub.incidentReportsBlurb", "Incidents members have reported. Verified responders can respond; anyone can report.")}
          </AppText>
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <View style={{ flex: 1 }}>
            <GroupHeading label={t.msg(words.recentTitle)} count={open} />
          </View>
          <Button
            title={t("mobile.cavalry.req.seeAll", "See all")}
            variant="ghost"
            size="sm"
            onPress={seeAll}
            accessibilityLabel={t("mobile.cavalry.req.seeAllA11y", "See all {title}", { title: t.msg(words.recentTitle) })}
          />
        </View>
      )}
      {recent.length ? (
        recent.map((r) => <AidRequestCard key={r.id} item={r} compact onPress={() => openRequest(r.id)} />)
      ) : (
        <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, padding: spacing.md + 2 }}>
          <Emoji size={22} color={gold}>
            {words.emoji}
          </Emoji>
          <AppText variant="caption" tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
            {rescue
              ? t("mobile.cavalry.req.hubEmptyRescue", "No open help requests right now.")
              : t("mobile.cavalry.req.hubEmptyIncident", "No open incident reports right now.")}
          </AppText>
        </View>
      )}
      <Button title={t.msg(words.ask)} icon={rescue ? "volunteer-activism" : "emergency"} size="sm" variant={rescue ? "tonal" : "danger"} onPress={ask} style={{ alignSelf: "flex-start" }} />
    </View>
  );
}

/** A plain list of request cards, or a line saying there are none. */
export function RequestList({ items, empty }: { items: Cv.AidRequestCard[]; empty: string }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  if (!items.length) {
    return (
      <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, padding: spacing.md + 2 }}>
        <Icon name="check-circle-outline" size={20} color={gold} />
        <AppText variant="caption" tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
          {empty}
        </AppText>
      </View>
    );
  }
  return (
    <View style={{ gap: spacing.sm + 2 }}>
      {items.map((r) => (
        <AidRequestCard key={r.id} item={r} compact onPress={() => openRequest(r.id)} />
      ))}
    </View>
  );
}

/* ── a section's live categories ─────────────────────────── */

/**
 * What's live in a section, a row per category (the PDF's categories:
 * animal rescue, food distribution, accidents…), busiest first, each with
 * "See all" on Live. Then "Go live" with the section's main category
 * picked, or why this member can't.
 */
export function SectionLive({ page }: { page: Cv.SectionPageResponse }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const labels = SECTIONS[page.section];
  const title = t.msg(labels.title);
  const categories = page.view.categories;
  const allowed = categories.filter((c) => c.canBroadcast === true);
  const main = allowed[0];
  const refused = categories.find((c) => c.canBroadcast === false) ?? categories[0];
  const rows = page.liveRows ?? [];

  return (
    <View style={{ gap: spacing.lg }}>
      {rows.length ? (
        rows.map((r) => (
          <LiveRail
            key={r.category.id}
            section={{ categoryId: r.category.id, total: r.total, streams: r.streams }}
            category={r.category}
            cardWidth={CARD_WIDTH}
            onSeeAll={(slug) => router.push({ pathname: "/live", params: { category: slug } })}
          />
        ))
      ) : (
        <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, padding: spacing.md + 2 }}>
          <Emoji size={22} color={gold}>
            {labels.emoji}
          </Emoji>
          <AppText variant="caption" tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
            {page.section === "RESCUE"
              ? t("mobile.cavalry.rescue.liveEmpty", "Nobody is live right now. Broadcasts show up here the moment they start, sorted by what they're about: food runs, animal rescues, shelters and more.")
              : t("mobile.cavalry.resp.liveEmpty", "Nobody is live right now. Broadcasts show up here the moment they start, sorted by what they're about: disasters, accidents, rescues and more.")}
          </AppText>
        </View>
      )}

      {main ? (
        <Button
          title={t("mobile.cavalry.goLiveIn", "Go live in {section}", { section: title })}
          icon="sensors"
          size="sm"
          variant="aurora"
          // The main category first; the picker shows the rest of the section beside it.
          onPress={() => router.push({ pathname: "/live/new", params: { category: main.slug } })}
          style={{ alignSelf: "flex-start" }}
        />
      ) : refused ? (
        <VerifiedOnlyNote text={t.msg(BROADCAST_RULE_NOTE[refused.broadcastRule])} signedIn={page.me.signedIn} />
      ) : null}
    </View>
  );
}

/** "5 live now, 158 watching." under a live block's title, or null when nobody is. */
export function liveSummary(t: ReturnType<typeof useT>, page: Cv.SectionPageResponse): string | null {
  const rows = page.liveRows ?? [];
  const live = rows.reduce((n, r) => n + r.total, 0);
  if (!live) return null;
  const watching = rows.reduce((n, r) => n + r.category.viewerCount, 0);
  return t("mobile.cavalry.section.liveSummary", "{live} live now, {watching} watching.", { live: t.number(live), watching: t.number(watching) });
}

/** Per tile kind: its live category, how many are on air and whether this member may go live there. */
export type TileLive = Record<string, { slug: string; liveCount: number; canBroadcast: boolean | null }>;
export function tileLive(page: Cv.SectionPageResponse): TileLive {
  const out: TileLive = {};
  for (const [kind, l] of Object.entries(page.liveByKind ?? {})) {
    const c = page.view.categories.find((x) => x.slug === l.slug);
    out[kind] = { ...l, canBroadcast: c?.canBroadcast ?? null };
  }
  return out;
}

/* ── rooms and organisations ─────────────────────────────── */

export function RoomsBlock({ rooms, verified }: { rooms: Cv.Room[]; verified: boolean }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const tiers = useTierStyles();
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <SectionHeader title={t("mobile.cavalry.roomsTitle", "Cavalry chat rooms")} emoji="🛡️" />
        <AppText variant="caption" tone="muted">
          {verified
            ? t("mobile.cavalry.roomsVerified", "Rooms for verified first responders and rescue organisations to coordinate.")
            : t("mobile.cavalry.roomsLocked", "Rooms for verified first responders and rescue organisations. You can join once you're verified.")}
        </AppText>
      </View>
      {rooms.length ? (
        <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
          {rooms.map((r, i) => (
            <ListRow
              key={r.slug}
              title={r.name}
              subtitle={[r.description, memberCount(t, r.memberCount)].filter(Boolean).join(" · ")}
              leading={<RoomEmoji emoji={r.emoji} color={roomColor(r.color, tiers.CAVALRY.color)} size={42} />}
              onPress={() => router.push(`/chatrooms/${r.slug}`)}
              divider={i < rooms.length - 1}
            />
          ))}
        </View>
      ) : (
        <AppText variant="caption" tone="muted">
          {t("mobile.cavalry.noRooms", "There are no Cavalry rooms yet.")}
        </AppText>
      )}
    </View>
  );
}

/** A verified organisation: avatar, name, type and country (opens the profile), and its website. */
function OrganizationRow({ org, divider }: { org: Cv.Organization; divider: boolean }) {
  const { colors, spacing, scheme, gold } = useTheme();
  const t = useT();
  const type = org.orgType ? verifyLabels.options[org.orgType] : undefined;
  const country = org.country ? [org.country.emojiFlag, countryLabel(org.country, t.locale)].filter(Boolean).join(" ") : null;
  const subtitle = [type ? t.msg(type) : null, country].filter(Boolean).join(" · ");
  const website = org.website;
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
      <Pressable
        onPress={() => router.push(`/u/${org.userId}`)}
        accessibilityRole="link"
        accessibilityLabel={t("mobile.cavalry.orgA11y", "{name}. Open profile", { name: org.name })}
        style={({ pressed }) => ({ flex: 1, flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.md - 2, opacity: pressed ? 0.7 : 1 })}
      >
        <Avatar uri={org.avatarUrl} name={org.name} size={42} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <AppText style={{ flexShrink: 1, fontSize: 15, lineHeight: 20, fontWeight: "600" }}>{org.name}</AppText>
            <Icon name="verified" size={15} color={gold} />
          </View>
          {subtitle ? (
            <AppText variant="caption" tone="muted">
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </Pressable>
      {website ? (
        <IconButton icon="language" label={t("mobile.cavalry.openWebsite", "Open {name}'s website", { name: org.name })} tone="glass" onPress={() => void WebBrowser.openBrowserAsync(website)} />
      ) : null}
      {/* PDF 3.1: donations go to verified organisations (hidden while payments are off). */}
      <DonateButton kind="member" id={org.userId} name={org.name} variant="tonal" title={t("mobile.cavalry.orgDonate", "Donate")} />
    </View>
  );
}

/** Verified organisations, with the responder count when given. */
export function OrganizationsBlock({ organizations, responderCount }: { organizations: Cv.Organization[]; responderCount: number | null }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <SectionHeader title={t("mobile.cavalry.orgsTitle", "Verified organisations")} emoji="🤝" />
        {responderCount !== null ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs + 2 }}>
            <Icon name="groups" size={16} color={gold} />
            <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
              {t.plural(
                "mobile.cavalry.responderCount",
                responderCount,
                { one: "{count} verified first responder on World We Care", other: "{count} verified first responders on World We Care" },
                { count: t.number(responderCount) },
              )}
            </AppText>
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.cavalry.orgsBlurb", "Rescue groups, shelters and charities the team has checked.")}
          </AppText>
        )}
      </View>
      {organizations.length ? (
        <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
          {organizations.map((o, i) => (
            <OrganizationRow key={o.userId} org={o} divider={i < organizations.length - 1} />
          ))}
        </View>
      ) : (
        <AppText variant="caption" tone="muted">
          {t("mobile.cavalry.noOrgs", "No organisations have been verified yet.")}
        </AppText>
      )}
    </View>
  );
}

/* ── helpers for the section screens ─────────────────────── */

/** A heading with an optional line under it, then its content. */
export function Block({ title, blurb, emoji, action, children }: { title: string; blurb?: string; emoji?: string; action?: { label: string; onPress: () => void }; children: ReactNode }) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <SectionHeader title={title} emoji={emoji} actionLabel={action?.label} onAction={action?.onPress} />
        {blurb ? (
          <AppText variant="caption" tone="muted">
            {blurb}
          </AppText>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/**
 * The kinds a section is for, as tiles: what each covers, how many are
 * open; tap to see them, or "Ask"/"Report" to add one.
 */
export function KindTiles({
  section,
  tiles,
  openByKind,
  live = {},
}: {
  section: L.CavalrySection;
  tiles: Array<{ kind: string; blurb: string; title?: string }>;
  openByKind: Record<string, number>;
  live?: TileLive;
}) {
  const { spacing, gold, radius, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  const minWidth = useTileMinWidth(150);
  const rescue = section === "RESCUE";
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm + 2 }}>
      {tiles.map(({ kind, blurb, title }) => {
        const k = kindMeta(section, kind);
        const name = title ?? t.msg(k.label);
        const open = openByKind[kind] ?? 0;
        const l = live[kind];
        const count = rescue
          ? t.plural("mobile.cavalry.section.openRequests", open, { one: "{count} open", other: "{count} open" }, { count: t.number(open) })
          : t.plural("mobile.cavalry.section.openReports", open, { one: "{count} open", other: "{count} open" }, { count: t.number(open) });
        return (
          <View key={kind} style={{ ...card, flexGrow: 1, flexBasis: minWidth, padding: spacing.md, gap: spacing.sm }}>
            <Pressable
              onPress={() => router.push({ pathname: "/cavalry/requests", params: { section, kind } } as Href)}
              accessibilityRole="button"
              accessibilityLabel={t("mobile.cavalry.section.kindA11y", "{name}, {count}. See them", { name, count })}
              style={({ pressed }) => ({ gap: spacing.xs + 2, flexGrow: 1, transform: [{ scale: pressed ? motion.pressScale.card : 1 }] })}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
                <View style={{ width: 38, height: 38, borderRadius: radius.md, alignItems: "center", justifyContent: "center", backgroundColor: alpha(statusColors.gold, "1F") }}>
                  <Emoji size={20} color={gold}>
                    {k.emoji}
                  </Emoji>
                </View>
                <AppText style={{ flex: 1, fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{name}</AppText>
              </View>
              {l && l.liveCount > 0 ? (
                <Pressable
                  onPress={() => router.push({ pathname: "/live", params: { category: l.slug } })}
                  accessibilityRole="button"
                  accessibilityLabel={t("mobile.cavalry.section.watchLiveA11y", "{count} live in {name}. Watch", { count: t.number(l.liveCount), name })}
                  hitSlop={6}
                  style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: spacing.xs + 2, alignSelf: "flex-start", opacity: pressed ? 0.7 : 1 })}
                >
                  <LivePill small />
                  <AppText variant="caption" style={{ fontWeight: "700", fontSize: 13 }}>
                    {t("mobile.cavalry.section.nLive", "{n} live", { n: t.number(l.liveCount) })}
                  </AppText>
                </Pressable>
              ) : null}
              <AppText variant="caption" tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                {blurb}
              </AppText>
              <AppText variant="caption" style={{ color: gold, fontWeight: "700", fontSize: 13 }}>
                {count}
              </AppText>
            </Pressable>
            <Button
              title={rescue ? t("mobile.cavalry.section.ask", "Ask for help") : t("mobile.cavalry.section.report", "Report")}
              variant="ghost"
              size="sm"
              onPress={() => router.push({ pathname: "/cavalry/requests/new", params: { section, kind } } as Href)}
              accessibilityLabel={
                rescue
                  ? t("mobile.cavalry.section.askA11y", "Ask for help with {name}", { name })
                  : t("mobile.cavalry.section.reportA11y", "Report {name}", { name })
              }
              style={{ alignSelf: "flex-start", marginLeft: -spacing.sm }}
            />
            {l?.canBroadcast ? (
              <Button
                title={t("mobile.cavalry.section.goLive", "Go live")}
                icon="sensors"
                variant="ghost"
                size="sm"
                onPress={() => router.push({ pathname: "/live/new", params: { category: l.slug } })}
                accessibilityLabel={t("mobile.cavalry.section.goLiveA11y", "Go live in {name}", { name })}
                style={{ alignSelf: "flex-start", marginLeft: -spacing.sm, marginTop: -spacing.sm }}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

/** The rest of a section's kinds as chips (tap to see them), so nothing is out of reach. */
export function OtherKinds({ section, kinds, openByKind }: { section: L.CavalrySection; kinds: string[]; openByKind: Record<string, number> }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {kinds.map((kind) => {
        const k = kindMeta(section, kind);
        return (
          <Chip
            key={kind}
            label={t.msg(k.label)}
            emoji={k.emoji}
            count={openByKind[kind] || undefined}
            onPress={() => router.push({ pathname: "/cavalry/requests", params: { section, kind } } as Href)}
          />
        );
      })}
    </View>
  );
}

/** Numbers in a 2×2 grid ("Your activity"). */
export function StatTiles({ stats }: { stats: Array<{ n: number; label: string }> }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const minWidth = useTileMinWidth(130);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm + 2 }}>
      {stats.map((s) => (
        <View key={s.label} accessible accessibilityLabel={`${s.label}: ${s.n}`} style={{ ...card, flexGrow: 1, flexBasis: minWidth, padding: spacing.md, gap: 4 }}>
          <AppText variant="title" style={{ fontSize: 26, lineHeight: 30 }}>
            {t.number(s.n)}
          </AppText>
          <AppText variant="caption" tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {s.label}
          </AppText>
        </View>
      ))}
    </View>
  );
}

/** A tinted box of one-line rules ("Safety first", "Helping safely"). */
export function RulesBox({ title, items, tone = "neutral", icon = "info-outline" }: { title: string; items: string[]; tone?: keyof typeof statusColors; icon?: "info-outline" | "warning-amber" | "verified-user" }) {
  const { spacing, radius } = useTheme();
  const status = useStatusColors();
  return (
    <View accessibilityRole="summary" style={{ gap: spacing.sm, padding: spacing.md + 2, borderRadius: radius.lg, backgroundColor: alpha(statusColors[tone], "1A") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name={icon} size={18} color={status.text[tone]} />
        <AppText style={{ flex: 1, fontWeight: "700", fontSize: 16, color: status.text[tone] }}>{title}</AppText>
      </View>
      {items.map((i) => (
        <View key={i} style={{ flexDirection: "row", gap: spacing.sm }}>
          <View style={{ width: 5, height: 5, borderRadius: 3, marginTop: 8, backgroundColor: status.text[tone] }} />
          <AppText style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>{i}</AppText>
        </View>
      ))}
    </View>
  );
}
