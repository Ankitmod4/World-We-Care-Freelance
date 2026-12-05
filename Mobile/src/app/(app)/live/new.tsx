/**
 * Go live — set up a stream (POST /api/user/live). Creates it IDLE; the
 * camera starts in the studio. If the member can't stream, the server's
 * reason (blockedReason from /live/mine) is shown instead of the form.
 */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { msg, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { LIVE_SUMMARY_MAX, LIVE_TITLE_MAX, liveApi, liveKeys, useLiveCategories, useMyStreams } from "@/features/live";
import { alpha, useArea, useTheme, useTintedFill } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, FormSection, GradientButton, Icon, LedeInput, LoadingView, Page, SegmentedControl, SelectField, StickyBar, TitleInput, toast } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

const VISIBILITY = [
  { value: "PUBLIC", emoji: "🌍", label: msg("mobile.live.visibilityPublic", "Public") },
  { value: "UNLISTED", emoji: "🔗", label: msg("mobile.live.visibilityUnlisted", "Unlisted") },
] as const;

export default function GoLiveScreen() {
  const { colors, spacing, radius } = useTheme();
  const tinted = useTintedFill();
  const t = useT();
  const a = useArea("live");
  const qc = useQueryClient();
  const mine = useMyStreams();
  const cats = useLiveCategories();

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [visibility, setVisibility] = useState<L.LiveVisibility>("PUBLIC");
  // Start from the admin's default once it arrives, unless the member already chose.
  const [visibilityTouched, setVisibilityTouched] = useState(false);
  const defaultVisibility = mine.data?.defaultVisibility;
  useEffect(() => {
    if (defaultVisibility && !visibilityTouched) setVisibility(defaultVisibility);
  }, [defaultVisibility, visibilityTouched]);
  const [serverError, setServerError] = useState<string | null>(null);

  const trimmed = title.trim();
  const dirty = !!(title || summary || categoryId);
  const idle = (mine.data?.streams ?? []).filter((s) => s.status === "IDLE");
  const blocker = !trimmed
    ? t("mobile.live.needTitle", "Give your stream a title.")
    : trimmed.length > LIVE_TITLE_MAX
      ? t("mobile.live.titleTooLong", "Keep the title under 200 characters.")
      : !categoryId
        ? t("mobile.live.needCategory", "Choose a category so people can find your stream.")
        : null;

  const create = useMutation({
    mutationFn: (b: L.LiveCreateRequest) => liveApi.create(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: liveKeys.all });
      toast(t("mobile.live.createdToast", "Your stream is ready"), "success");
      router.replace(`/live/studio/${r.stream.slug}`);
    },
    onError: (err) => {
      setServerError(errorMessage(err));
      // The reason may have changed (e.g. streaming switched off) — refresh it.
      void mine.refetch();
      void cats.refetch();
    },
  });

  const submit = () => {
    if (blocker || create.isPending) return;
    setServerError(null);
    create.mutate({ title: trimmed, categoryId, summary: summary.trim() || null, visibility });
  };

  const leave = async () => {
    if (dirty && !create.isSuccess && !(await confirmAction({
          title: t("mobile.live.discardConfirmTitle", "Discard this stream?"),
          message: t("mobile.live.discardConfirmMessage", "What you've written will be lost."),
          confirmText: t("mobile.live.discard", "Discard"),
          destructive: true,
        }))) return;
    if (router.canGoBack()) router.back();
    else router.replace("/live");
  };

  const header = { area: "live" as const, title: t("mobile.live.newTitle", "Go live"), back: true, onBack: () => void leave() };

  const setupSubtitle = t("mobile.live.newSubtitleShort", "Set up your broadcast.");

  if (mine.isPending) {
    return (
      <Page {...header} subtitle={setupSubtitle}>
        <LoadingView />
      </Page>
    );
  }
  if (mine.isError) {
    return (
      <Page {...header} subtitle={setupSubtitle} refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()}>
        <ErrorView error={mine.error} onRetry={() => void mine.refetch()} />
      </Page>
    );
  }

  const blocked = mine.data.blockedReason;
  if (blocked) {
    const broadcasting = /already broadcasting|at the limit/i.test(blocked);
    return (
      <Page {...header} subtitle={setupSubtitle} refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()}>
        <EmptyState
          emoji={broadcasting ? "📡" : "🔒"}
          title={broadcasting ? t("mobile.live.alreadyOnAir", "You're already on air") : t("mobile.live.cantGoLive", "You can't go live just now")}
          message={t.server(blocked)}
          color={a.color}
          actionLabel={broadcasting ? t("mobile.live.goToMyStreams", "Go to my streams") : t("mobile.live.backToLive", "Back to Live")}
          onAction={() => router.replace(broadcasting ? "/live/mine" : "/live")}
        />
        {!broadcasting ? (
          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.live.blockedHelp", "Going live is switched on by the World We Care team. If you think this is a mistake, contact support.")}
          </AppText>
        ) : null}
      </Page>
    );
  }

  const noCategories = cats.isSuccess && cats.data.length === 0;

  return (
    <Page
      {...header}
      subtitle={t("mobile.live.newSubtitle", "Set it up here, then check your camera in the studio before anyone can see you.")}
      refreshing={cats.isRefetching}
      onRefresh={() => void cats.refetch()}
      footer={
        <StickyBar status={serverError ?? blocker ?? t("mobile.live.readyStatus", "Ready — next stop, your studio")} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton title={t("mobile.live.continueToStudio", "Continue to studio")} icon="arrow-forward" loading={create.isPending} loadingTitle={t("mobile.live.settingUp", "Setting up…")} disabled={!!blocker || noCategories} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      {idle.length ? (
        <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: tinted(a.color, "12"), borderWidth: 1, borderColor: alpha(a.color, "40") }}>
          <Icon name="info-outline" size={18} color={a.text} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" style={{ color: colors.text }}>
              {t("mobile.live.idleExists", "You already have a stream that hasn't started (“{title}”). Setting up a new one replaces it.", { title: idle[0]?.title ?? "" })}
            </AppText>
            <Button title={t("mobile.live.openThatOne", "Open that one instead")} size="sm" variant="ghost" color={a.strong} onPress={() => router.replace(`/live/studio/${idle[0]?.slug ?? ""}`)} style={{ alignSelf: "flex-start" }} />
          </View>
        </View>
      ) : null}

      <FormSection step={1} title={t("mobile.live.stepAbout", "What's it about?")} color={a.strong}>
        <TitleInput label={t("mobile.live.fieldTitle", "Title")} placeholder={t("mobile.live.fieldTitlePlaceholder", "Morning meditation")} value={title} onChangeText={setTitle} maxLength={LIVE_TITLE_MAX} color={a.color} />
        <SelectField
          label={t("mobile.live.fieldCategory", "Category")}
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? t("mobile.live.loading", "Loading…") : noCategories ? t("mobile.live.noCategoriesYet", "No categories yet") : t("mobile.live.chooseCategory", "Choose a category")}
          error={
            cats.isError
              ? t("mobile.live.categoriesLoadFailed", "Couldn't load the categories. Pull to refresh.")
              : noCategories
                ? t("mobile.live.noCategoriesHint", "There are no live categories yet, so streams can't be set up. The team needs to add one first.")
                : undefined
          }
          disabled={!cats.data?.length}
        />
        <LedeInput label={t("mobile.live.fieldSummary", "Summary")} placeholder={t("mobile.live.fieldSummaryPlaceholder", "20 minutes, all welcome (optional)")} value={summary} onChangeText={setSummary} maxLength={LIVE_SUMMARY_MAX} color={a.color} />
      </FormSection>

      <FormSection step={2} title={t("mobile.live.stepVisibility", "Who can find it?")} color={a.strong}>
        <SegmentedControl
          options={VISIBILITY.map((o) => ({ value: o.value, label: t.msg(o.label) }))}
          value={visibility}
          onChange={(v) => {
            setVisibilityTouched(true);
            setVisibility(v);
          }}
          color={a.strong}
          accessibilityLabel={t("mobile.live.visibility", "Visibility")}
        />
        <AppText variant="caption" tone="muted">
          {visibility === "PUBLIC"
            ? t("mobile.live.visibilityPublicHint", "Public: listed on Live while you're broadcasting.")
            : t("mobile.live.visibilityUnlistedHint", "Unlisted: only people with the link can watch. It never shows on Live.")}
        </AppText>
      </FormSection>
    </Page>
  );
}
