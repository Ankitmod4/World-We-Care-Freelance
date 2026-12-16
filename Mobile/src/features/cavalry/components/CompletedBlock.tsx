/**
 * Completed activities on a section screen (PDF 3.1 "track completed
 * rescue activities"): totals, then the latest few resolved. Closed
 * without being resolved is counted apart and has its own link, so a
 * withdrawn request never reads as a rescue done.
 */
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Button } from "@/ui";
import type { Cavalry as Cv, MessagingLive as L } from "@/types/api-types";
import { Block, RequestList, StatTiles } from "./HubParts";

export function CompletedBlock({ section, completed }: { section: L.CavalrySection; completed: Cv.SectionPageResponse["completed"] | undefined }) {
  const { spacing } = useTheme();
  const t = useT();
  if (!completed) return null;
  const rescue = section === "RESCUE";
  const s = completed.stats;
  const list = (status: "completed" | "closed") => router.push({ pathname: "/cavalry/requests", params: { section, status } } as Href);

  return (
    <Block
      title={rescue ? t("mobile.cavalry.completed.title", "Completed rescue activities") : t("mobile.cavalry.completed.titleResponders", "Resolved incidents")}
      blurb={t("mobile.cavalry.completed.blurb", "Requests marked resolved, and the members who helped get them there.")}
      emoji="🏁"
      action={{ label: t("mobile.cavalry.completed.seeAll", "See all"), onPress: () => list("completed") }}
    >
      <StatTiles
        stats={[
          { n: s.completed, label: rescue ? t("mobile.cavalry.completed.requests", "Requests completed") : t("mobile.cavalry.completed.incidents", "Incidents resolved") },
          { n: s.completedThisMonth, label: t("mobile.cavalry.completed.thisMonth", "Completed this month") },
          { n: s.helpers, label: rescue ? t("mobile.cavalry.completed.helpers", "Volunteers who helped") : t("mobile.cavalry.completed.responders", "Responders who helped") },
          { n: s.closed, label: t("mobile.cavalry.completed.closed", "Closed without being resolved") },
        ]}
      />
      <RequestList items={completed.recent} empty={t("mobile.cavalry.completed.none", "Nothing has been marked resolved yet.")} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title={t("mobile.cavalry.completed.seeClosed", "See closed")} variant="ghost" size="sm" icon="archive" onPress={() => list("closed")} />
      </View>
    </Block>
  );
}
