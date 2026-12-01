/** Which language "Translate" on posts, comments and gratitude uses (feed.md → Translate content). */
import { Pressable, View } from "react-native";
import { defaultTranslateLocale, useLocales, useTranslateLocale } from "@/features/feed";
import { alpha, useArea, useTheme } from "@/theme";
import { AppText, Card, EmptyState, ErrorView, Icon, LoadingView, Page, toast } from "@/ui";

export default function LanguageScreen() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("search");
  const locales = useLocales();
  const chosen = useTranslateLocale((s) => s.locale);
  const setLocale = useTranslateLocale((s) => s.setLocale);
  const list = (locales.data ?? []).filter((l) => l.code !== "en");
  const current = chosen ?? defaultTranslateLocale(locales.data ?? []);

  return (
    <Page area="search" back title="Translate into 🌐" subtitle="Tap Translate on a post or comment to read it in this language." refreshing={locales.isRefetching} onRefresh={() => void locales.refetch()}>
      {locales.isPending ? (
        <LoadingView />
      ) : locales.isError ? (
        <ErrorView error={locales.error} onRetry={() => locales.refetch()} />
      ) : list.length === 0 ? (
        <EmptyState emoji="🌐" title="No other languages yet" message="The team hasn't switched on any translation languages." color={a.color} />
      ) : (
        <Card padding={spacing.xs}>
          {list.map((l) => {
            const on = l.code === current;
            return (
              <Pressable
                key={l.code}
                onPress={() => {
                  setLocale(l.code);
                  toast(`Translations will be in ${l.name} ✨`, "success");
                }}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                accessibilityLabel={`${l.name}, ${l.nativeName}`}
                style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 52, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: on ? alpha(a.color, "14") : "transparent" }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="label">{l.nativeName}</AppText>
                  <AppText variant="caption" tone="muted">
                    {l.name} · {l.code}
                    {l.direction === "RTL" ? " · right to left" : ""}
                  </AppText>
                </View>
                <Icon name={on ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={on ? a.color : colors.textMuted} />
              </Pressable>
            );
          })}
        </Card>
      )}
    </Page>
  );
}
