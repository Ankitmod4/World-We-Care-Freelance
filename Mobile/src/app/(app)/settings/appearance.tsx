import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { THEMES, TONES, useAppearance, useLocalAccountPrefs, useSaveAppearance } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { AppearanceTiles } from "@/features/profile";
import { useT } from "@/lib/i18n";
import { useTheme, useThemeStore, useTintedFill, type AppearanceMode } from "@/theme";
import { AppText, Button, Card, Chip, GroupHeading, Icon, LoadingView, Page, toast, useTileMinWidth } from "@/ui";
import type { Account } from "@/types/api-types";

export default function AppearanceScreen() {
  const { colors, spacing, radius, gold } = useTheme();
  const tinted = useTintedFill();
  const tileMin = useTileMinWidth(108);
  const t = useT();
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const [prefs, setPrefs] = useLocalAccountPrefs();
  const save = useSaveAppearance();
  const server = useAppearance();

  // The server copy is the source of truth (it follows the member across
  // devices); the device copy is only shown until it arrives, or offline.
  const saved = server.data?.appearance;
  useEffect(() => {
    if (!saved) return;
    if (saved.appearanceMode !== useThemeStore.getState().mode) setMode(saved.appearanceMode);
    setPrefs({ themeId: saved.colorThemeId ?? "sky", tone: saved.brandTone });
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const themeId = saved ? (saved.colorThemeId ?? "sky") : prefs.themeId;
  const tone = saved ? saved.brandTone : prefs.tone;

  const persist = (body: Account.AccountAppearanceRequest, message: string) =>
    save.mutate(body, {
      onSuccess: () => toast(message, "success"),
      onError: (e) => toast(t("mobile.settings.savedDeviceOnly", "Saved on this device only. {error}", { error: errorMessage(e) }), "error"),
    });

  const chooseMode = (m: AppearanceMode) => {
    setMode(m);
    persist({ appearanceMode: m }, t("mobile.settings.appearanceSaved", "Appearance saved"));
  };

  const chooseTheme = (id: Account.AccountThemeId) => {
    setPrefs({ themeId: id });
    persist({ colorThemeId: id }, t("mobile.settings.themeSaved", "Theme saved for the website"));
  };

  const chooseTone = (tone: Account.AccountBrandTone) => {
    setPrefs({ tone });
    persist({ brandTone: tone }, t("mobile.settings.toneSaved", "Tone saved for the website"));
  };

  return (
    <Page area="profile" back title={t("mobile.settings.appearanceTitle", "Appearance")} subtitle={t("mobile.settings.appearanceSubtitle", "Make it feel like yours.")} refreshing={server.isRefetching} onRefresh={() => void server.refetch()}>
      {server.isLoading ? (
        <LoadingView />
      ) : server.isError ? (
        <Card padding={spacing.lg}>
          <AppText variant="caption" tone="muted">
            {t("mobile.settings.appearanceLoadFailed", "Couldn't load your saved choices, so this shows what this device remembers. {error}", { error: errorMessage(server.error) })}
          </AppText>
          <Button title={t("mobile.settings.tryAgain", "Try again")} variant="secondary" size="sm" onPress={() => void server.refetch()} />
        </Card>
      ) : null}

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.settings.lightOrDark", "Light or dark")} />
        <AppearanceTiles value={mode} onChange={chooseMode} />
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.settings.modeMatchHint", "\"Match phone\" follows your phone or computer setting.")}
        </AppText>
      </View>

      <GroupHeading label={t("mobile.settings.websiteHeading", "On the website")} />
      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">{t("mobile.settings.websiteTheme", "Website colour theme")}</AppText>
        <AppText variant="caption" tone="muted">
          {t("mobile.settings.websiteThemeHint", "Applies to worldwecare.com. The app keeps its own colours for each area.")}
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {THEMES.map((th) => {
            const active = themeId === th.id;
            return (
              <Pressable
                key={th.id}
                onPress={() => chooseTheme(th.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${t.msg(th.name)}. ${t.msg(th.blurb)}`}
                style={{
                  flexBasis: "30%",
                  minWidth: tileMin,
                  flexGrow: 1,
                  padding: spacing.sm,
                  gap: spacing.xs,
                  borderRadius: radius.lg,
                  borderWidth: active ? 2 : 1,
                  borderColor: active ? gold : colors.border,
                  backgroundColor: active ? tinted(gold, "14") : colors.surface,
                }}
              >
                <View style={{ height: 28, borderRadius: radius.md, backgroundColor: th.swatch }} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                  <AppText variant="label" style={{ flex: 1 }}>
                    {t.msg(th.name)}
                  </AppText>
                  {active ? <Icon name="check-circle" size={16} color={gold} /> : null}
                </View>
                <AppText variant="caption" tone="muted">
                  {t.msg(th.blurb)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">{t("mobile.settings.websiteTone", "Website colour strength")}</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {TONES.map((tn) => (
            <Chip
              key={tn.value}
              label={t.msg(tn.label)}
              active={tone === tn.value}
              onPress={() => chooseTone(tn.value)}
            />
          ))}
        </View>
      </Card>
    </Page>
  );
}
