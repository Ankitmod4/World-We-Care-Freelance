import { useEffect } from "react";
import { ActivityIndicator, Pressable, View } from "react-native";
import { THEMES, TONES, useAppearance, useLocalAccountPrefs, useSaveAppearance } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { alpha, useArea, useTheme, useThemeStore, type AppearanceMode } from "@/theme";
import { AppText, Button, Card, Chip, Icon, Page, SegmentedControl, toast } from "@/ui";
import type { Account } from "@/types/api-types";

const MODES: readonly { value: AppearanceMode; label: string }[] = [
  { value: "dark", label: "🌙 Dark" },
  { value: "light", label: "☀️ Light" },
  { value: "system", label: "📱 Device" },
];

export default function AppearanceScreen() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("journal");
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
      onError: (e) => toast(`Saved on this device only. ${errorMessage(e)}`, "error"),
    });

  const chooseMode = (m: AppearanceMode) => {
    setMode(m);
    persist({ appearanceMode: m }, "Appearance saved ✨");
  };

  const chooseTheme = (id: Account.AccountThemeId) => {
    setPrefs({ themeId: id });
    persist({ colorThemeId: id }, "Theme saved for the website ✨");
  };

  const chooseTone = (tone: Account.AccountBrandTone) => {
    setPrefs({ tone });
    persist({ brandTone: tone }, "Tone saved for the website ✨");
  };

  return (
    <Page area="journal" title="Appearance 🎨" subtitle="Make it feel like yours." refreshing={server.isRefetching} onRefresh={() => void server.refetch()}>
      {server.isLoading ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }} accessibilityLiveRegion="polite">
          <ActivityIndicator color={a.strong} />
          <AppText variant="caption" tone="muted">
            Loading your saved choices…
          </AppText>
        </View>
      ) : server.isError ? (
        <Card padding={spacing.lg}>
          <AppText variant="caption" tone="muted">
            Couldn't load your saved choices, so this shows what this device remembers. {errorMessage(server.error)}
          </AppText>
          <Button title="Try again" variant="secondary" size="sm" color={a.strong} onPress={() => void server.refetch()} />
        </Card>
      ) : null}

      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">Light or dark</AppText>
        <SegmentedControl options={MODES} value={mode} onChange={chooseMode} color={a.strong} accessibilityLabel="Appearance mode" />
        <AppText variant="caption" tone="muted">
          "Device" follows your phone or computer setting.
        </AppText>
      </Card>

      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">Website colour theme</AppText>
        <AppText variant="caption" tone="muted">
          Applies to worldwecare.com. The app keeps its own colours for each area.
        </AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {THEMES.map((t) => {
            const active = themeId === t.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => chooseTheme(t.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`${t.name}. ${t.blurb}`}
                style={{
                  flexBasis: "30%",
                  flexGrow: 1,
                  padding: spacing.sm,
                  gap: spacing.xs,
                  borderRadius: radius.lg,
                  borderWidth: active ? 2 : 1,
                  borderColor: active ? t.swatch : colors.border,
                  backgroundColor: active ? alpha(t.swatch, "14") : colors.surface,
                }}
              >
                <View style={{ height: 28, borderRadius: radius.md, backgroundColor: t.swatch }} />
                <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
                  <AppText variant="label" style={{ flex: 1 }}>
                    {t.name}
                  </AppText>
                  {active ? <Icon name="check-circle" size={16} color={t.swatch} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>

      <Card padding={spacing.lg}>
        <AppText variant="cardTitle">Website colour strength</AppText>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {TONES.map((t) => (
            <Chip
              key={t.value}
              label={t.label}
              color={a.color}
              activeColor={a.strong}
              textColor={a.text}
              active={tone === t.value}
              onPress={() => chooseTone(t.value)}
            />
          ))}
        </View>
      </Card>
    </Page>
  );
}
