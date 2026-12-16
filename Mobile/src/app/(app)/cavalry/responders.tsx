/**
 * First Responders (requirement 3.2), GET /api/user/cavalry/section/responders.
 * Safety first (call the emergency number, never confront anyone), report an
 * incident, the kinds of incident, the member's responder profile with its
 * "Available now" switch (or how to become a verified responder), live
 * broadcasts, open incidents, the member's activity, the verified
 * responders and who may do what. Refreshed every 30 s.
 */
import { Pressable, View } from "react-native";
import { router, type Href } from "expo-router";
import { EmergencyCard, FALLBACK_EMERGENCY, openVerification, useCavalrySection, useSetAvailability } from "@/features/cavalry";
import { Block, KindTiles, OtherKinds, RequestList, RequestsBlock, RulesBox, SectionLive, StatTiles, liveSummary, tileLive } from "@/features/cavalry/components/HubParts";
import { CompletedBlock } from "@/features/cavalry/components/CompletedBlock";
import { clockTime } from "@/features/messages";
import { countryLabel } from "@/features/places";
import { verifyLabels } from "@/features/verification";
import { useT, type TFunction } from "@/lib/i18n";
import { alpha, statusColors, useStatusColors, useTheme } from "@/theme";
import { AppText, Avatar, Button, ErrorView, LoadingView, Page, Toggle, useCardLook } from "@/ui";
import type { Cavalry as Cv } from "@/types/api-types";

const report = (extra: Record<string, string> = {}) =>
  router.push({ pathname: "/cavalry/requests/new", params: { section: "FIRST_RESPONDERS", ...extra } } as Href);

function trainingText(t: TFunction, training: string[]): string {
  return training.map((k) => (verifyLabels.options[k] ? t.msg(verifyLabels.options[k]) : k)).join(", ");
}

function usualText(t: TFunction, v: string | null): string | null {
  return v && verifyLabels.options[v] ? t.msg(verifyLabels.options[v]) : null;
}

function years(t: TFunction, n: number | null): string | null {
  return n === null ? null : t.plural("mobile.cavalry.resp.years", n, { one: "{count} year", other: "{count} years" }, { count: t.number(n) });
}

function AvailablePill() {
  const { spacing, radius } = useTheme();
  const status = useStatusColors();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: alpha(statusColors.success, "22") }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: status.text.success }} />
      <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: status.text.success }}>{t("mobile.cavalry.resp.availableNow", "Available now")}</AppText>
    </View>
  );
}

/** One verified responder: opens their profile. */
function ResponderRow({ r, divider }: { r: Cv.Responder; divider: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const facts = [years(t, r.yearsExperience), r.organization, r.country ? [r.country.emojiFlag, countryLabel(r.country, t.locale)].filter(Boolean).join(" ") : null].filter(Boolean).join(" · ");
  const usual = usualText(t, r.availability);
  return (
    <Pressable
      onPress={() => router.push(`/u/${r.userId}`)}
      accessibilityRole="link"
      accessibilityLabel={[r.name, r.availableUntil ? t("mobile.cavalry.resp.availableNow", "Available now") : null, trainingText(t, r.training), facts].filter(Boolean).join(". ")}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "flex-start",
        gap: spacing.md,
        paddingVertical: spacing.md,
        opacity: pressed ? 0.7 : 1,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      })}
    >
      <Avatar uri={r.avatarUrl} name={r.name} size={44} />
      <View style={{ flex: 1, gap: 3 }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
          <AppText style={{ fontSize: 15.5, lineHeight: 20, fontWeight: "700" }}>{r.name}</AppText>
          {r.availableUntil ? <AvailablePill /> : null}
        </View>
        {r.training.length ? <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }}>{trainingText(t, r.training)}</AppText> : null}
        {facts ? (
          <AppText variant="caption" tone="muted">
            {facts}
          </AppText>
        ) : null}
        {usual ? (
          <AppText variant="caption" tone="muted">
            {usual}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

/** The member's own responder profile, with the "Available now" switch. */
function ResponderProfile({ r }: { r: Cv.ResponderSelf }) {
  const { spacing, gold, colors } = useTheme();
  const card = useCardLook();
  const t = useT();
  const set = useSetAvailability();
  const on = !!r.availableUntil && new Date(r.availableUntil).getTime() > Date.now();
  const rows = [
    { k: t("mobile.cavalry.resp.training", "Training"), v: r.training.length ? trainingText(t, r.training) : null },
    { k: t("mobile.cavalry.resp.experience", "Experience"), v: years(t, r.yearsExperience) },
    { k: t("mobile.cavalry.resp.organisation", "Organisation"), v: r.organization },
    { k: t("mobile.cavalry.resp.usually", "Usually available"), v: usualText(t, r.availability) },
    { k: t("mobile.cavalry.resp.skills", "Skills"), v: r.skills },
  ].filter((x): x is { k: string; v: string } => !!x.v);

  return (
    <Block
      title={t("mobile.cavalry.resp.profileTitle", "Your responder profile")}
      blurb={t("mobile.cavalry.resp.profileBlurb", "Verified by the team. Others see your name, training, experience, organisation and availability.")}
      emoji="🛡️"
    >
      <View style={{ ...card, padding: spacing.md + 2, gap: spacing.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
          <Avatar uri={r.avatarUrl} name={r.name} size={46} />
          <View style={{ flex: 1, gap: 2 }}>
            <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }}>{t("mobile.cavalry.resp.availableNow", "Available now")}</AppText>
            <AppText variant="caption" tone="muted">
              {on
                ? t("mobile.cavalry.resp.availableUntil", "On until {time}", { time: clockTime(r.availableUntil!, t).replace(/ /g, "\u00a0") })
                : t("mobile.cavalry.resp.notAvailable", "Off. Switch on when you can help.")}
            </AppText>
          </View>
          <Toggle value={on} disabled={set.isPending} onValueChange={(v) => set.mutate(v)} accessibilityLabel={t("mobile.cavalry.resp.availableNow", "Available now")} />
        </View>
        {set.isError ? (
          <AppText variant="caption" style={{ color: statusColors.danger }}>
            {t("mobile.cavalry.resp.switchFailed", "That didn't work. Try again.")}
          </AppText>
        ) : null}
        <AppText variant="caption" tone="muted">
          {t("mobile.cavalry.resp.switchHint", "Turns itself off after 12 hours, so nobody is shown as available by mistake.")}
        </AppText>
        {rows.length ? (
          <View style={{ gap: spacing.sm + 2, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md }}>
            {rows.map((x) => (
              <View key={x.k} style={{ gap: 2 }}>
                <AppText style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: gold }}>{x.k}</AppText>
                <AppText style={{ fontSize: 14.5, lineHeight: 20 }}>{x.v}</AppText>
              </View>
            ))}
          </View>
        ) : null}
        <Button title={t("mobile.cavalry.resp.update", "Update in Verification")} icon="verified-user" variant="ghost" size="sm" onPress={openVerification} style={{ alignSelf: "flex-start", marginLeft: -spacing.sm }} />
      </View>
    </Block>
  );
}

/** How registration works, for a member who isn't a verified responder. */
function BecomeResponder({ signedIn }: { signedIn: boolean }) {
  const { spacing, gold, radius } = useTheme();
  const card = useCardLook();
  const t = useT();
  const steps = [
    t("mobile.cavalry.resp.step1", "Apply with your training, years of experience, organisation, skills and when you're usually available."),
    t("mobile.cavalry.resp.step2", "Upload your ID and a qualification. They're seen only by the team."),
    t("mobile.cavalry.resp.step3", "The team checks who you are and what you're trained for. You must be 18 or over."),
    t("mobile.cavalry.resp.step4", "Once approved, you can go live here, respond to incidents, share updates and join the Cavalry rooms."),
  ];
  return (
    <Block
      title={t("mobile.cavalry.resp.becomeTitle", "Become a verified responder")}
      blurb={t("mobile.cavalry.resp.becomeBlurb", "For paramedics, firefighters, nurses, search and rescue, veterans and other trained people.")}
      emoji="🛡️"
    >
      <View style={{ ...card, padding: spacing.md + 2, gap: spacing.md }}>
        {steps.map((s, i) => (
          <View key={s} style={{ flexDirection: "row", gap: spacing.md }}>
            <View style={{ width: 28, height: 28, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: alpha(statusColors.gold, "26") }}>
              <AppText style={{ fontSize: 13, fontWeight: "700", color: gold }}>{i + 1}</AppText>
            </View>
            <AppText variant="caption" tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
              {s}
            </AppText>
          </View>
        ))}
        <Button
          title={t("mobile.cavalry.resp.apply", "Apply to be verified")}
          icon="verified-user"
          onPress={signedIn ? openVerification : () => router.push("/login" as Href)}
          style={{ alignSelf: "flex-start" }}
        />
      </View>
    </Block>
  );
}

export default function RespondersScreen() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useCavalrySection("FIRST_RESPONDERS");
  const page = q.data;

  const header = {
    area: "live" as const,
    back: true,
    title: t("mobile.cavalry.resp.title", "First Responders"),
    subtitle: t("mobile.cavalry.resp.subtitle", "Emergency response and community safety"),
  };

  if (!page) {
    return (
      <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
        {q.isError ? <EmergencyCard emergency={FALLBACK_EMERGENCY} /> : null}
        {q.isError ? <ErrorView error={q.error} onRetry={() => void q.refetch()} /> : <LoadingView />}
      </Page>
    );
  }

  const { me, emergency } = page;
  const a = me.activity;
  const number = emergency.fallback ? [emergency.general, emergency.alternate].filter(Boolean).join(" / ") : emergency.general;
  const tiles = [
    { kind: "NATURAL_DISASTER", blurb: t("mobile.cavalry.resp.kNatural", "Floods, storms, earthquakes and wildfires: where help is needed.") },
    { kind: "ACCIDENT", blurb: t("mobile.cavalry.resp.kAccident", "Road and other accidents, and help for those involved.") },
    { kind: "RESCUE_OPERATION", blurb: t("mobile.cavalry.resp.kRescue", "Search and rescue and other emergency operations.") },
    { kind: "ANIMAL_EMERGENCY", blurb: t("mobile.cavalry.resp.kAnimal", "Animals trapped, injured or in danger.") },
    { kind: "COMMUNITY_SAFETY", blurb: t("mobile.cavalry.resp.kSafety", "Hazards and risks to report before someone gets hurt.") },
    { kind: "CRIME", blurb: t("mobile.cavalry.resp.kCrime", "Document from a safe distance only. Never confront anyone.") },
    { kind: "CORRUPTION", blurb: t("mobile.cavalry.resp.kCorruption", "Corruption and public accountability, with facts you can show.") },
    { kind: "PUBLIC_UPDATE", title: t("mobile.cavalry.resp.kUpdateTitle", "Emergency awareness"), blurb: t("mobile.cavalry.resp.kUpdate", "Warnings and public updates people need to know.") },
  ];

  return (
    <Page {...header} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <RulesBox
        tone="danger"
        icon="warning-amber"
        title={t("mobile.cavalry.resp.safetyTitle", "Safety first")}
        items={[
          t("mobile.cavalry.resp.safety1", "If anyone is hurt or in danger, call {number} before anything else.", { number: number ?? "112" }),
          t("mobile.cavalry.resp.safety2", "Never confront criminals, gangs or armed people. Move away and call the police."),
          t("mobile.cavalry.resp.safety3", "Film only from a safe place, and never get in the way of the emergency services."),
          t("mobile.cavalry.resp.safety4", "Don't show victims' or children's faces, or anyone's address."),
          t("mobile.cavalry.resp.safety5", "Restricted response activities are only for verified responders."),
        ]}
      />

      <EmergencyCard emergency={emergency} />

      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Button title={t("mobile.cavalry.req.reportIncident", "Report an incident")} icon="emergency" variant="danger" onPress={() => report()} />
        {!me.verified.includes("RESPONDER") ? (
          <Button title={t("mobile.cavalry.resp.becomeShort", "Become a responder")} icon="verified-user" variant="secondary" onPress={me.signedIn ? openVerification : () => router.push("/login" as Href)} />
        ) : null}
      </View>

      <Block title={t("mobile.cavalry.resp.liveTitle", "Live from responders")} blurb={liveSummary(t, page) ?? t("mobile.cavalry.resp.liveBlurb", "Emergency updates and reporting from verified responders.")} emoji="🚑">
        <SectionLive page={page} />
      </Block>

      <Block title={t("mobile.cavalry.resp.kindsTitle", "What you can report")} blurb={t("mobile.cavalry.resp.kindsBlurb", "Anyone can report. Verified responders can respond and share updates.")} emoji="📢">
        <KindTiles section="FIRST_RESPONDERS" tiles={tiles} openByKind={page.openByKind} live={tileLive(page)} />
        <OtherKinds section="FIRST_RESPONDERS" kinds={["FIRE", "MEDICAL_EMERGENCY", "MISSING_PERSON", "OTHER"]} openByKind={page.openByKind} />
      </Block>

      {me.responder ? <ResponderProfile r={me.responder} /> : <BecomeResponder signedIn={me.signedIn} />}

      <RequestsBlock section={page.view} />

      {page.local.country && page.local.items.length ? (
        <Block title={t("mobile.cavalry.section.nearTitle", "In {country}", { country: page.local.country.name })} blurb={t("mobile.cavalry.resp.nearBlurb", "Open incidents where you are, most urgent first.")} emoji="📍">
          <RequestList items={page.local.items} empty="" />
        </Block>
      ) : null}

      <CompletedBlock section="FIRST_RESPONDERS" completed={page.completed} />

      {a ? (
        <Block
          title={t("mobile.cavalry.activity.title", "Your activity")}
          emoji="✅"
          action={{ label: t("mobile.cavalry.activity.mine", "My posts"), onPress: () => router.push({ pathname: "/cavalry/requests", params: { section: "FIRST_RESPONDERS", mine: "1" } } as Href) }}
        >
          <StatTiles
            stats={[
              { n: a.posted, label: t("mobile.cavalry.activity.reported", "Incidents you reported") },
              { n: a.helping, label: t("mobile.cavalry.activity.responding", "Responding to now") },
              { n: a.helped, label: t("mobile.cavalry.activity.resolved", "Resolved with you") },
              { n: a.updates, label: t("mobile.cavalry.activity.updates", "Updates you shared") },
            ]}
          />
        </Block>
      ) : null}

      <Block
        title={t("mobile.cavalry.resp.listTitle", "Verified responders")}
        blurb={
          page.availableNow > 0
            ? t("mobile.cavalry.resp.listBlurbAvailable", "{count} verified, {available} available now.", { count: t.number(page.responderCount), available: t.number(page.availableNow) })
            : t("mobile.cavalry.resp.listBlurb", "{count} verified by the team: identity and qualifications checked.", { count: t.number(page.responderCount) })
        }
        emoji="👪"
      >
        {page.responders.length ? (
          <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
            {page.responders.map((r, i) => (
              <ResponderRow key={r.userId} r={r} divider={i < page.responders.length - 1} />
            ))}
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.cavalry.resp.listNone", "No verified responders yet.")}
          </AppText>
        )}
      </Block>

      <RulesBox
        title={t("mobile.cavalry.resp.rulesTitle", "Who can do what")}
        icon="verified-user"
        items={[
          t("mobile.cavalry.resp.rule1", "Everyone: report incidents, ask for help, watch, comment and report a broadcast."),
          t("mobile.cavalry.resp.rule2", "Verified responders: go live here, respond to incidents, share emergency updates and join the Cavalry rooms."),
          t("mobile.cavalry.resp.rule3", "World We Care doesn't send anyone and isn't an emergency service. Responders act on their own training, within the law and their organisation's rules."),
          t("mobile.cavalry.resp.rule4", "Broadcasts and reports that put people in danger are removed straight away, and accounts can be suspended."),
        ]}
      />
    </Page>
  );
}
