/**
 * Cavalry: Rescue and First Responders (GET /api/user/cavalry).
 * Top to bottom: the emergency card (tap a number to call), "Get verified"
 * for members who aren't a verified responder or organisation, the Rescue
 * and First Responders sections (categories → Live filtered by that
 * category, streams on air, Go live when a category allows you, and the
 * open help requests / incident reports with "See all" and "Ask for help" /
 * "Report an incident"), the Cavalry chat rooms, and the verified organisations with the responder count.
 * Refreshed every 30 s and on pull.
 */
import { Pressable, ScrollView, View } from "react-native";
import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { AidRequestCard, BROADCAST_RULE_NOTE, EmergencyCard, FALLBACK_EMERGENCY, GetVerifiedCard, REQUEST_SECTION, SECTIONS, VerifiedOnlyNote, useCavalryHub } from "@/features/cavalry";
import { memberCount, RoomEmoji, roomColor, useTierStyles } from "@/features/chat";
import { LiveCard } from "@/features/live";
import { countryLabel } from "@/features/places";
import { verifyLabels } from "@/features/verification";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, Chip, Emoji, ErrorView, GroupHeading, Icon, IconButton, ListRow, LoadingView, Page, SectionHeader, useCardLook, usePageGutter } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";

/** Live cards scroll sideways at this width. */
const CARD_WIDTH = 210;

/** A section's open help requests (Rescue) or incident reports (First Responders): count, the most urgent, See all, and the ask button. */
function RequestsBlock({ section }: { section: Cv.Section }) {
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
      {recent.length ? (
        recent.map((r) => <AidRequestCard key={r.id} item={r} compact onPress={() => router.push({ pathname: "/cavalry/requests/[id]", params: { id: r.id } } as Href)} />)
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

/** One of the two live sections: categories, streams on air, Go live or the "verified only" note. */
function LiveSection({ section, signedIn }: { section: Cv.Section; signedIn: boolean }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const gutter = usePageGutter();
  const t = useT();
  const labels = SECTIONS[section.section];
  const title = t.msg(labels.title);
  const allowed = section.categories.filter((c) => c.canBroadcast === true);
  const refused = section.categories.find((c) => c.canBroadcast === false) ?? section.categories[0];

  const goLive = () => {
    // One category you may use → preselect it in the picker.
    const only = allowed.length === 1 ? allowed[0] : undefined;
    router.push(only ? { pathname: "/live/new", params: { category: only.id } } : "/live/new");
  };

  return (
    <View style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xs }}>
        <SectionHeader title={title} emoji={labels.emoji} />
        <AppText variant="caption" tone="muted">
          {t.msg(labels.blurb)}
        </AppText>
      </View>

      {section.categories.length ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityLabel={t("mobile.cavalry.categoriesA11y", "{section} categories", { section: title })}>
          {section.categories.map((c) => (
            <Chip
              key={c.id}
              label={c.name}
              emoji={c.emoji ?? undefined}
              count={c.liveCount || undefined}
              accessibilityLabel={t.plural("mobile.cavalry.categoryA11y", c.liveCount, { one: "{name}, {count} live. Open in Live", other: "{name}, {count} live. Open in Live" }, { name: c.name })}
              onPress={() => router.push({ pathname: "/live", params: { category: c.slug } })}
            />
          ))}
        </View>
      ) : (
        <AppText variant="caption" tone="muted">
          {t("mobile.cavalry.noCategories", "No categories here yet.")}
        </AppText>
      )}

      {section.live.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ marginHorizontal: -gutter }}
          contentContainerStyle={{ paddingHorizontal: gutter, gap: spacing.md - 2 }}
          accessibilityLabel={t("mobile.cavalry.liveInA11y", "Live in {section}", { section: title })}
        >
          {section.live.map((s) => (
            <View key={s.id} style={{ width: CARD_WIDTH }}>
              <LiveCard stream={s} onPress={() => router.push(`/live/${s.slug}`)} />
            </View>
          ))}
        </ScrollView>
      ) : (
        <View style={{ ...card, flexDirection: "row", alignItems: "center", gap: spacing.sm + 2, padding: spacing.md + 2 }}>
          <Emoji size={22} color={gold}>
            {labels.emoji}
          </Emoji>
          <AppText variant="caption" tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
            {t.msg(labels.empty)}
          </AppText>
        </View>
      )}

      {allowed.length ? (
        <Button
          title={t("mobile.cavalry.goLiveIn", "Go live in {section}", { section: title })}
          icon="sensors"
          size="sm"
          variant="aurora"
          onPress={goLive}
          style={{ alignSelf: "flex-start" }}
        />
      ) : refused ? (
        <VerifiedOnlyNote text={t.msg(BROADCAST_RULE_NOTE[refused.broadcastRule])} signedIn={signedIn} />
      ) : null}

      <RequestsBlock section={section} />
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
    </View>
  );
}

export default function CavalryScreen() {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const tiers = useTierStyles();
  const q = useCavalryHub();
  const hub = q.data;
  const signedIn = !!hub?.me.signedIn;
  const verified = !!hub?.me.cavalryVerified;

  const header = {
    area: "live" as const,
    title: t("mobile.cavalry.title", "Cavalry"),
    subtitle: t("mobile.cavalry.subtitle", "Rescue and first responders"),
  };

  if (!hub) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {/* The emergency numbers matter most: show the card even when the hub can't load. */}
        {q.isError ? <EmergencyCard emergency={FALLBACK_EMERGENCY} /> : null}
        {q.isError ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : <LoadingView />}
      </Page>
    );
  }

  return (
    <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <EmergencyCard emergency={hub.emergency} />

      {signedIn && !verified ? <GetVerifiedCard /> : null}

      {hub.sections.map((s) => (
        <LiveSection key={s.section} section={s} signedIn={signedIn} />
      ))}

      <View style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <SectionHeader title={t("mobile.cavalry.roomsTitle", "Cavalry chat rooms")} emoji="🛡️" />
          <AppText variant="caption" tone="muted">
            {verified
              ? t("mobile.cavalry.roomsVerified", "Rooms for verified first responders and rescue organisations to coordinate.")
              : t("mobile.cavalry.roomsLocked", "Rooms for verified first responders and rescue organisations. You can join once you're verified.")}
          </AppText>
        </View>
        {hub.rooms.length ? (
          <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
            {hub.rooms.map((r, i) => (
              <ListRow
                key={r.slug}
                title={r.name}
                subtitle={[r.description, memberCount(t, r.memberCount)].filter(Boolean).join(" · ")}
                leading={<RoomEmoji emoji={r.emoji} color={roomColor(r.color, tiers.CAVALRY.color)} size={42} />}
                onPress={() => router.push(`/chatrooms/${r.slug}`)}
                divider={i < hub.rooms.length - 1}
              />
            ))}
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.cavalry.noRooms", "There are no Cavalry rooms yet.")}
          </AppText>
        )}
      </View>

      <View style={{ gap: spacing.md }}>
        <View style={{ gap: spacing.xs }}>
          <SectionHeader title={t("mobile.cavalry.orgsTitle", "Verified organisations")} emoji="🤝" />
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs + 2 }}>
            <Icon name="groups" size={16} color={gold} />
            <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
              {t.plural(
                "mobile.cavalry.responderCount",
                hub.responderCount,
                { one: "{count} verified first responder on World We Care", other: "{count} verified first responders on World We Care" },
                { count: t.number(hub.responderCount) },
              )}
            </AppText>
          </View>
        </View>
        {hub.organizations.length ? (
          <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
            {hub.organizations.map((o, i) => (
              <OrganizationRow key={o.userId} org={o} divider={i < hub.organizations.length - 1} />
            ))}
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.cavalry.noOrgs", "No organisations have been verified yet.")}
          </AppText>
        )}
      </View>
    </Page>
  );
}
