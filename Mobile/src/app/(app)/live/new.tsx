/**
 * Create a stream (design): Title, CATEGORY chips, WHO CAN WATCH chips and
 * the gold button (POST /api/user/live). Creates it IDLE; the camera starts
 * in the studio. If the member can't stream, the server's reason
 * (blockedReason from /live/mine) is shown instead of the form.
 * Categories the member may not broadcast in (`canBroadcast === false`,
 * e.g. Cavalry ones for verified responders) are greyed out with the reason;
 * the chosen category's safety notice shows above the button.
 * `?category=<id or slug>` preselects a category (the Cavalry hub passes one).
 * The "Content warning" switch starts from the chosen category's
 * `sensitiveDefault` and follows it whenever the category changes.
 */
import { useEffect, useMemo, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { msg, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { acceptCavalryPolicy, BROADCAST_RULE_NOTE, needsCavalryPolicy, SafetyNotice, SECTIONS, VerifiedOnlyNote } from "@/features/cavalry";
import { LIVE_SUMMARY_MAX, LIVE_TITLE_MAX, liveApi, liveKeys, useLiveCategories, useMyStreams } from "@/features/live";
import { useTheme } from "@/theme";
import { AppText, Button, Chip, ContentWarningField, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, Page, SectionHeader, TextField, toast, useCardLook } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

const VISIBILITY = [
  { value: "PUBLIC", label: msg("mobile.live.visibilityEveryone", "Everyone") },
  { value: "UNLISTED", label: msg("mobile.live.visibilityLinkOnly", "Link only") },
] as const;

export default function GoLiveScreen() {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const qc = useQueryClient();
  const mine = useMyStreams();
  const cats = useLiveCategories();
  const params = useLocalSearchParams<{ category?: string }>();
  const wanted = typeof params.category === "string" ? params.category : "";

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  // "" = nothing picked yet, so the category the link asked for applies.
  const [picked, setCategoryId] = useState("");
  const [visibility, setVisibility] = useState<L.LiveVisibility>("PUBLIC");
  // Start from the admin's default once it arrives, unless the member already chose.
  const [visibilityTouched, setVisibilityTouched] = useState(false);
  const defaultVisibility = mine.data?.defaultVisibility;
  useEffect(() => {
    if (defaultVisibility && !visibilityTouched) setVisibility(defaultVisibility);
  }, [defaultVisibility, visibilityTouched]);
  const [serverError, setServerError] = useState<string | null>(null);

  // Preselect the category the link asked for, if the member may use it.
  const preselected = useMemo(() => {
    if (!wanted || !cats.data) return "";
    const c = cats.data.find((x) => (x.id === wanted || x.slug === wanted.toLowerCase()) && x.canBroadcast !== false);
    return c?.id ?? "";
  }, [wanted, cats.data]);
  const categoryId = picked || preselected;

  const selected = cats.data?.find((c) => c.id === categoryId);
  // The member's own choice counts only for the category it was made in; otherwise the category's default.
  const [warning, setWarning] = useState<{ categoryId: string; on: boolean } | null>(null);
  const sensitive = warning && warning.categoryId === categoryId ? warning.on : !!selected?.sensitiveDefault;
  // Grouped: everyday categories, then Rescue and First Responders (they
  // hold a dozen of the PDF's categories), each under its own heading, the
  // section the link came from first. A section this member can't use at
  // all is one "verified only" note instead of a row of padlocks.
  const groups = useMemo(() => {
    const linked = cats.data?.find((c) => c.id === wanted || c.slug === wanted.toLowerCase())?.section ?? null;
    return (["", "RESCUE", "FIRST_RESPONDERS"] as const)
      .map((key) => {
        const list = (cats.data ?? []).filter((c) => (c.section ?? "") === key);
        const closed = key !== "" && list.length > 0 && list.every((c) => c.canBroadcast === false);
        return { key, list, closedRule: closed ? list[0]?.broadcastRule : undefined };
      })
      .filter((g) => g.list.length > 0)
      .map((g) => ({ ...g, closed: !!g.closedRule }))
      .sort((a, b) => (b.key === linked ? 1 : 0) - (a.key === linked ? 1 : 0));
  }, [cats.data, wanted]);
  // The padlocked ones still shown as chips, grouped by why ("Only verified first responders…").
  const refused = useMemo(() => {
    const byRule = new Map<string, { rule: L.LiveBroadcastRule; names: string[] }>();
    for (const c of groups.filter((g) => !g.closed).flatMap((g) => g.list)) {
      if (c.canBroadcast !== false) continue;
      const g = byRule.get(c.broadcastRule) ?? { rule: c.broadcastRule, names: [] };
      g.names.push(c.name);
      byRule.set(c.broadcastRule, g);
    }
    return [...byRule.values()];
  }, [groups]);

  const trimmed = title.trim();
  const dirty = !!(title || summary || (categoryId && categoryId !== preselected));
  const idle = (mine.data?.streams ?? []).filter((s) => s.status === "IDLE");
  const blocker = !trimmed
    ? t("mobile.live.needTitle", "Give your stream a title.")
    : trimmed.length > LIVE_TITLE_MAX
      ? t("mobile.live.titleTooLong", "Keep the title under 200 characters.")
      : !categoryId
        ? t("mobile.live.needCategory", "Choose a category so people can find your stream.")
        : selected?.canBroadcast === false
          ? t.msg(BROADCAST_RULE_NOTE[selected.broadcastRule])
          : null;

  const create = useMutation({
    mutationFn: (b: L.LiveCreateRequest) => liveApi.create(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: liveKeys.all });
      toast(t("mobile.live.createdToast", "Your stream is ready"), "success");
      router.replace(`/live/studio/${r.stream.slug}`);
    },
    onError: (err, vars) => {
      // Going live in Cavalry needs its policy accepted once; then try again.
      if (needsCavalryPolicy(err)) {
        void acceptCavalryPolicy().then((ok) => {
          if (ok) create.mutate(vars);
        });
        return;
      }
      setServerError(errorMessage(err));
      // The reason may have changed (e.g. streaming switched off) — refresh it.
      void mine.refetch();
      void cats.refetch();
    },
  });

  const submit = () => {
    if (blocker || create.isPending) return;
    setServerError(null);
    create.mutate({ title: trimmed, categoryId, summary: summary.trim() || null, visibility, sensitive });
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

  const header = { area: "live" as const, title: t("mobile.live.createTitle", "Create a stream"), back: true, close: true, onBack: () => void leave() };

  if (mine.isPending) {
    return (
      <Page {...header}>
        <LoadingView />
      </Page>
    );
  }
  if (mine.isError) {
    return (
      <Page {...header} refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()}>
        <ErrorView error={mine.error} onRetry={() => void mine.refetch()} />
      </Page>
    );
  }

  const blocked = mine.data.blockedReason;
  if (blocked) {
    const broadcasting = /already broadcasting|at the limit/i.test(blocked);
    return (
      <Page {...header} refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()}>
        <EmptyState
          emoji={broadcasting ? "📡" : "🔒"}
          title={broadcasting ? t("mobile.live.alreadyOnAir", "You're already on air") : t("mobile.live.cantGoLive", "You can't go live just now")}
          message={t.server(blocked)}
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
  const status = serverError ?? (dirty ? blocker : null);

  return (
    <Page {...header} refreshing={cats.isRefetching} onRefresh={() => void cats.refetch()}>
      {idle.length ? (
        <View style={{ ...card, flexDirection: "row", gap: spacing.sm + 2, padding: spacing.md + 2 }}>
          <Icon name="info-outline" size={18} color={gold} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" style={{ color: colors.text, fontSize: 14, lineHeight: 20 }}>
              {t("mobile.live.idleExists", "You already have a stream that hasn't started (“{title}”). Setting up a new one replaces it.", { title: idle[0]?.title ?? "" })}
            </AppText>
            <Button title={t("mobile.live.openThatOne", "Open that one instead")} size="sm" variant="ghost" onPress={() => router.replace(`/live/studio/${idle[0]?.slug ?? ""}`)} style={{ alignSelf: "flex-start", paddingHorizontal: 0 }} />
          </View>
        </View>
      ) : null}

      <View style={{ gap: spacing.md }}>
        <TextField label={t("mobile.live.fieldTitle", "Title")} placeholder={t("mobile.live.fieldTitlePlaceholder", "Morning meditation")} value={title} onChangeText={setTitle} maxLength={LIVE_TITLE_MAX} returnKeyType="next" />
        <TextField
          label={t("mobile.live.fieldSummaryOptional", "Summary (optional)")}
          placeholder={t("mobile.live.summaryHint", "20 minutes, all welcome")}
          value={summary}
          onChangeText={setSummary}
          maxLength={LIVE_SUMMARY_MAX}
          multiline
        />
      </View>

      <View style={{ gap: spacing.sm + 2 }}>
        <SectionHeader title={t("mobile.live.fieldCategory", "Category")} />
        {cats.isPending ? (
          <LoadingView />
        ) : cats.isError ? (
          <AppText variant="caption" style={{ color: colors.danger }}>
            {t("mobile.live.categoriesLoadFailed", "Couldn't load the categories. Pull to refresh.")}
          </AppText>
        ) : noCategories ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.live.noCategoriesHint", "There are no live categories yet, so streams can't be set up. The team needs to add one first.")}
          </AppText>
        ) : (
          <View style={{ gap: spacing.md }} accessibilityRole="radiogroup" accessibilityLabel={t("mobile.live.fieldCategory", "Category")}>
            {groups.map((g) => (
              <View key={g.key || "everyday"} style={{ gap: spacing.sm }}>
                {groups.length > 1 ? (
                  <GroupHeading label={g.key ? t.msg(SECTIONS[g.key].title) : t("mobile.live.groupEveryday", "Everyday")} />
                ) : null}
                {g.closedRule ? (
                  <VerifiedOnlyNote text={t.msg(BROADCAST_RULE_NOTE[g.closedRule])} />
                ) : (
                  <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
                    {g.list.map((c) => {
                      const closed = c.canBroadcast === false;
                      return (
                        <Chip
                          key={c.id}
                          label={c.name}
                          emoji={closed ? "🔒" : undefined}
                          active={categoryId === c.id}
                          disabled={closed}
                          accessibilityLabel={closed ? t("mobile.cavalry.categoryClosedA11y", "{name}. {reason}", { name: c.name, reason: t.msg(BROADCAST_RULE_NOTE[c.broadcastRule]) }) : undefined}
                          onPress={() => setCategoryId(c.id)}
                        />
                      );
                    })}
                  </View>
                )}
              </View>
            ))}
          </View>
        )}
        {refused.length ? (
          <VerifiedOnlyNote
            text={refused
              .map((g) => t("mobile.cavalry.closedCategories", "{categories}: {reason}", { categories: g.names.join(", "), reason: t.msg(BROADCAST_RULE_NOTE[g.rule]) }))
              .join("\n")}
          />
        ) : null}
      </View>

      <View style={{ gap: spacing.sm + 2 }}>
        <SectionHeader title={t("mobile.live.whoCanWatch", "Who can watch")} />
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="radiogroup" accessibilityLabel={t("mobile.live.visibility", "Visibility")}>
          {VISIBILITY.map((o) => (
            <Chip
              key={o.value}
              label={t.msg(o.label)}
              active={visibility === o.value}
              onPress={() => {
                setVisibilityTouched(true);
                setVisibility(o.value);
              }}
            />
          ))}
        </View>
        <AppText variant="caption" tone="muted">
          {visibility === "PUBLIC"
            ? t("mobile.live.visibilityPublicHint", "Public: listed on Live while you're broadcasting.")
            : t("mobile.live.visibilityUnlistedHint", "Unlisted: only people with the link can watch. It never shows on Live.")}
        </AppText>
      </View>

      <ContentWarningField value={sensitive} onChange={(on) => setWarning({ categoryId, on })} />

      <View style={{ gap: spacing.sm, marginTop: spacing.xs }}>
        <SafetyNotice text={selected?.safetyNotice} />
        {status ? (
          <AppText variant="caption" align="center" style={{ color: colors.danger, fontWeight: "600" }} accessibilityLiveRegion="polite">
            {status}
          </AppText>
        ) : null}
        <Button
          title={t("mobile.live.continueToStudio", "Continue to studio")}
          loading={create.isPending}
          loadingTitle={t("mobile.live.settingUp", "Setting up…")}
          disabled={!!blocker || noCategories}
          onPress={submit}
        />
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.live.newSubtitle", "Set it up here, then check your camera in the studio before anyone can see you.")}
        </AppText>
      </View>
    </Page>
  );
}
