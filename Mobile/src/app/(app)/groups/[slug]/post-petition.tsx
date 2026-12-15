/**
 * Post a petition into a group. The member picks one of the live petitions
 * (their own first), can add a line on why, and posts it: that opens the
 * members' vote, and the group backs it once two thirds of its members
 * support it (server: lib/groups.ts, rule 6). One post a week per member
 * per group; when that's used, the page says when the next one is allowed.
 *
 * `?petition=<slug>` comes from "Ask a group" on a petition's page and
 * starts with that petition chosen.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { compact } from "@/features/content";
import { PhotoHero, ResultState } from "@/features/money/components/CauseKit";
import { supportNeeded, useGroup, usePetitionChoices, useSharePetition } from "@/features/groups";
import { useDebounced } from "@/features/search/search";
import { errorMessage, isApiError } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText, Button, ErrorView, GradientButton, Icon, Page, SearchField, SectionHeader, Skeleton, StickyBar, TextField, useCardLook, type IconName } from "@/ui";
import type { Groups as G } from "@/types/api-types";

const NOTE_MAX = 280;

function signatures(p: Pick<G.PetitionChoice, "signatureCount">) {
  return getT().plural("mobile.groups.signatures", p.signatureCount, { one: "{count} signature", other: "{count} signatures" }, { count: compact(p.signatureCount) });
}

/** One petition to choose: thumbnail, title, who it's to, signatures. */
function ChoiceRow({ p, active, onPress }: { p: G.PetitionChoice; active: boolean; onPress: () => void }) {
  const { spacing, gold, colors, motion } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={[p.title, t("mobile.groups.toTarget", "To {target}", { target: p.target }), signatures(p)].join(". ")}
      style={({ pressed }) => ({
        ...card,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        padding: spacing.sm + 2,
        borderColor: active ? gold : card.borderColor,
        backgroundColor: active ? alpha(gold, "14") : card.backgroundColor,
        transform: [{ scale: pressed ? motion.pressScale.card : 1 }],
      })}
    >
      <View style={{ width: 56 }}>
        <PhotoHero uri={p.coverUrl} fallbackId={p.id} aspectRatio={1} radius={12} alt="" thumb />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText numberOfLines={3} style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>
          {p.title}
        </AppText>
        <AppText tone="muted" numberOfLines={2} style={{ fontSize: 13, lineHeight: 17 }}>
          {t("mobile.groups.toTarget", "To {target}", { target: p.target })}
        </AppText>
        <AppText style={{ fontSize: 12.5, lineHeight: 16, fontWeight: "600", color: colors.textMuted }}>{signatures(p)}</AppText>
      </View>
      <Icon name={active ? "check-circle" : "radio-button-unchecked"} size={22} color={active ? gold : colors.textMuted} />
    </Pressable>
  );
}

/** One line of "How it works". */
function Step({ icon, text }: { icon: IconName; text: string }) {
  const { spacing, gold } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.md, alignItems: "flex-start" }}>
      <Icon name={icon} size={20} color={gold} />
      <AppText tone="muted" style={{ flex: 1, fontSize: 14, lineHeight: 20 }}>
        {text}
      </AppText>
    </View>
  );
}

function ListSkeleton() {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      {[0, 1, 2].map((i) => (
        <Skeleton key={i} height={82} rounded={18} />
      ))}
    </View>
  );
}

export default function PostPetitionScreen() {
  const { slug = "", petition = "" } = useLocalSearchParams<{ slug: string; petition?: string }>();
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const group = useGroup(slug);
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim(), 300);
  const choices = usePetitionChoices(slug, q, petition);
  const post = useSharePetition(slug);

  const [picked, setPicked] = useState<G.PetitionChoice | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<G.PetitionChoice | null>(null);

  const g = group.data;
  const members = g?.memberCount ?? 0;
  const needed = supportNeeded(members);
  const name = g?.name ?? t("mobile.groups.detailTitle", "Group");
  // The petition from "Ask a group" starts chosen, until the member picks another.
  const chosen = picked ?? choices.data?.selected ?? null;
  const nextAt = choices.data?.nextPetitionAt ?? null;

  const chooseAnother = () => {
    setPicked(null);
    if (petition) router.setParams({ petition: "" });
  };

  const leave = () => (router.canGoBack() ? router.back() : router.replace(`/groups/${slug}`));

  if (done) {
    return (
      <ResultState
        icon="how-to-vote"
        title={t("mobile.groups.postedTitle", "Posted for a vote")}
        message={t(
          "mobile.groups.postedMessage",
          "{group}'s members can vote on it now, and your own vote counts as support. Once {needed} of the {members} members support it, the petition is marked as supported by the group.",
          { group: name, needed: t.number(needed), members: t.number(members) },
        )}
      >
        <Button
          title={t("mobile.groups.backToGroup", "Back to the group")}
          // Came from a petition's "Ask a group": the group isn't underneath, so open it.
          onPress={() => (petition ? router.replace(`/groups/${slug}`) : leave())}
        />
        <Button title={t("mobile.groups.seePetition", "See the petition")} variant="secondary" onPress={() => router.replace(`/petitions/${done.slug}`)} />
      </ResultState>
    );
  }

  const submit = () => {
    if (!chosen) return;
    setError(null);
    post.mutate(
      { petitionSlug: chosen.slug, note: note.trim() || null },
      {
        onSuccess: () => setDone(chosen),
        onError: (err) => setError(isApiError(err) && err.status === 429 ? t("mobile.groups.cooldownError", "You've already posted a petition in this group this week.") : errorMessage(err)),
      },
    );
  };

  const list = choices.data;
  const empty = list && !list.mine.length && !list.others.length;

  return (
    <Page
      area="groups"
      back
      title={t("mobile.groups.postPetition", "Post a petition")}
      subtitle={t("mobile.groups.postTo", "To {name}", { name })}
      footer={
        nextAt ? undefined : (
          <StickyBar status={error ?? undefined} statusTone={error ? "danger" : "muted"}>
            <GradientButton
              title={t("mobile.groups.postForVote", "Post for a vote")}
              loadingTitle={t("mobile.groups.posting", "Posting…")}
              icon="how-to-vote"
              loading={post.isPending}
              disabled={!chosen}
              onPress={submit}
              accessibilityHint={chosen ? undefined : t("mobile.groups.chooseFirst", "Choose a petition first")}
            />
          </StickyBar>
        )
      }
    >
      <View style={{ ...card, padding: spacing.lg, gap: spacing.md }}>
        <AppText variant="cardTitle">{t("mobile.groups.howVoteWorks", "How the group backs a petition")}</AppText>
        <Step icon="how-to-vote" text={t("mobile.groups.howVote1", "Posting it opens a vote for the members. Your own vote counts as support.")} />
        <Step
          icon="groups"
          text={
            members
              ? t("mobile.groups.howVote2Count", "When two thirds of the members support it ({needed} of {members} right now), it's marked as supported by {group}.", {
                  needed: t.number(needed),
                  members: t.number(members),
                  group: name,
                })
              : t("mobile.groups.howVote2", "When two thirds of the members support it, it's marked as supported by the group.")
          }
        />
        <Step icon="hourglass-empty" text={t("mobile.groups.howVote3", "You can post one petition a week in each group, so the group never gets flooded.")} />
      </View>

      {choices.isError && !list ? (
        <ErrorView error={choices.error} onRetry={() => void choices.refetch()} />
      ) : nextAt ? (
        <View style={{ ...card, padding: spacing.lg, gap: spacing.sm, alignItems: "center" }} accessibilityLiveRegion="polite">
          <Icon name="hourglass-top" size={28} />
          <AppText variant="cardTitle" align="center">
            {t("mobile.groups.cooldownTitle", "You've posted this week")}
          </AppText>
          <AppText tone="muted" align="center" style={{ fontSize: 14, lineHeight: 20 }}>
            {t("mobile.groups.cooldownMessage", "You can post your next petition here on {date}. Meanwhile, you can vote on the ones that are up.", {
              date: t.date(nextAt, { weekday: "long", day: "numeric", month: "long" }),
            })}
          </AppText>
          <Button title={t("mobile.groups.backToGroup", "Back to the group")} variant="secondary" onPress={leave} />
        </View>
      ) : chosen ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={t("mobile.groups.youArePosting", "You're posting")} actionLabel={t("mobile.groups.chooseAnother", "Choose another")} onAction={chooseAnother} />
          <ChoiceRow p={chosen} active onPress={() => router.push(`/petitions/${chosen.slug}`)} />
          <TextField
            label={t("mobile.groups.noteLabel", "Why should the group back it? (optional)")}
            value={note}
            onChangeText={setNote}
            multiline
            maxLength={NOTE_MAX}
            placeholder={t("mobile.groups.notePlaceholder", "A line for the members: why it matters to you, or to the group")}
            hint={`${t.number(note.trim().length)} / ${t.number(NOTE_MAX)}`}
            style={{ minHeight: 90, textAlignVertical: "top" }}
          />
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          <SearchField
            value={search}
            onChangeText={setSearch}
            label={t("mobile.groups.searchPetitions", "Search petitions")}
            placeholder={t("mobile.groups.searchPetitions", "Search petitions")}
            returnKeyType="search"
          />
          {!list ? (
            <ListSkeleton />
          ) : empty ? (
            <AppText tone="muted" align="center" style={{ fontSize: 14, lineHeight: 20, paddingVertical: spacing.lg }}>
              {q
                ? t("mobile.groups.noChoicesSearch", "No live petition matches “{q}”, or it's already in this group.", { q })
                : t("mobile.groups.noChoices", "There's no live petition to post. Every one is already in this group.")}
            </AppText>
          ) : (
            <>
              {list.mine.length ? (
                <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
                  <SectionHeader title={t("mobile.groups.yourPetitions", "Your petitions")} />
                  {list.mine.map((p) => (
                    <ChoiceRow key={p.id} p={p} active={false} onPress={() => setPicked(p)} />
                  ))}
                </View>
              ) : null}
              {list.others.length ? (
                <View style={{ gap: spacing.sm }} accessibilityRole="radiogroup">
                  <SectionHeader title={list.mine.length ? t("mobile.groups.otherPetitions", "Other live petitions") : t("mobile.groups.livePetitions", "Live petitions")} />
                  {list.others.map((p) => (
                    <ChoiceRow key={p.id} p={p} active={false} onPress={() => setPicked(p)} />
                  ))}
                </View>
              ) : null}
            </>
          )}
        </View>
      )}
    </Page>
  );
}
