import { View } from "react-native";
import { router } from "expo-router";
import { useSession } from "@/features/auth";
import { useSettings } from "@/features/settings";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { areas, statusColors, useArea, useTheme, useThemeStore } from "@/theme";
import { AppText, Button, Card, ErrorView, GroupHeading, ListRow, LoadingView, Page, StatusPill } from "@/ui";

const MODE_LABEL = { light: "Light", dark: "Dark", system: "Match my device" } as const;

export default function SettingsScreen() {
  const { colors, spacing } = useTheme();
  const a = useArea("settings");
  const settings = useSettings();
  const signOut = useSession((s) => s.signOut);
  const mode = useThemeStore((s) => s.mode);

  const s = settings.data?.settings;
  const blockedCount = settings.data?.blocked.length ?? 0;

  const confirmSignOut = async () => {
    if (await confirmAction({ title: "Sign out?", message: "You can sign back in any time.", confirmText: "Sign out", destructive: true })) await signOut();
  };

  const divider = { borderTopWidth: 1, borderTopColor: colors.borderSoft } as const;

  return (
    <Page area="settings" title="Settings ⚙️" subtitle={s?.email} refreshing={settings.isRefetching} onRefresh={() => void settings.refetch()}>
      {settings.isPending ? (
        <LoadingView />
      ) : settings.isError || !s ? (
        <ErrorView error={settings.error} onRetry={() => settings.refetch()} />
      ) : (
        <>
          <View style={{ gap: spacing.sm }}>
            <GroupHeading label="Account" color={a.text} />
            <Card padding={spacing.sm}>
              <ListRow
                title="Email"
                subtitle={s.pendingEmail ? `${s.email} · waiting to confirm ${s.pendingEmail}` : s.email}
                icon="alternate-email"
                color={areas.profile.color}
                trailing={s.pendingEmail ? <StatusPill label="Pending" color={statusColors.warning} /> : undefined}
                onPress={() => router.push("/settings/email")}
              />
              <View style={divider}>
                <ListRow title="Password" subtitle="Change it and sign out other devices" icon="lock-outline" color={areas.profile.color} onPress={() => router.push("/settings/password")} />
              </View>
              <View style={divider}>
                <ListRow title="Profile" subtitle="Name, photo, bio and location" icon="badge" color={areas.profile.color} onPress={() => router.push("/profile-edit")} />
              </View>
            </Card>
          </View>

          <View style={{ gap: spacing.sm }}>
            <GroupHeading label="Privacy & safety" color={a.text} />
            <Card padding={spacing.sm}>
              <ListRow
                title="Preferences"
                subtitle={s.anonymousByDefault ? "Posting anonymously by default" : "Posting with my name by default"}
                icon="visibility-off"
                color={areas.social.color}
                onPress={() => router.push("/settings/preferences")}
              />
              <View style={divider}>
                <ListRow
                  title="Blocked members"
                  subtitle={blockedCount ? `${blockedCount} blocked` : "Nobody blocked"}
                  icon="block"
                  color={areas.social.color}
                  onPress={() => router.push("/settings/blocked")}
                />
              </View>
            </Card>
          </View>

          <View style={{ gap: spacing.sm }}>
            <GroupHeading label="App" color={a.text} />
            <Card padding={spacing.sm}>
              <ListRow title="Appearance" subtitle={MODE_LABEL[mode]} icon="palette" color={areas.journal.color} onPress={() => router.push("/settings/appearance")} />
              <View style={divider}>
                <ListRow title="Translate into" subtitle="Language for translating posts and comments" icon="translate" color={areas.search.color} onPress={() => router.push("/settings/language")} />
              </View>
              <View style={divider}>
                <ListRow title="Daily digest email" subtitle="A morning note with today's reflection" icon="mark-email-unread" color={areas.notifications.color} onPress={() => router.push("/settings/digest")} />
              </View>
            </Card>
          </View>

          <View style={{ gap: spacing.sm }}>
            <GroupHeading label="About" color={a.text} />
            <Card padding={spacing.sm}>
              <ListRow title="Terms" icon="description" color={a.color} trailing={undefined} onPress={() => openOnWeb("/terms")} />
              <View style={divider}>
                <ListRow title="Privacy policy" icon="privacy-tip" color={a.color} onPress={() => openOnWeb("/privacy")} />
              </View>
              <View style={divider}>
                <ListRow title="Contact us" icon="support-agent" color={a.color} onPress={() => openOnWeb("/contact")} />
              </View>
              <View style={divider}>
                <ListRow title="Admin console" subtitle="For the World We Care team (separate sign-in)" icon="admin-panel-settings" color={areas.admin.color} onPress={() => router.push("/admin")} />
              </View>
            </Card>
            <AppText variant="caption" tone="muted" align="center">
              Member since {new Date(s.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" })}
            </AppText>
          </View>

          <Button title="Sign out" icon="logout" variant="secondary" color={a.color} onPress={() => void confirmSignOut()} />

          <Card color={statusColors.danger} tinted>
            <AppText variant="cardTitle" style={{ color: colors.danger }}>
              Danger zone ⚠️
            </AppText>
            <AppText variant="caption" tone="muted">
              Pause or permanently delete your account.
            </AppText>
            <Button title="Deactivate or delete account" variant="danger" onPress={() => router.push("/settings/danger")} />
          </Card>
        </>
      )}
    </Page>
  );
}
