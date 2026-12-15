/**
 * Create a group. Anyone can; an admin approves it before it is public.
 * Cover, name, a one-line tagline, what it's about (category), the longer
 * "about", and an optional country, with a live preview of the card.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CountryPicker } from "@/features/auth";
import { PhotoPick, ResultState } from "@/features/money/components/CauseKit";
import { GroupCard, groupKeys, groupsApi, useGroupCategories } from "@/features/groups";
import { useChanged } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useTheme } from "@/theme";
import { AppText, Button, Emoji, Icon, Page, SectionHeader, Skeleton, TextField, toast, useCardLook, type IconName } from "@/ui";
import type { Groups as G } from "@/types/api-types";

const NAME = { min: 3, max: 80 };
const TAGLINE_MAX = 160;
const ABOUT = { min: 30, max: 5000 };

function Submitted({ slug }: { slug: string }) {
  const t = useT();
  return (
    <ResultState
      icon="groups"
      title={t("mobile.groups.sentHeading", "Your group is on its way")}
      message={t("mobile.groups.sentMessage", "Our team checks every new group before it goes public. You'll get a notification as soon as it's live, and then people can join.")}
    >
      <Button title={t("mobile.groups.seeMine", "See my group")} onPress={() => router.replace(`/groups/${slug}`)} />
      <Button title={t("mobile.groups.browse", "Browse groups")} variant="secondary" onPress={() => router.replace("/groups")} />
    </ResultState>
  );
}

/** One line of "What happens next". */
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

/** Half-width category choice: line icon + name. The chosen one gets a gold edge and a tint. */
function CategoryTile({ name, emoji, active, onPress }: { name: string; emoji: string | null; active: boolean; onPress: () => void }) {
  const { spacing, gold, colors, motion } = useTheme();
  const card = useCardLook();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected: active }}
      accessibilityLabel={name}
      style={({ pressed }) => ({
        ...card,
        // Half the row, always: an odd last tile stays half-width instead of stretching.
        width: "48.5%",
        minHeight: 52,
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.sm,
        paddingHorizontal: spacing.md,
        paddingVertical: spacing.sm,
        borderColor: active ? gold : card.borderColor,
        backgroundColor: active ? alpha(gold, "22") : card.backgroundColor,
        transform: [{ scale: pressed ? motion.pressScale.button : 1 }],
      })}
    >
      {emoji ? (
        <Emoji size={20} color={gold}>
          {emoji}
        </Emoji>
      ) : null}
      <AppText style={{ flex: 1, fontSize: 13.5, lineHeight: 18, fontWeight: active ? "700" : "500", color: active ? gold : colors.text }} numberOfLines={2}>
        {name}
      </AppText>
    </Pressable>
  );
}

export default function NewGroupScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const card = useCardLook();
  const cats = useGroupCategories();

  const [name, setName] = useState("");
  const [tagline, setTagline] = useState("");
  const [about, setAbout] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [countryId, setCountryId] = useState("");
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [doneSlug, setDoneSlug] = useState<string | null>(null);

  const v = { name: name.trim(), about: about.trim() };
  const dirty = useChanged([name, tagline, about, categoryId, countryId, coverUrl]);
  const category = cats.data?.find((c) => c.id === categoryId) ?? null;

  const blocker =
    v.name.length < NAME.min
      ? t("mobile.groups.errName", "Give the group a name — at least {min} characters.", { min: NAME.min })
      : !categoryId
        ? t("mobile.groups.errCategory", "Choose what the group is about.")
        : v.about.length < ABOUT.min
          ? t.plural("mobile.groups.errAboutShort", ABOUT.min - v.about.length, {
              one: "Say a little more about the group — {count} more character.",
              other: "Say a little more about the group — {count} more characters.",
            })
          : null;

  const create = useMutation({
    mutationFn: (b: G.CreateRequest) => groupsApi.create(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: groupKeys.all });
      toast(getT()("mobile.groups.sentToast", "Sent for review"), "success");
      setDoneSlug(r.slug);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const submit = () => {
    if (blocker) return;
    setServerError(null);
    create.mutate({ name: v.name, tagline: tagline.trim() || null, about: v.about, categoryId, countryId: countryId || null, coverUrl });
  };

  const leave = async () => {
    if (
      dirty &&
      !(await confirmAction({
        title: t("mobile.groups.discardTitle", "Discard this group?"),
        message: t("mobile.groups.discardMessage", "What you've written will be lost."),
        confirmText: t("mobile.groups.discard", "Discard"),
        destructive: true,
      }))
    )
      return;
    if (router.canGoBack()) router.back();
    else router.replace("/groups");
  };

  if (doneSlug) return <Submitted slug={doneSlug} />;

  const status = serverError ?? (blocker && dirty ? blocker : null);
  const preview: G.GroupCard = {
    id: "preview",
    slug: "preview",
    name: v.name || t("mobile.groups.previewName", "Your group's name"),
    tagline: tagline.trim() || null,
    coverUrl,
    status: "APPROVED",
    memberCount: 1,
    liveMissions: 0,
    category: category ? { id: category.id, name: category.name, slug: category.slug, emoji: category.emoji, color: category.color } : null,
    createdAt: new Date().toISOString(),
    myRole: null,
  };

  return (
    <Page area="groups" title={t("mobile.groups.createTitle", "Create a group")} subtitle={t("mobile.groups.createSubtitle", "Bring people together around a cause")} back close onBack={() => void leave()}>
      <PhotoPick value={coverUrl} onChange={setCoverUrl} label={t("mobile.groups.coverLabel", "Cover photo")} height={120} />

      <View style={{ gap: spacing.md }}>
        <TextField
          label={t("mobile.groups.nameLabel", "Group name")}
          value={name}
          onChangeText={setName}
          maxLength={NAME.max}
          placeholder={t("mobile.groups.namePlaceholder", "Sober Sundays Bristol")}
          hint={`${t.number(v.name.length)} / ${t.number(NAME.max)}`}
        />
        <TextField
          label={t("mobile.groups.taglineLabel", "Tagline (optional)")}
          value={tagline}
          onChangeText={setTagline}
          maxLength={TAGLINE_MAX}
          placeholder={t("mobile.groups.taglinePlaceholder", "One line on what you do together")}
        />
      </View>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.groups.categoryHeading", "What's it about?")} />
        {cats.isPending ? (
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {[110, 90, 130, 100, 120, 80].map((w, i) => (
              <Skeleton key={i} width={w} height={36} rounded={18} />
            ))}
          </View>
        ) : cats.isError ? (
          <AppText tone="danger">{t("mobile.groups.categoriesError", "Couldn't load the categories. Pull to try again later.")}</AppText>
        ) : (
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: spacing.sm }} accessibilityRole="radiogroup">
            {(cats.data ?? []).map((c) => (
              <CategoryTile key={c.id} name={c.name} emoji={c.emoji} active={categoryId === c.id} onPress={() => setCategoryId(c.id)} />
            ))}
          </View>
        )}
        {category?.description ? (
          <AppText variant="caption" tone="muted">
            {category.description}
          </AppText>
        ) : null}
      </View>

      <View style={{ gap: spacing.md }}>
        <TextField
          label={t("mobile.groups.aboutLabel", "About the group")}
          value={about}
          onChangeText={setAbout}
          multiline
          maxLength={ABOUT.max}
          placeholder={t("mobile.groups.aboutPlaceholder", "Who is it for, what do you do together, and what are you working towards?")}
          hint={
            v.about.length < ABOUT.min
              ? t("mobile.groups.aboutMinHint", "{count}/{min} characters minimum", { count: t.number(v.about.length), min: ABOUT.min })
              : `${t.number(v.about.length)} / ${t.number(ABOUT.max)}`
          }
          style={{ minHeight: 130, textAlignVertical: "top" }}
        />
        <CountryPicker value={countryId} onChange={setCountryId} />
        <AppText variant="caption" tone="muted" style={{ marginTop: -spacing.xs }}>
          {t("mobile.groups.countryHint", "Optional — for a local group. Leave empty if anyone anywhere can join.")}
        </AppText>
      </View>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.groups.previewHeading", "Preview")} />
        <GroupCard group={preview} />
      </View>

      <View style={{ ...card, padding: spacing.lg, gap: spacing.md }}>
        <AppText variant="cardTitle">{t("mobile.groups.nextHeading", "What happens next")}</AppText>
        <Step icon="verified-user" text={t("mobile.groups.nextReview", "Our team checks the group, usually within a day. Until then only you can see it.")} />
        <Step icon="groups" text={t("mobile.groups.nextOwner", "You'll run it as the group's owner. Anyone can join with one tap.")} />
        <Step icon="campaign" text={t("mobile.groups.nextMissionsHelp", "Members can start missions: something to do together, with a call for responders to come and help.")} />
        <Step icon="draw" text={t("mobile.groups.nextPetitionsVote", "Members post petitions and vote on them. The group supports one once two thirds of its members vote for it. One post a week each, so it never gets flooded.")} />
      </View>

      <View style={{ gap: spacing.sm }}>
        {status ? (
          <AppText variant="caption" tone={serverError ? "danger" : "muted"} align="center" accessibilityLiveRegion="polite">
            {status}
          </AppText>
        ) : null}
        <Button
          title={t("mobile.groups.sendForReview", "Send for review")}
          loading={create.isPending}
          loadingTitle={t("mobile.groups.sending", "Sending…")}
          disabled={!!blocker}
          onPress={submit}
          accessibilityHint={blocker ?? undefined}
        />
      </View>
    </Page>
  );
}
