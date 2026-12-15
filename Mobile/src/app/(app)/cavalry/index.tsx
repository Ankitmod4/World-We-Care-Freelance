/**
 * Cavalry: Rescue and First Responders (GET /api/user/cavalry).
 * Top to bottom: the emergency card (someone in danger comes first; tap a
 * number to call), a box each for Rescue and First Responders that opens
 * its own screen, then help requests, incident reports, the Cavalry chat
 * rooms and the verified organisations, and "Get verified" for members who
 * aren't a verified responder or organisation. Refreshed every 30 s and on
 * pull.
 */
import { View } from "react-native";
import { EmergencyCard, FALLBACK_EMERGENCY, GetVerifiedCard, useCavalryHub } from "@/features/cavalry";
import { OrganizationsBlock, RequestsBlock, RoomsBlock, SectionDoor } from "@/features/cavalry/components/HubParts";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { ErrorView, LoadingView, Page, useTileMinWidth } from "@/ui";

export default function CavalryScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const q = useCavalryHub();
  const hub = q.data;
  const doorWidth = useTileMinWidth(300);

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

  const signedIn = hub.me.signedIn;
  const verified = hub.me.cavalryVerified;

  return (
    <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <EmergencyCard emergency={hub.emergency} />

      {/* Side by side on a tablet, stacked on a phone. */}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
        {hub.sections.map((s) => (
          <View key={s.section} style={{ flexGrow: 1, flexBasis: doorWidth }}>
            <SectionDoor section={s} responderCount={hub.responderCount} />
          </View>
        ))}
      </View>

      {hub.sections.map((s) => (
        <RequestsBlock key={s.section} section={s} big />
      ))}

      <RoomsBlock rooms={hub.rooms} verified={verified} />

      <OrganizationsBlock organizations={hub.organizations} responderCount={hub.responderCount} />

      {signedIn && !verified ? <GetVerifiedCard /> : null}
    </Page>
  );
}
