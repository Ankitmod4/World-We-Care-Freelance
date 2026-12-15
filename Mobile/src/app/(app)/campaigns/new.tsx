import { useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { GalleryField, type GalleryImage } from "@/features/admin";
import { CountryPicker } from "@/features/auth";
import { campaignsApi, contentKeys, useCampaignCategories } from "@/features/content";
import { groupKeys, useGroup } from "@/features/groups";
import { EditGate, useChanged, type Editing } from "@/features/submissions";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useTheme } from "@/theme";
import { AppText, Button, DateTimeField, Icon, Page, SectionHeader, SelectField, TextField, toast, useCardLook, type IconName } from "@/ui";
import { PhotoPick, ResultState } from "@/features/money/components/CauseKit";
import type { Content as C } from "@/types/api-types";

const TITLE = { min: 6, max: 200 };
const SUMMARY_MAX = 400;
const BODY = { min: 40, max: 40_000 };
const PHOTOS_MAX = 6;
const PLACE_MAX = 200;
const RESPONDERS_MAX = 200;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const asDate = (v: unknown): Date | null => (v ? new Date(String(v)) : null);

function Submitted({ slug }: { slug: string }) {
  const t = useT();
  return (
    <ResultState
      icon="campaign"
      title={t("mobile.campaigns.sentHeading", "Thanks for starting something!")}
      message={t("mobile.campaigns.sentMessage", "Our team will review your campaign, and may add dates, a call to action and related stories. You'll get a notification when it's live.")}
    >
      <Button title={t("mobile.campaigns.seeMine", "See my campaign")} onPress={() => router.replace(`/campaigns/${slug}`)} />
      <Button title={t("mobile.campaigns.myCampaigns", "My campaigns")} variant="secondary" onPress={() => router.replace("/campaigns/mine")} />
    </ResultState>
  );
}

/** Sent as a group's mission: what happens next, and the way back to the group. */
function MissionSubmitted({ slug, group }: { slug: string; group: { slug: string; name: string } }) {
  const t = useT();
  return (
    <ResultState
      icon="campaign"
      title={t("mobile.groups.missionSentHeading", "Your mission is on its way")}
      message={t(
        "mobile.groups.missionSentMessage",
        "Our team reviews it first, usually within a day. When it's live it shows on {group}'s page, the group hears about it in its chat, and members and verified responders can respond.",
        { group: group.name },
      )}
    >
      <Button title={t("mobile.groups.backToGroup", "Back to the group")} onPress={() => router.replace(`/groups/${group.slug}`)} />
      <Button title={t("mobile.groups.seeMyMission", "See my mission")} variant="secondary" onPress={() => router.replace(`/campaigns/${slug}`)} />
    </ResultState>
  );
}

/** One line of "How a mission works". */
function MissionStep({ icon, text }: { icon: IconName; text: string }) {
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

/** Top of the form when starting a mission: which group, and how missions work. */
function MissionIntro({ name, members }: { name: string; members: number }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  return (
    <View style={{ ...card, padding: spacing.lg, gap: spacing.md, borderColor: alpha(gold, "55") }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <Icon name="groups" size={22} color={gold} />
        <View style={{ flex: 1 }}>
          <AppText variant="cardTitle">{t("mobile.groups.missionFor", "A mission for {name}", { name })}</AppText>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t.plural("mobile.groups.memberCount", members, { one: "{count} member", other: "{count} members" })}
          </AppText>
        </View>
      </View>
      <MissionStep icon="campaign" text={t("mobile.groups.missionHowWhat", "Something the group can turn up and do together: say what, when and where to meet.")} />
      <MissionStep icon="volunteer-activism" text={t("mobile.groups.missionHowWho", "Ask for the number of responders you need. Group members and verified responders can respond, until it's full.")} />
      <MissionStep icon="verified-user" text={t("mobile.groups.missionHow3", "Our team checks it first. Then it shows on the group's page and the group hears about it in its chat.")} />
    </View>
  );
}

function CampaignForm({ edit }: { edit: Editing<C.CreateCampaignRequest> | null }) {
  const was = edit?.values;
  const { colors, spacing } = useTheme();
  const t = useT();
  const qc = useQueryClient();
  const cats = useCampaignCategories();
  // `?group=<slug>` from a group's "Start a mission": this campaign is that group's mission.
  const { group: groupParam } = useLocalSearchParams<{ group?: string }>();
  const groupSlug = !edit && typeof groupParam === "string" ? groupParam : "";
  const groupQ = useGroup(groupSlug);
  const group = groupSlug && groupQ.data?.myRole ? groupQ.data : null;
  // A mission: a new one for a group, or an edit of one.
  const mission = !!group || !!was?.groupId;
  const [startsAt, setStartsAt] = useState<Date | null>(asDate(was?.startsAt));
  const [endsAt, setEndsAt] = useState<Date | null>(asDate(was?.endsAt));
  const [meetingPlace, setMeetingPlace] = useState(was?.meetingPlace ?? "");
  const [needed, setNeeded] = useState(was?.respondersNeeded ? String(was.respondersNeeded) : "");

  const [title, setTitle] = useState(was?.title ?? "");
  const [summary, setSummary] = useState(was?.summary ?? "");
  const [body, setBody] = useState(was?.body ?? "");
  const [categoryId, setCategoryId] = useState(was?.categoryId ?? "");
  const [countryId, setCountryId] = useState(was?.countryId ?? "");
  const [coverUrl, setCoverUrl] = useState<string | null>(was?.coverUrl ?? null);
  const [photos, setPhotos] = useState<GalleryImage[]>(was?.photos ?? []);
  const [serverError, setServerError] = useState<string | null>(null);
  const [doneSlug, setDoneSlug] = useState<string | null>(null);

  const v = { title: title.trim(), body: body.trim() };
  const dirty = useChanged([title, summary, body, categoryId, countryId, coverUrl, photos, startsAt, endsAt, meetingPlace, needed]);
  const neededN = needed.trim() ? Number(needed.trim()) : null;
  const missionBlocker = !mission
    ? null
    : !startsAt || startsAt.getTime() < Date.now()
      ? t("mobile.missions.errStart", "Set when the mission starts.")
      : !endsAt || endsAt <= startsAt
        ? t("mobile.missions.errEnd", "Set when it ends: after it starts.")
        : endsAt.getTime() - startsAt.getTime() > WEEK_MS
          ? t("mobile.missions.errLong", "A mission can last a week at most.")
          : meetingPlace.trim().length < 2
            ? t("mobile.missions.errPlace", "Say where to meet: an address, a landmark, or Online.")
            : neededN !== null && (!Number.isInteger(neededN) || neededN < 1 || neededN > RESPONDERS_MAX)
              ? t("mobile.missions.errResponders", "Ask for between 1 and {max} responders, or leave it empty.", { max: RESPONDERS_MAX })
              : null;

  const blocker = !categoryId
    ? t("mobile.campaigns.errCategory", "Choose what this campaign is about.")
    : v.title.length < TITLE.min
      ? t.plural("mobile.campaigns.errTitleShort", TITLE.min - v.title.length, { one: "Give it a clear title — {count} more character.", other: "Give it a clear title — {count} more characters." })
      : v.body.length < BODY.min
        ? t.plural("mobile.campaigns.errBodyShort", BODY.min - v.body.length, { one: "Explain what it's for — {count} more character.", other: "Explain what it's for — {count} more characters." })
        : v.body.length > BODY.max
          ? t.plural("mobile.campaigns.errBodyLong", v.body.length - BODY.max, { one: "The story is {count} character too long.", other: "The story is {count} characters too long." })
          : missionBlocker;

  const create = useMutation({
    mutationFn: (b: C.CreateCampaignRequest) => campaignsApi.create(b),
    onSuccess: (r) => {
      if (edit) return edit.saved();
      void qc.invalidateQueries({ queryKey: contentKeys.campaigns.all });
      if (groupSlug) void qc.invalidateQueries({ queryKey: groupKeys.all });
      const tt = getT();
      toast(tt("mobile.campaigns.sentToast", "Sent for review"), "success");
      setDoneSlug(r.slug);
    },
    onError: (err) => setServerError(errorMessage(err)),
  });

  const submit = () => {
    if (blocker) return;
    setServerError(null);
    create.mutate({
      editId: edit?.id,
      title: v.title,
      summary: summary.trim() || null,
      body: v.body,
      categoryId,
      countryId: countryId || null,
      coverUrl,
      photos: photos.length ? photos.map((p) => ({ url: p.url, alt: p.alt?.trim() || null })) : null,
      groupSlug: group?.slug ?? null,
      ...(mission
        ? { startsAt: startsAt?.toISOString() ?? null, endsAt: endsAt?.toISOString() ?? null, meetingPlace: meetingPlace.trim(), respondersNeeded: neededN }
        : {}),
    });
  };

  const leave = async () => {
    if (
      dirty &&
      !(await confirmAction({
        title: t("mobile.campaigns.discardTitle", "Discard your campaign?"),
        message: t("mobile.campaigns.discardMessage", "What you've written will be lost."),
        confirmText: t("mobile.campaigns.discard", "Discard"),
        destructive: true,
      }))
    )
      return;
    if (router.canGoBack()) router.back();
    else router.replace(group ? `/groups/${group.slug}` : "/campaigns");
  };

  if (doneSlug) return group ? <MissionSubmitted slug={doneSlug} group={group} /> : <Submitted slug={doneSlug} />;

  const status = serverError ?? (blocker && dirty ? blocker : null);

  return (
    <Page
      area={group ? "groups" : "campaigns"}
      title={edit?.title ?? (group ? t("mobile.groups.startMission", "Start a mission") : t("mobile.campaigns.submitTitle", "Submit a campaign"))}
      subtitle={edit?.subtitle ?? (group ? t("mobile.groups.missionFor", "A mission for {name}", { name: group.name }) : undefined)}
      back
      close
      onBack={() => void leave()}
    >
      {group ? <MissionIntro name={group.name} members={group.memberCount} /> : null}
      <PhotoPick value={coverUrl} onChange={setCoverUrl} label={t("mobile.campaigns.coverLabel", "Cover photo")} />
      <View style={{ gap: spacing.md }}>
        <TextField
          label={mission ? t("mobile.groups.missionNameLabel", "Mission name") : t("mobile.campaigns.nameLabel", "Campaign name")}
          value={title}
          onChangeText={setTitle}
          maxLength={TITLE.max}
          placeholder={t("mobile.campaigns.titlePlaceholder", "No one eats alone")}
        />
        <TextField
          label={mission ? t("mobile.missions.whatLabel", "What you'll do") : t("mobile.campaigns.storyLabel", "The story")}
          value={body}
          onChangeText={setBody}
          multiline
          maxLength={BODY.max + 1000}
          placeholder={t("mobile.campaigns.bodyPlaceholder", "This winter we want every neighbour to have somewhere warm to share a meal…")}
          hint={
            v.body.length < BODY.min
              ? t("mobile.campaigns.bodyMinHint", "{count}/{min} characters minimum", { count: t.number(v.body.length), min: BODY.min })
              : `${t.number(v.body.length)} / ${t.number(BODY.max)}`
          }
          style={{ minHeight: 140, textAlignVertical: "top" }}
        />
        <SelectField
          label={t("mobile.campaigns.categoryLabel", "Category")}
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? t("mobile.campaigns.loading", "Loading…") : t("mobile.campaigns.chooseCategory", "Choose a category")}
          error={cats.isError ? t("mobile.campaigns.categoriesError", "Couldn't load the categories. Try again later.") : undefined}
        />
        <TextField
          label={t("mobile.campaigns.summaryLabel", "Summary")}
          value={summary}
          onChangeText={setSummary}
          maxLength={SUMMARY_MAX}
          multiline
          placeholder={t("mobile.campaigns.summaryPlaceholder", "One or two lines for cards (optional)")}
          style={{ minHeight: 48, textAlignVertical: "top" }}
        />
        <CountryPicker value={countryId} onChange={setCountryId} />
        {countryId ? (
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.campaigns.everywhere", "Everywhere")} icon="public" variant="ghost" size="sm" onPress={() => setCountryId("")} />
          </View>
        ) : (
          <AppText variant="caption" tone="muted">
            {t("mobile.campaigns.countryHint", "Optional — leave empty to show it everywhere.")}
          </AppText>
        )}
      </View>

      {mission ? (
        <View style={{ gap: spacing.md }}>
          <SectionHeader title={t("mobile.missions.whenWhere", "When and where")} />
          <DateTimeField
            label={t("mobile.missions.startsLabel", "Starts")}
            mode="datetime"
            value={startsAt}
            onChange={(d) => {
              setStartsAt(d);
              // Keep the end after the start: default to three hours later.
              if (d && (!endsAt || endsAt <= d)) setEndsAt(new Date(d.getTime() + 3 * 60 * 60 * 1000));
            }}
            minimumDate={new Date()}
          />
          <DateTimeField
            label={t("mobile.missions.endsLabel", "Ends")}
            mode="datetime"
            value={endsAt}
            onChange={setEndsAt}
            minimumDate={startsAt ?? new Date()}
            error={startsAt && endsAt && endsAt <= startsAt ? t("mobile.missions.errEnd", "Set when it ends: after it starts.") : undefined}
          />
          <TextField
            label={t("mobile.missions.placeLabel", "Where to meet")}
            value={meetingPlace}
            onChangeText={setMeetingPlace}
            maxLength={PLACE_MAX}
            placeholder={t("mobile.missions.placePlaceholder", "Harbourside, by the M Shed — or Online")}
          />
          <TextField
            label={t("mobile.missions.neededLabel", "Responders needed (optional)")}
            value={needed}
            onChangeText={(v) => setNeeded(v.replace(/[^0-9]/g, "").slice(0, 3))}
            keyboardType="number-pad"
            placeholder={t("mobile.missions.neededPlaceholder", "e.g. 6")}
            hint={t("mobile.missions.neededHint", "Responses stop once this many have said they're coming. Leave empty for no limit.")}
          />
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <SectionHeader title={t("mobile.campaigns.stepPhotos", "Photos")} />
        <GalleryField value={photos} onChange={setPhotos} color={colors.accent} max={PHOTOS_MAX} />
      </View>

      <View style={{ gap: spacing.sm }}>
        {status ? (
          <AppText variant="caption" tone={serverError ? "danger" : "muted"} align="center" accessibilityLiveRegion="polite">
            {status}
          </AppText>
        ) : null}
        <Button
          title={edit?.button ?? t("mobile.campaigns.sendForReview", "Send for review")}
          loading={create.isPending}
          loadingTitle={t("mobile.campaigns.sending", "Sending…")}
          disabled={!!blocker}
          onPress={submit}
          accessibilityHint={blocker ?? undefined}
        />
        {mission ? null : (
          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.campaigns.teamAddsHint", "Dates, the action button, a chat room and linked stories are added by our team when it's approved.")}
          </AppText>
        )}
      </View>
    </Page>
  );
}

export default function CampaignScreen() {
  return <EditGate<C.CreateCampaignRequest> kind="campaign" area="campaigns">{(edit) => <CampaignForm edit={edit} />}</EditGate>;
}
