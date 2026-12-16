/**
 * "Verified first responder" and "Verified rescue organisation" on a
 * member's profile (GET /api/user/cavalry/profile/[userId]). Only what
 * the Rescue and First Responders screens already show: training,
 * experience, the organisation they named, availability and country.
 * Never documents, legal name, date of birth, address or skills notes.
 * Nothing at all for members who aren't verified.
 */
import { View } from "react-native";
import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { countryLabel } from "@/features/places";
import { verifyLabels } from "@/features/verification";
import { useT, type TFunction } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, GroupHeading, Icon, StatusPill, useCardLook } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";
import { useCavalryProfile } from "../api";

const opt = (t: TFunction, k: string | null) => (k && verifyLabels.options[k] ? t.msg(verifyLabels.options[k]) : null);

function since(iso: string | null, locale: string): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return null;
  try {
    return d.toLocaleDateString(locale, { month: "long", year: "numeric" });
  } catch {
    return d.toLocaleDateString("en", { month: "long", year: "numeric" });
  }
}

function Fact({ label, value }: { label: string; value: string | null }) {
  const { spacing } = useTheme();
  if (!value) return null;
  return (
    <View style={{ gap: 2, minWidth: 140, flexGrow: 1, flexBasis: 140, paddingRight: spacing.sm }}>
      <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, fontWeight: "600" }}>
        {label}
      </AppText>
      <AppText style={{ fontSize: 14, lineHeight: 19 }}>{value}</AppText>
    </View>
  );
}

export function CavalryOnProfile({ userId }: { userId: string }) {
  const q = useCavalryProfile(userId);
  const d = q.data;
  if (!d || (!d.responder && !d.organization)) return null;
  return (
    <>
      {d.responder ? <ResponderPart r={d.responder} /> : null}
      {d.organization ? <OrganizationPart o={d.organization} /> : null}
    </>
  );
}

function ResponderPart({ r }: { r: Cv.ProfileResponder }) {
  const { spacing, gold } = useTheme();
  const t = useT();
  const card = useCardLook();
  const when = since(r.verifiedAt, t.locale);
  return (
    <View style={{ gap: spacing.sm }}>
      <GroupHeading label={t("mobile.cavalry.profile.responderHeading", "Verified first responder")} />
      <View style={[card, { padding: spacing.md + 2, gap: spacing.md }]}>
        <View style={{ flexDirection: "row", gap: spacing.sm + 2, alignItems: "flex-start" }}>
          <Icon name="verified-user" size={22} color={gold} />
          <View style={{ flex: 1, gap: 4 }}>
            <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "600" }}>
              {t("mobile.cavalry.profile.responderTitle", "Identity and qualifications checked by the team")}
            </AppText>
            {when ? (
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                {t("mobile.cavalry.profile.verifiedSince", "Verified since {date}", { date: when })}
              </AppText>
            ) : null}
            {r.availableNow ? (
              <View style={{ flexDirection: "row" }}>
                <StatusPill label={t("mobile.cavalry.profile.availableNow", "Available now")} color={statusColors.success} />
              </View>
            ) : null}
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: spacing.sm }}>
          <Fact label={t("mobile.cavalry.profile.training", "Skills and training")} value={r.training.length ? r.training.map((k) => opt(t, k) ?? k).join(", ") : null} />
          <Fact
            label={t("mobile.cavalry.profile.experience", "Experience")}
            value={r.yearsExperience != null ? t.plural("mobile.cavalry.profile.years", r.yearsExperience, { one: "{count} year", other: "{count} years" }) : null}
          />
          <Fact label={t("mobile.cavalry.profile.affiliation", "Organisation")} value={r.organization} />
          <Fact label={t("mobile.cavalry.profile.availability", "Usually available")} value={opt(t, r.availability)} />
          <Fact label={t("mobile.cavalry.profile.country", "Country")} value={r.country ? [r.country.emojiFlag, countryLabel(r.country, t.locale)].filter(Boolean).join(" ") : null} />
          <Fact
            label={t("mobile.cavalry.profile.helped", "Helped resolve")}
            value={t.plural("mobile.cavalry.profile.requests", r.helpedCount, { one: "{count} request or incident", other: "{count} requests and incidents" })}
          />
        </View>
        <Button
          title={t("mobile.cavalry.profile.respondersLink", "First Responders")}
          icon="verified-user"
          variant="secondary"
          size="sm"
          onPress={() => router.push("/cavalry/responders" as Href)}
          style={{ alignSelf: "flex-start" }}
        />
      </View>
    </View>
  );
}

function OrganizationPart({ o }: { o: Cv.ProfileOrganization }) {
  const { spacing, gold } = useTheme();
  const t = useT();
  const card = useCardLook();
  const when = since(o.verifiedAt, t.locale);
  const line = [
    opt(t, o.orgType),
    o.country ? [o.country.emojiFlag, countryLabel(o.country, t.locale)].filter(Boolean).join(" ") : null,
    when ? t("mobile.cavalry.profile.verifiedSince", "Verified since {date}", { date: when }) : null,
  ]
    .filter(Boolean)
    .join(" · ");
  return (
    <View style={{ gap: spacing.sm }}>
      <GroupHeading label={t("mobile.cavalry.profile.orgHeading", "Verified rescue organisation")} />
      <View style={[card, { padding: spacing.md + 2, gap: spacing.md }]}>
        <View style={{ flexDirection: "row", gap: spacing.sm + 2, alignItems: "flex-start" }}>
          <Icon name="verified-user" size={22} color={gold} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "600" }}>{o.name}</AppText>
            {line ? (
              <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
                {line}
              </AppText>
            ) : null}
          </View>
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: spacing.sm }}>
          <Fact label={t("mobile.cavalry.profile.orgOpen", "Open requests")} value={t.number(o.openCount)} />
          <Fact label={t("mobile.cavalry.profile.orgCompleted", "Completed")} value={t.number(o.completedCount)} />
        </View>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {o.website ? (
            <Button
              title={t("mobile.cavalry.profile.website", "Website")}
              icon="open-in-new"
              variant="secondary"
              size="sm"
              onPress={() => void WebBrowser.openBrowserAsync(o.website as string).catch(() => undefined)}
            />
          ) : null}
          <Button title={t("mobile.cavalry.profile.rescueLink", "Rescue")} icon="volunteer-activism" variant="secondary" size="sm" onPress={() => router.push("/cavalry/rescue" as Href)} />
        </View>
      </View>
    </View>
  );
}
