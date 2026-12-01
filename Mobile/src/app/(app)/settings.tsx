import { Alert, View } from "react-native";
import { useSession } from "@/features/auth";
import { api } from "@/lib/api";
import { useTheme, useThemeStore, type AppearanceMode } from "@/theme";
import { AppText, GlassSurface, ListRow, Screen, SectionHeader, SegmentedControl } from "@/ui";
import type { Account } from "@/types/api-types";

const MODES: { value: AppearanceMode; label: string }[] = [
  { value: "system", label: "System" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

/**
 * Settings, in the glass style. Only appearance and sign-out are built so
 * far; the full list (email, password, digest, blocked, deactivate, delete)
 * is in docs/features/account.md and comes in its own page pass.
 *
 * Appearance is saved on the device immediately and synced to the account
 * (PATCH /api/user/settings/appearance) so the website follows too.
 */
export default function SettingsScreen() {
  const { spacing } = useTheme();
  const signOut = useSession((s) => s.signOut);
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);

  const changeMode = (m: AppearanceMode) => {
    setMode(m);
    const body: Account.AccountAppearanceRequest = { appearanceMode: m };
    // Best effort: the device setting already applied; a failed sync is retried on the next change.
    void api.patch("/api/user/settings/appearance", body).catch(() => {});
  };

  const confirmSignOut = () =>
    Alert.alert("Sign out?", undefined, [
      { text: "Cancel", style: "cancel" },
      { text: "Sign out", style: "destructive", onPress: () => void signOut() },
    ]);

  return (
    <Screen scroll edges={["bottom"]} wash="tint">
      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Appearance" />
        <GlassSurface contentStyle={{ gap: spacing.sm }}>
          <SegmentedControl segments={MODES} value={mode} onChange={changeMode} />
          <AppText variant="caption" tone="muted">
            System follows your phone's light or dark setting.
          </AppText>
        </GlassSurface>
      </View>

      <View style={{ gap: spacing.sm }}>
        <SectionHeader title="Account" />
        <GlassSurface padding={0}>
          <ListRow icon="user" title="Sign out" danger chevron={false} onPress={confirmSignOut} />
        </GlassSurface>
      </View>
    </Screen>
  );
}
