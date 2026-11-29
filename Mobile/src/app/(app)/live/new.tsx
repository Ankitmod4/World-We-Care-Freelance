/**
 * Go live — set up a stream (POST /api/user/live). Creates it IDLE; the
 * camera starts in the studio. If the member can't stream, the server's
 * reason (blockedReason from /live/mine) is shown instead of the form.
 */
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@/lib/api";
import { confirmAction } from "@/lib/utils/confirm";
import { LIVE_SUMMARY_MAX, LIVE_TITLE_MAX, liveApi, liveKeys, useLiveCategories, useMyStreams } from "@/features/live";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Button, EmptyState, ErrorView, FormSection, GradientButton, Icon, LedeInput, LoadingView, Page, SegmentedControl, SelectField, StickyBar, TitleInput, toast } from "@/ui";
import type { MessagingLive as L } from "@/types/api-types";

const VISIBILITY = [
  { value: "PUBLIC", label: "🌍 Public" },
  { value: "UNLISTED", label: "🔗 Unlisted" },
] as const satisfies readonly { value: L.LiveVisibility; label: string }[];

export default function GoLiveScreen() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("live");
  const qc = useQueryClient();
  const mine = useMyStreams();
  const cats = useLiveCategories();

  const [title, setTitle] = useState("");
  const [summary, setSummary] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [visibility, setVisibility] = useState<L.LiveVisibility>("PUBLIC");
  const [serverError, setServerError] = useState<string | null>(null);

  const t = title.trim();
  const dirty = !!(title || summary || categoryId);
  const idle = (mine.data?.streams ?? []).filter((s) => s.status === "IDLE");
  const blocker = !t ? "Give your stream a title." : t.length > LIVE_TITLE_MAX ? "Keep the title under 200 characters." : !categoryId ? "Choose a category so people can find your stream." : null;

  const create = useMutation({
    mutationFn: (b: L.LiveCreateRequest) => liveApi.create(b),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: liveKeys.all });
      toast("Your stream is ready 🎥", "success");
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
    create.mutate({ title: t, categoryId, summary: summary.trim() || null, visibility });
  };

  const leave = async () => {
    if (dirty && !create.isSuccess && !(await confirmAction({ title: "Discard this stream?", message: "What you've written will be lost.", confirmText: "Discard", destructive: true }))) return;
    if (router.canGoBack()) router.back();
    else router.replace("/live");
  };

  const header = { area: "live" as const, title: "Go live 🎥", back: true, onBack: () => void leave() };

  if (mine.isPending) {
    return (
      <Page {...header} subtitle="Set up your broadcast.">
        <LoadingView />
      </Page>
    );
  }
  if (mine.isError) {
    return (
      <Page {...header} subtitle="Set up your broadcast." refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()}>
        <ErrorView error={mine.error} onRetry={() => void mine.refetch()} />
      </Page>
    );
  }

  const blocked = mine.data.blockedReason;
  if (blocked) {
    const broadcasting = /already broadcasting|at the limit/i.test(blocked);
    return (
      <Page {...header} subtitle="Set up your broadcast." refreshing={mine.isRefetching} onRefresh={() => void mine.refetch()}>
        <EmptyState
          emoji={broadcasting ? "📡" : "🔒"}
          title={broadcasting ? "You're already on air" : "You can't go live just now"}
          message={blocked}
          color={a.color}
          actionLabel={broadcasting ? "Go to my streams" : "Back to Live"}
          onAction={() => router.replace(broadcasting ? "/live/mine" : "/live")}
        />
        {!broadcasting ? (
          <AppText variant="caption" tone="muted" align="center">
            Going live is switched on by the World We Care team. If you think this is a mistake, contact support.
          </AppText>
        ) : null}
      </Page>
    );
  }

  const noCategories = cats.isSuccess && cats.data.length === 0;

  return (
    <Page
      {...header}
      subtitle="Set it up here, then check your camera in the studio before anyone can see you."
      refreshing={cats.isRefetching}
      onRefresh={() => void cats.refetch()}
      footer={
        <StickyBar status={serverError ?? blocker ?? "Ready — next stop, your studio ✨"} statusTone={serverError ? "danger" : blocker ? (dirty ? "danger" : "muted") : "success"}>
          <GradientButton title="Continue to studio" icon="arrow-forward" loading={create.isPending} loadingTitle="Setting up…" disabled={!!blocker || noCategories} gradient={[a.strong, a.deep]} onPress={submit} />
        </StickyBar>
      }
    >
      {idle.length ? (
        <View style={{ flexDirection: "row", gap: spacing.sm, padding: spacing.md, borderRadius: radius.lg, backgroundColor: alpha(a.color, "12"), borderWidth: 1, borderColor: alpha(a.color, "40") }}>
          <Icon name="info-outline" size={18} color={a.text} />
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="caption" style={{ color: colors.text }}>
              You already have a stream that hasn't started (“{idle[0]?.title}”). Setting up a new one replaces it.
            </AppText>
            <Button title="Open that one instead" size="sm" variant="ghost" color={a.strong} onPress={() => router.replace(`/live/studio/${idle[0]?.slug ?? ""}`)} style={{ alignSelf: "flex-start" }} />
          </View>
        </View>
      ) : null}

      <FormSection step={1} title="What's it about?" color={a.strong}>
        <TitleInput label="Title" placeholder="Morning meditation" value={title} onChangeText={setTitle} maxLength={LIVE_TITLE_MAX} color={a.color} />
        <SelectField
          label="Category"
          value={categoryId}
          options={(cats.data ?? []).map((c) => ({ value: c.id, label: c.name, emoji: c.emoji, hint: c.description }))}
          onChange={setCategoryId}
          placeholder={cats.isPending ? "Loading…" : noCategories ? "No categories yet" : "Choose a category"}
          error={cats.isError ? "Couldn't load the categories. Pull to refresh." : noCategories ? "There are no live categories yet, so streams can't be set up. The team needs to add one first." : undefined}
          disabled={!cats.data?.length}
        />
        <LedeInput label="Summary" placeholder="20 minutes, all welcome (optional)" value={summary} onChangeText={setSummary} maxLength={LIVE_SUMMARY_MAX} color={a.color} />
      </FormSection>

      <FormSection step={2} title="Who can find it?" color={a.strong}>
        <SegmentedControl options={VISIBILITY} value={visibility} onChange={setVisibility} color={a.strong} accessibilityLabel="Visibility" />
        <AppText variant="caption" tone="muted">
          {visibility === "PUBLIC" ? "Public: listed on Live while you're broadcasting." : "Unlisted: only people with the link can watch. It never shows on Live."}
        </AppText>
      </FormSection>
    </Page>
  );
}
