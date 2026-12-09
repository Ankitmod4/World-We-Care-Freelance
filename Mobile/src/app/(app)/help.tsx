/**
 * Get help now: the "Having a hard day?" tile on Home and the Me hub open it.
 * Mirrors the website's /help page: urgent help first, then someone to talk
 * to, a support room, and counselling places nearby.
 *
 *  - Call emergency services: the local number for the chosen country (112 when unknown).
 *  - Talk to a counsellor: a free national 24/7 line where there is one
 *    (US 988, UK and Ireland 116 123, like the website), else findahelpline.com.
 *  - Open {support room}: the busiest SUPPORT chat room (yours first), else browse rooms.
 *  - Counselling near me: Places filtered to counselling, naming the first one found.
 *
 * The country starts as the member's own (settings) and can be changed here
 * for this screen only. Nothing on this screen is posted or shared.
 */
import { useMemo, useState } from "react";
import { Linking, Pressable, View } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { CountryPicker, useCountries } from "@/features/auth";
import { useChatRooms } from "@/features/chat";
import { countryLabel, usePlaces } from "@/features/places";
import { useSettings } from "@/features/settings";
import { getT, useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { ART, AppText, Button, ListRow, Page, toast } from "@/ui";

/** Emergency numbers we are sure of; 112 reaches emergency services from most mobile phones elsewhere. */
const EMERGENCY: Readonly<Record<string, string>> = {
  US: "911",
  CA: "911",
  MX: "911",
  PH: "911",
  GB: "999",
  KE: "999",
  AU: "000",
  NZ: "111",
};

/** Free national lines, open day and night (the same ones the website's /help lists). */
const HOTLINES: Readonly<Record<string, { number: string; name: string }>> = {
  US: { number: "988", name: "988 Suicide & Crisis Lifeline" },
  GB: { number: "116123", name: "Samaritans" },
  IE: { number: "116123", name: "Samaritans" },
};

async function dial(number: string) {
  try {
    await Linking.openURL(`tel:${number}`);
  } catch {
    toast(getT()("mobile.help.cantDial", "This device can't make calls. Dial {number} from a phone.", { number }), "info");
  }
}

export default function GetHelpScreen() {
  const { spacing, radius } = useTheme();
  const t = useT();
  const settings = useSettings();
  const countries = useCountries();
  const [chosen, setChosen] = useState<string | null>(null);
  const countryId = chosen ?? settings.data?.settings.countryId ?? "";
  const country = countries.data?.find((c) => c.id === countryId);
  const code = country?.code?.toUpperCase() ?? "";
  const emergency = EMERGENCY[code] ?? "112";
  const hotline = HOTLINES[code];

  /* the support room: one you're in first, then the busiest */
  const rooms = useChatRooms();
  const room = useMemo(
    () =>
      [...(rooms.data ?? [])]
        .filter((r) => r.tier === "SUPPORT")
        .sort((a, b) => (a.isMember !== b.isMember ? (a.isMember ? -1 : 1) : b.memberCount - a.memberCount))[0] ?? null,
    [rooms.data],
  );

  /* counselling places in the country */
  const places = usePlaces({ types: ["COUNSELLING"], donorOnly: false, countryId, stateId: "", q: "", saved: false });
  const place = places.places[0] ?? null;

  const talk = () => {
    if (hotline) void dial(hotline.number);
    else void WebBrowser.openBrowserAsync("https://findahelpline.com");
  };

  const countryName = country ? countryLabel(country, t.locale) : null;

  return (
    <Page area="chat" title={t("mobile.help.title", "Get help now")} close back>
      {/* hero */}
      <View style={{ borderRadius: 26, overflow: "hidden", minHeight: 153, boxShadow: "0 18px 40px -18px rgba(103,72,233,0.55)" }}>
        <Image source={ART.lighthouse} style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" contentPosition="right" accessibilityIgnoresInvertColors />
        <LinearGradient
          colors={["rgba(16,13,36,0.88)", "rgba(16,13,36,0.55)", "rgba(16,13,36,0.15)"]}
          locations={[0, 0.55, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        />
        <View style={{ paddingHorizontal: spacing.lg + 2, paddingTop: spacing.lg + 2, paddingBottom: spacing.lg + 4, gap: spacing.sm }}>
          <CountryPicker
            value={countryId}
            onChange={setChosen}
            renderTrigger={({ open }) => (
              <Pressable
                onPress={open}
                accessibilityRole="button"
                accessibilityLabel={countryName ? t("mobile.help.countryA11y", "Help for {country}. Change country", { country: countryName }) : t("mobile.help.chooseCountryA11y", "Choose your country for local numbers")}
                hitSlop={spacing.sm}
                style={({ pressed }) => ({ alignSelf: "flex-start", opacity: pressed ? 0.7 : 1 })}
              >
                <AppText style={{ fontSize: 11.5, lineHeight: 15, fontWeight: "600", letterSpacing: 2, color: "#F0CB82", textTransform: "uppercase" }}>
                  {countryName ? t("mobile.help.countryChange", "{country} · Change", { country: countryName }) : t("mobile.help.chooseCountry", "Choose your country")}
                </AppText>
              </Pressable>
            )}
          />
          <AppText variant="hero" style={{ color: "#ffffff", fontSize: 25, lineHeight: 27 }} accessibilityRole="header">
            {t("mobile.help.heroTitle", "You don't have to get through this alone.")}
          </AppText>
          <AppText style={{ color: "rgba(255,255,255,0.88)", fontSize: 14, lineHeight: 18.5 }}>{t("mobile.help.heroBody", "Everything here is free and private. Nothing you do on this screen is shared.")}</AppText>
        </View>
      </View>

      <Button
        variant="danger"
        icon="call"
        title={t("mobile.help.callEmergency", "Call emergency services")}
        accessibilityLabel={t("mobile.help.callEmergencyA11y", "Call emergency services, {number}", { number: emergency })}
        onPress={() => void dial(emergency)}
        style={{ minHeight: 48, borderRadius: radius.xl }}
      />

      <View>
        <ListRow
          icon="call"
          title={t("mobile.help.talk", "Talk to a counsellor")}
          subtitle={hotline ? t("mobile.help.talkLine", "{name} · free · confidential · 24/7", { name: hotline.name }) : t("mobile.help.talkHint", "Free · confidential · 24/7")}
          accessibilityHint={hotline ? t("mobile.help.talkCallHint", "Calls {number}", { number: hotline.number }) : t("mobile.help.talkFindHint", "Opens a directory of free helplines in your country")}
          onPress={talk}
          divider
        />
        <ListRow
          icon="chat-bubble-outline"
          title={room ? t("mobile.help.openRoom", "Open {room}", { room: room.name }) : t("mobile.help.supportRooms", "Find a support room")}
          subtitle={
            room && room.memberCount > 0
              ? t.plural("mobile.help.roomMembers", room.memberCount, { one: "{count} person here", other: "{count} people here" }, { count: t.number(room.memberCount) })
              : t("mobile.help.supportRoomsHint", "Talk with people who get it")
          }
          onPress={() => router.push(room ? `/chatrooms/${room.slug}` : "/chatrooms")}
          divider
        />
        <ListRow
          icon="place"
          title={t("mobile.help.nearMe", "Counselling near me")}
          subtitle={place ? [place.name, place.city].filter(Boolean).join(" · ") : t("mobile.help.nearMeHint", "Free and low-cost support nearby")}
          onPress={() => router.push({ pathname: "/places", params: { category: "counselling" } })}
        />
      </View>
    </Page>
  );
}
