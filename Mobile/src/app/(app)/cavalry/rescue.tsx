/**
 * Rescue (requirement 3.1), GET /api/user/cavalry/section/rescue.
 * Ask for help or post a volunteer opportunity, the four areas Rescue is
 * for (homeless people, food, animals, vulnerable families), live
 * broadcasts, help requests (also in the member's country), volunteer
 * opportunities, the member's own activity, where donations go, the
 * verified organisations and how to help safely. Refreshed every 30 s.
 */
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { CavalryNotice, EmergencyCard, FALLBACK_EMERGENCY, GetVerifiedCard, useCavalrySection } from "@/features/cavalry";
import { Block, KindTiles, OrganizationsBlock, OtherKinds, RequestList, RequestsBlock, RulesBox, SectionLive, StatTiles, liveSummary, tileLive } from "@/features/cavalry/components/HubParts";
import { CompletedBlock } from "@/features/cavalry/components/CompletedBlock";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Button, ErrorView, LoadingView, Page } from "@/ui";

const ask = (extra: Record<string, string> = {}) => router.push({ pathname: "/cavalry/requests/new", params: { section: "RESCUE", ...extra } } as Href);

export default function RescueScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const q = useCavalrySection("RESCUE");
  const page = q.data;

  const header = {
    area: "live" as const,
    back: true,
    title: t("mobile.cavalry.rescue.title", "Rescue"),
    subtitle: t("mobile.cavalry.rescue.subtitle", "Helping people and animals in distress"),
  };

  if (!page) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {q.isError ? <EmergencyCard emergency={FALLBACK_EMERGENCY} /> : null}
        {q.isError ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : <LoadingView />}
      </Page>
    );
  }

  const { me } = page;
  const a = me.activity;
  const tiles = [
    { kind: "SHELTER", title: t("mobile.cavalry.rescue.homelessTitle", "Homeless people"), blurb: t("mobile.cavalry.rescue.homeless", "A bed for the night, a warm place, a way back.") },
    { kind: "FOOD", title: t("mobile.cavalry.rescue.foodTitle", "Food distribution"), blurb: t("mobile.cavalry.rescue.food", "Food runs, food banks and community feeding programmes.") },
    { kind: "ANIMAL", title: t("mobile.cavalry.rescue.animalsTitle", "Animals"), blurb: t("mobile.cavalry.rescue.animals", "Feeding and rescuing animals in distress.") },
    { kind: "COMMUNITY", title: t("mobile.cavalry.rescue.vulnerableTitle", "Vulnerable people and families"), blurb: t("mobile.cavalry.rescue.vulnerable", "Shopping, lifts, company and a hand for people who are struggling.") },
  ];

  return (
    <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <EmergencyCard emergency={page.emergency} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title={t("mobile.cavalry.req.askForHelp", "Ask for help")} icon="volunteer-activism" onPress={() => ask()} />
        <Button title={t("mobile.cavalry.rescue.postVolunteer", "Post a volunteer opportunity")} icon="groups" variant="secondary" onPress={() => ask({ volunteers: "1" })} />
      </View>

      <Block title={t("mobile.cavalry.rescue.liveTitle", "Live from rescues")} blurb={liveSummary(t, page) ?? t("mobile.cavalry.rescue.liveBlurb", "Rescue and community support, live as it happens.")} emoji="📣">
        <SectionLive page={page} />
      </Block>

      <Block title={t("mobile.cavalry.rescue.focusTitle", "What Rescue is for")} blurb={t("mobile.cavalry.rescue.focusBlurb", "Tap one to see who needs help, or ask for it.")} emoji="🛟">
        <KindTiles section="RESCUE" tiles={tiles} openByKind={page.openByKind} live={tileLive(page)} />
        <OtherKinds section="RESCUE" kinds={["CLOTHING", "MEDICAL", "TRANSPORT", "SUPPLIES", "ELDERLY", "OTHER"]} openByKind={page.openByKind} />
      </Block>

      <RequestsBlock section={page.view} />

      {page.local.country ? (
        <Block title={t("mobile.cavalry.section.nearTitle", "In {country}", { country: page.local.country.name })} blurb={t("mobile.cavalry.rescue.nearBlurb", "Open requests where you are, most urgent first.")} emoji="📍">
          <RequestList items={page.local.items} empty={t("mobile.cavalry.rescue.nearNone", "No open requests in your country right now.")} />
        </Block>
      ) : null}

      <Block
        title={t("mobile.cavalry.rescue.volunteerTitle", "Volunteer opportunities")}
        blurb={t("mobile.cavalry.rescue.volunteerBlurb", "Requests still short of helpers. Offer to help and the person who posted it will accept or decline.")}
        emoji="🤝"
        action={{ label: t("mobile.cavalry.rescue.postOne", "Post one"), onPress: () => ask({ volunteers: "1" }) }}
      >
        <RequestList items={page.volunteering} empty={t("mobile.cavalry.rescue.volunteerNone", "Nobody is asking for volunteers right now.")} />
      </Block>

      <CompletedBlock section="RESCUE" completed={page.completed} />

      {a ? (
        <Block
          title={t("mobile.cavalry.activity.title", "Your activity")}
          emoji="✅"
          action={{ label: t("mobile.cavalry.activity.mine", "My posts"), onPress: () => router.push({ pathname: "/cavalry/requests", params: { section: "RESCUE", mine: "1" } } as Href) }}
        >
          <StatTiles
            stats={[
              { n: a.posted, label: t("mobile.cavalry.activity.posted", "Requests you posted") },
              { n: a.helping, label: t("mobile.cavalry.activity.helping", "Helping with now") },
              { n: a.helped, label: t("mobile.cavalry.activity.helped", "Helped to finish") },
              { n: a.updates, label: t("mobile.cavalry.activity.updates", "Updates you shared") },
            ]}
          />
          <Button
            title={t("mobile.cavalry.activity.volunteering", "Where I'm helping")}
            variant="ghost"
            size="sm"
            icon="volunteer-activism"
            onPress={() => router.push({ pathname: "/cavalry/requests", params: { section: "RESCUE", volunteering: "1" } } as Href)}
            style={{ alignSelf: "flex-start" }}
          />
        </Block>
      ) : null}

      <CavalryNotice tone="gold" icon="volunteer-activism" title={t("mobile.cavalry.rescue.supportTitle", "Support verified work")}>
        {t("mobile.cavalry.rescue.supportBodyRequests", "Donations in Rescue go only to verified first responders and rescue organisations: through the Donate button on their broadcasts and on the requests they post. Never send money to anyone privately.")}
      </CavalryNotice>

      <OrganizationsBlock organizations={page.organizations} responderCount={null} />

      <RulesBox
        title={t("mobile.cavalry.rescue.rulesTitle", "Helping safely")}
        items={[
          t("mobile.cavalry.rescue.rule1", "Your safety comes first. Don't go into unsafe buildings, water or traffic."),
          t("mobile.cavalry.rescue.rule2", "Ask before filming or photographing anyone, and never show children's faces or anyone's address."),
          t("mobile.cavalry.rescue.rule3", "Meet in public places and tell someone where you are going."),
          t("mobile.cavalry.rescue.rule4", "Approach injured or frightened animals with care, and call a vet or rescue group."),
          t("mobile.cavalry.rescue.rule5", "Give only to verified people and organisations. Report anything that looks wrong."),
        ]}
      />

      {me.signedIn && !me.cavalryVerified ? <GetVerifiedCard /> : null}
    </Page>
  );
}
