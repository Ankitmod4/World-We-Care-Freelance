import { useState } from "react";
import { Linking, View } from "react-native";
import { router } from "expo-router";
import { useSession } from "@/features/auth";
import { PushSettingRow } from "@/features/notifications";
import { settingsApi, useSettings } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { msg, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { areas, statusColors, useArea, useTheme, useThemeStore } from "@/theme";
import { AppText, Button, Card, ErrorView, GroupHeading, ListRow, LoadingView, Page, StatusPill, toast } from "@/ui";

/** Constants hold `msg(key, English)`; `t.msg()` translates at render time (see docs/i18n.md). */
const MODE_LABEL = {
  light: msg("mobile.settings.modeLight", "Light"),
  dark: msg("mobile.settings.modeDark", "Dark"),
  system: msg("mobile.settings.modeSystem", "Match my device"),
} as const;

export default function SettingsScreen() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("settings");
  const settings = useSettings();
  const signOut = useSession((s) => s.signOut);
  const mode = useThemeStore((s) => s.mode);

  const s = settings.data?.settings;
  const blockedCount = settings.data?.blocked.length ?? 0;

  const confirmSignOut = async () => {
    const ok = await confirmAction({
      title: t("mobile.settings.signOutConfirmTitle", "Sign out?"),
      message: t("mobile.settings.signOutConfirmMessage", "You can sign back in any time."),
      confirmText: t("mobile.settings.signOut", "Sign out"),
      destructive: true,
    });
    if (ok) await signOut();
  };

  const divider = { borderTopWidth: 1, borderTopColor: colors.borderSoft } as const;

  return (
    <Page area="settings" title={t("mobile.settings.title", "Settings")} subtitle={s?.email} refreshing={settings.isRefetching} onRefresh={() => void settings.refetch()}>
      {settings.isPending ? (
        <LoadingView />
      ) : settings.isError || !s ? (
        <ErrorView error={settings.error} onRetry={() => settings.refetch()} />
      ) : (
        <>
          <View style={{ gap: spacing.sm }}>
            <GroupHeading label={t("mobile.settings.groupAccount", "Account")} color={a.text} />
            <Card padding={spacing.sm}>
              <ListRow
                title={t("mobile.settings.email", "Email")}
                subtitle={s.pendingEmail ? t("mobile.settings.emailPending", "{email} · waiting to confirm {pending}", { email: s.email, pending: s.pendingEmail }) : s.email}
                icon="alternate-email"
                color={areas.profile.color}
                trailing={s.pendingEmail ? <StatusPill label={t("mobile.settings.pending", "Pending")} color={statusColors.warning} /> : undefined}
                onPress={() => router.push("/settings/email")}
              />
              <View style={divider}>
                <ListRow title={t("mobile.settings.password", "Password")} subtitle={t("mobile.settings.passwordHint", "Change it and sign out other devices")} icon="lock-outline" color={areas.profile.color} onPress={() => router.push("/settings/password")} />
              </View>
              <View style={divider}>
                <ListRow title={t("mobile.settings.profile", "Profile")} subtitle={t("mobile.settings.profileHint", "Name, photo, bio and location")} icon="badge" color={areas.profile.color} onPress={() => router.push("/profile-edit")} />
              </View>
            </Card>
          </View>

          <View style={{ gap: spacing.sm }}>
            <GroupHeading label={t("mobile.settings.groupPrivacy", "Privacy & safety")} color={a.text} />
            <Card padding={spacing.sm}>
              <ListRow
                title={t("mobile.settings.preferences", "Preferences")}
                subtitle={
                  s.anonymousByDefault
                    ? t("mobile.settings.postingAnonymous", "Posting anonymously by default")
                    : t("mobile.settings.postingNamed", "Posting with my name by default")
                }
                icon="visibility-off"
                color={areas.social.color}
                onPress={() => router.push("/settings/preferences")}
              />
              <View style={divider}>
                <ListRow
                  title={t("mobile.settings.blocked", "Blocked members")}
                  subtitle={
                    blockedCount
                      ? t.plural("mobile.settings.blockedCount", blockedCount, { one: "{count} blocked", other: "{count} blocked" })
                      : t("mobile.settings.blockedNone", "Nobody blocked")
                  }
                  icon="block"
                  color={areas.social.color}
                  onPress={() => router.push("/settings/blocked")}
                />
              </View>
              <View style={divider}>
                <DownloadDataRow />
              </View>
            </Card>
          </View>

          <View style={{ gap: spacing.sm }}>
            <GroupHeading label={t("mobile.settings.groupApp", "App")} color={a.text} />
            <Card padding={spacing.sm}>
              <ListRow title={t("mobile.settings.appearance", "Appearance")} subtitle={t.msg(MODE_LABEL[mode])} icon="palette" color={areas.journal.color} onPress={() => router.push("/settings/appearance")} />
              <View style={divider}>
                <ListRow title={t("mobile.settings.language", "Language")} subtitle={t("mobile.settings.languageHint", "App language and translating posts")} icon="translate" color={areas.search.color} onPress={() => router.push("/settings/language")} />
              </View>
              <View style={divider}>
                <PushSettingRow />
              </View>
              <View style={divider}>
                <ListRow title={t("mobile.settings.digest", "Daily digest email")} subtitle={t("mobile.settings.digestHint", "A morning note with today's reflection")} icon="mark-email-unread" color={areas.notifications.color} onPress={() => router.push("/settings/digest")} />
              </View>
            </Card>
          </View>

          <View style={{ gap: spacing.sm }}>
            <GroupHeading label={t("mobile.settings.groupAbout", "About")} color={a.text} />
            <Card padding={spacing.sm}>
              <ListRow title={t("mobile.settings.terms", "Terms")} icon="description" color={a.color} trailing={undefined} onPress={() => openOnWeb("/terms")} />
              <View style={divider}>
                <ListRow title={t("mobile.settings.privacy", "Privacy policy")} icon="privacy-tip" color={a.color} onPress={() => openOnWeb("/privacy")} />
              </View>
              <View style={divider}>
                <ListRow title={t("mobile.settings.contact", "Contact us")} icon="support-agent" color={a.color} onPress={() => openOnWeb("/contact")} />
              </View>
              <View style={divider}>
                <ListRow title={t("mobile.settings.help", "Help and support")} subtitle={t("mobile.settings.helpHint", "Urgent help lines and common questions")} icon="sos" color={a.color} onPress={() => openOnWeb("/help")} />
              </View>
              <View style={divider}>
                <ListRow title={t("mobile.settings.admin", "Admin console")} subtitle={t("mobile.settings.adminHint", "For the World We Care team (separate sign-in)")} icon="admin-panel-settings" color={areas.admin.color} onPress={() => router.push("/admin")} />
              </View>
            </Card>
            <AppText variant="caption" tone="muted" align="center">
              {t("mobile.settings.memberSince", "Member since {date}", { date: t.date(s.createdAt, { month: "long", year: "numeric" }) })}
            </AppText>
          </View>

          <Button title={t("mobile.settings.signOut", "Sign out")} icon="logout" variant="secondary" color={a.color} onPress={() => void confirmSignOut()} />

          <Card color={statusColors.danger} tinted>
            <AppText variant="cardTitle" style={{ color: colors.danger }}>
              {t("mobile.settings.dangerZone", "Danger zone")}
            </AppText>
            <AppText variant="caption" tone="muted">
              {t("mobile.settings.dangerHint", "Pause or permanently delete your account.")}
            </AppText>
            <Button title={t("mobile.settings.dangerButton", "Deactivate or delete account")} variant="danger" onPress={() => router.push("/settings/danger")} />
          </Card>
        </>
      )}
    </Page>
  );
}

/** "Download your data": the server gives a short-lived link and the phone's browser downloads the file. */
function DownloadDataRow() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const download = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const { url } = await settingsApi.dataExportLink();
      await Linking.openURL(url);
      toast(t("mobile.settings.downloadStarted", "Your data is downloading in your browser."), "info");
    } catch (e) {
      toast(errorMessage(e, t("mobile.settings.downloadFailed", "Couldn't prepare your data. Try again.")), "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <ListRow
      title={t("mobile.settings.downloadData", "Download your data")}
      subtitle={t("mobile.settings.downloadDataHint", "Everything you've written and done here, as a file")}
      icon="archive"
      color={areas.profile.color}
      onPress={() => void download()}
    />
  );
}
