/**
 * Settings → Language.
 *  1. App language: the language of the app's own buttons and labels (docs/i18n.md).
 *  2. Translate into: which language "Translate" on posts, comments and gratitude uses (feed.md → Translate content).
 */
import { Pressable, View } from "react-native";
import { defaultTranslateLocale, useLocales, useTranslateLocale } from "@/features/feed";
import { needsRestartForDirection, pickDefaultLocale, useAppLocales, useI18n, useT } from "@/lib/i18n";
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, Page, toast } from "@/ui";

interface Option {
  id: string;
  title: string;
  subtitle: string;
  on: boolean;
  onPress: () => void;
}

function OptionList({ options, color }: { options: Option[]; color: string }) {
  const { colors, spacing, radius } = useTheme();
  return (
    <Card padding={spacing.xs}>
      {options.map((o) => (
        <Pressable
          key={o.id}
          onPress={o.onPress}
          accessibilityRole="radio"
          accessibilityState={{ checked: o.on }}
          accessibilityLabel={`${o.title}, ${o.subtitle}`}
          style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: o.on ? alpha(color, "14") : "transparent" }}
        >
          <View style={{ flex: 1 }}>
            <AppText variant="label">{o.title}</AppText>
            <AppText variant="caption" tone="muted">
              {o.subtitle}
            </AppText>
          </View>
          <Icon name={o.on ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={o.on ? color : colors.textMuted} />
        </Pressable>
      ))}
    </Card>
  );
}

export default function LanguageScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("search");

  /* ── app language ── */
  const appLocales = useAppLocales();
  const chosenApp = useI18n((s) => s.chosen);
  const setChosenApp = useI18n((s) => s.setChosen);
  const direction = useI18n((s) => s.direction);
  const enabled = appLocales.data ?? [];
  const deviceDefault = enabled.find((l) => l.code === pickDefaultLocale(enabled));
  const rtlLabel = t("mobile.language.rtl", "right to left");

  const appOptions: Option[] = [
    {
      id: "device",
      title: t("mobile.language.deviceDefault", "Same as my device"),
      subtitle: deviceDefault ? deviceDefault.nativeName : t("mobile.language.english", "English"),
      on: chosenApp === null,
      onPress: () => setChosenApp(null),
    },
    ...enabled.map((l) => ({
      id: l.code,
      title: l.nativeName,
      subtitle: `${l.name} · ${l.code}${l.direction === "RTL" ? ` · ${rtlLabel}` : ""}`,
      on: chosenApp === l.code,
      onPress: () => {
        setChosenApp(l.code);
        toast(t("mobile.language.appChanged", "App language: {name}", { name: l.nativeName }), "success");
      },
    })),
  ];

  /* ── content translation (unchanged behaviour) ── */
  const locales = useLocales();
  const chosen = useTranslateLocale((s) => s.locale);
  const setLocale = useTranslateLocale((s) => s.setLocale);
  const list = (locales.data ?? []).filter((l) => l.code !== "en");
  const current = chosen ?? defaultTranslateLocale(locales.data ?? []);
  const translateOptions: Option[] = list.map((l) => ({
    id: l.code,
    title: l.nativeName,
    subtitle: `${l.name} · ${l.code}${l.direction === "RTL" ? ` · ${rtlLabel}` : ""}`,
    on: l.code === current,
    onPress: () => {
      setLocale(l.code);
      toast(t("mobile.language.translateChanged", "Translations will be in {name} ✨", { name: l.name }), "success");
    },
  }));

  return (
    <Page
      area="search"
      back
      title={t("mobile.language.title", "Language 🌐")}
      subtitle={t("mobile.language.subtitle", "The app's language, and the language posts are translated into.")}
      refreshing={locales.isRefetching || appLocales.isRefetching}
      onRefresh={() => {
        void locales.refetch();
        void appLocales.refetch();
      }}
    >
      <View style={{ gap: spacing.sm }}>
        <GroupHeading label={t("mobile.language.appHeading", "App language")} color={a.text} />
        {appLocales.isPending ? (
          <LoadingView />
        ) : appLocales.isError ? (
          <ErrorView error={appLocales.error} onRetry={() => appLocales.refetch()} />
        ) : (
          <OptionList options={appOptions} color={a.color} />
        )}
        {needsRestartForDirection(direction) ? (
          <Card color={statusColors.warning} tinted>
            <AppText variant="label" style={{ color: colors.warning }}>
              {t("mobile.language.restartTitle", "Restart to finish")}
            </AppText>
            <AppText variant="caption" tone="muted">
              {direction === "RTL"
                ? t("mobile.language.restartRtl", "Close and reopen the app to switch to the right-to-left layout.")
                : t("mobile.language.restartLtr", "Close and reopen the app to switch to the left-to-right layout.")}
            </AppText>
          </Card>
        ) : null}
      </View>

      <View style={{ gap: spacing.sm }}>
        <GroupHeading label={t("mobile.language.translateHeading", "Translate posts into")} color={a.text} />
        <AppText variant="caption" tone="muted">
          {t("mobile.language.translateHint", "Tap Translate on a post or comment to read it in this language.")}
        </AppText>
        {locales.isPending ? (
          <LoadingView />
        ) : locales.isError ? (
          <ErrorView error={locales.error} onRetry={() => locales.refetch()} />
        ) : list.length === 0 ? (
          <EmptyState
            emoji="🌐"
            title={t("mobile.language.noneTitle", "No other languages yet")}
            message={t("mobile.language.noneMessage", "The team hasn't switched on any translation languages.")}
            color={a.color}
          />
        ) : (
          <OptionList options={translateOptions} color={a.color} />
        )}
      </View>
    </Page>
  );
}
