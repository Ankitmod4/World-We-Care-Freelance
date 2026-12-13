/**
 * Settings → Sensitive content (GET/PUT /api/user/settings/sensitive-content):
 * how posts, broadcasts and help requests with a content warning (may show
 * injury, violence or death) are shown. Warn first (default), show straight
 * away, or leave them out of feeds and lists (opened directly, they still warn
 * first). Saves as it's tapped.
 */
import { Pressable, View } from "react-native";
import { useSaveSensitivePref, useSensitivePref } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText, Card, ErrorView, GroupHeading, Icon, LoadingView, Page, toast } from "@/ui";
import type { ContentWarnings } from "@/types/api-types";

type Pref = ContentWarnings.Pref;

const OPTIONS: readonly { value: Pref; title: Msg; hint: Msg }[] = [
  {
    value: "WARN",
    title: msg("mobile.sensitive.prefWarn", "Warn me first (recommended)"),
    hint: msg("mobile.sensitive.prefWarnHint", "Photos, videos and broadcasts are covered until you tap View."),
  },
  {
    value: "SHOW",
    title: msg("mobile.sensitive.prefShow", "Show it straight away"),
    hint: msg("mobile.sensitive.prefShowHint", "No cover. A small “Sensitive” label still shows."),
  },
  {
    value: "HIDE",
    title: msg("mobile.sensitive.prefHide", "Don't show it in feeds and lists"),
    hint: msg("mobile.sensitive.prefHideHint", "Left out of the feed, Live and help requests. If you open one from a link, you're warned first."),
  },
];

export default function SensitiveContentScreen() {
  const { colors, spacing, radius, gold } = useTheme();
  const t = useT();
  const pref = useSensitivePref();
  const save = useSaveSensitivePref();
  const current = pref.data?.pref;

  const choose = (value: Pref) => {
    if (value === current) return;
    save.mutate({ pref: value }, { onError: (e) => toast(errorMessage(e, t("mobile.sensitive.saveFailed", "Couldn't save that change. Try again.")), "error") });
  };

  return (
    <Page area="settings" title={t("mobile.sensitive.settingsTitle", "Sensitive content")} back refreshing={pref.isRefetching} onRefresh={() => void pref.refetch()}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20, marginTop: -spacing.xs }}>
        {t("mobile.sensitive.settingsIntro", "Some posts, broadcasts and help requests carry a content warning because they may show injury, violence or death. Choose how you see them.")}
      </AppText>

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.sensitive.settingsHeading", "When something has a content warning")} />
        {pref.isPending ? (
          <LoadingView />
        ) : pref.isError || !current ? (
          <ErrorView error={pref.error} onRetry={() => void pref.refetch()} />
        ) : (
          <Card padding={spacing.xs}>
            <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.sensitive.settingsTitle", "Sensitive content")}>
              {OPTIONS.map((o) => {
                const on = current === o.value;
                const title = t.msg(o.title);
                const hint = t.msg(o.hint);
                return (
                  <Pressable
                    key={o.value}
                    onPress={() => choose(o.value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: on }}
                    accessibilityLabel={`${title}, ${hint}`}
                    style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: on ? alpha(gold, "14") : "transparent" }}
                  >
                    <View style={{ flex: 1, gap: 2 }}>
                      <AppText variant="label">{title}</AppText>
                      <AppText variant="caption" tone="muted">
                        {hint}
                      </AppText>
                    </View>
                    <Icon name={on ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={on ? gold : colors.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          </Card>
        )}
      </View>

      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18, paddingHorizontal: spacing.xs }}>
        {t("mobile.sensitive.settingsNote", "Your own posts, broadcasts and requests always show as they are. Members are 18 or over.")}
      </AppText>
    </Page>
  );
}
