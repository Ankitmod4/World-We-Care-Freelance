/**
 * Settings (p47): appearance tiles right on the page, then the main card
 * (language, translation, email, password, notifications, daily digest), then
 * everything else the account needs (privacy, your data, about, sign out,
 * deactivate / delete).
 */
import { useState } from "react";
import { Linking, View } from "react-native";
import { router, type Href } from "expo-router";
import { useSession } from "@/features/auth";
import { defaultTranslateLocale, useLocales, useTranslateLocale } from "@/features/feed";
import { AppearanceTiles, SettingsCard, SettingsRow } from "@/features/profile";
import { settingsApi, useDigest, useLocalAccountPrefs, useSaveAppearance, useSaveDigest, useSettings } from "@/features/settings";
import { verifyLabels } from "@/features/verification";
import { errorMessage } from "@/lib/api";
import { pickDefaultLocale, useAppLocales, useI18n, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";
import { statusColors, useTheme, useThemeStore, type AppearanceMode } from "@/theme";
import { AppText, Button, ErrorView, GroupHeading, LoadingView, Page, StatusPill, Toggle, toast } from "@/ui";

export default function SettingsScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const settings = useSettings();
  const signOut = useSession((s) => s.signOut);
  const mode = useThemeStore((s) => s.mode);
  const setMode = useThemeStore((s) => s.setMode);
  const saveAppearance = useSaveAppearance();

  /* language names */
  const appLocales = useAppLocales();
  const chosenApp = useI18n((s) => s.chosen);
  const enabled = appLocales.data ?? [];
  const appLang = enabled.find((l) => l.code === (chosenApp ?? pickDefaultLocale(enabled)));
  const locales = useLocales();
  const chosenTranslate = useTranslateLocale((s) => s.locale);
  const translateCode = chosenTranslate ?? defaultTranslateLocale(locales.data ?? []);
  const translateLang = (locales.data ?? []).find((l) => l.code === translateCode);

  /* daily digest switch (the time is chosen on its own page) */
  const digest = useDigest();
  const saveDigest = useSaveDigest();
  const [prefs, setPrefs] = useLocalAccountPrefs();
  const digestOn = digest.data?.settings.digestEnabled ?? prefs.digestEnabled;
  const digestHour = digest.data?.settings.digestHour ?? prefs.digestHour;

  const s = settings.data?.settings;
  const blockedCount = settings.data?.blocked.length ?? 0;

  const chooseMode = (m: AppearanceMode) => {
    setMode(m);
    saveAppearance.mutate(
      { appearanceMode: m },
      { onError: (e) => toast(t("mobile.settings.savedDeviceOnly", "Saved on this device only. {error}", { error: errorMessage(e) }), "error") },
    );
  };

  const toggleDigest = (on: boolean) =>
    saveDigest.mutate(
      { digestEnabled: on, digestHour, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      {
        onSuccess: (r) => setPrefs({ digestEnabled: r.settings.digestEnabled, digestHour: r.settings.digestHour }),
        onError: (e) => toast(errorMessage(e), "error"),
      },
    );

  const confirmSignOut = async () => {
    const ok = await confirmAction({
      title: t("mobile.settings.signOutConfirmTitle", "Sign out?"),
      message: t("mobile.settings.signOutConfirmMessage", "You can sign back in any time."),
      confirmText: t("mobile.settings.signOut", "Sign out"),
      destructive: true,
    });
    if (ok) await signOut();
  };

  const digestTime = (() => {
    const d = new Date();
    d.setHours(digestHour, 0, 0, 0);
    try {
      return d.toLocaleTimeString(t.locale, { hour: "numeric", minute: "2-digit" });
    } catch {
      return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
    }
  })();

  return (
    <Page area="settings" title={t("mobile.settings.title", "Settings")} refreshing={settings.isRefetching} onRefresh={() => void settings.refetch()}>
      <View style={{ gap: spacing.sm + 2, marginTop: -spacing.sm }}>
        <GroupHeading label={t("mobile.settings.appearance", "Appearance")} />
        <AppearanceTiles value={mode} onChange={chooseMode} />
      </View>

      {settings.isPending ? (
        <LoadingView />
      ) : settings.isError || !s ? (
        <ErrorView error={settings.error} onRetry={() => settings.refetch()} />
      ) : (
        <>
          <SettingsCard>
            <SettingsRow title={t("mobile.settings.appLanguage", "App language")} value={appLang?.nativeName ?? t("mobile.language.english", "English")} onPress={() => router.push("/settings/language")} />
            <SettingsRow
              title={t("mobile.settings.translatePosts", "Translate posts into")}
              value={translateLang?.nativeName}
              onPress={() => router.push("/settings/language")}
            />
            <SettingsRow
              title={t("mobile.settings.email", "Email")}
              value={s.email}
              valueTone="muted"
              trailing={s.pendingEmail ? <StatusPill label={t("mobile.settings.pending", "Pending")} color={statusColors.warning} /> : undefined}
              subtitle={s.pendingEmail ? t("mobile.settings.emailPendingShort", "Waiting to confirm {pending}", { pending: s.pendingEmail }) : undefined}
              onPress={() => router.push("/settings/email")}
            />
            <SettingsRow title={t("mobile.settings.password", "Password")} onPress={() => router.push("/settings/password")} />
            <SettingsRow
              title={t.msg(verifyLabels.common.title)}
              subtitle={t("mobile.verify.settingsHint", "First responder, teacher or rescue organisation")}
              onPress={() => router.push("/settings/verification" as Href)}
            />
            <SettingsRow
              title={t("mobile.settings.notifications", "Notifications")}
              subtitle={t("mobile.notifprefs.settingsHint", "Push and email, topic by topic")}
              onPress={() => router.push("/settings/notifications" as Href)}
            />
            <SettingsRow
              title={t("mobile.settings.digest", "Daily digest email")}
              subtitle={digestOn ? t("mobile.settings.digestAt", "Every day at {time} · change", { time: digestTime }) : undefined}
              onPress={() => router.push("/settings/digest")}
              trailing={<Toggle value={digestOn} onValueChange={toggleDigest} disabled={saveDigest.isPending || digest.isLoading} accessibilityLabel={t("mobile.settings.digest", "Daily digest email")} />}
              last
            />
          </SettingsCard>

          <View style={{ gap: spacing.sm + 2 }}>
            <GroupHeading label={t("mobile.settings.groupPrivacy", "Privacy & safety")} />
            <SettingsCard>
              <SettingsRow title={t("mobile.settings.profile", "Profile")} subtitle={t("mobile.settings.profileHint", "Name, photo, bio and location")} onPress={() => router.push("/profile-edit")} />
              <SettingsRow
                title={t("mobile.settings.preferences", "Preferences")}
                subtitle={s.anonymousByDefault ? t("mobile.settings.postingAnonymous", "Posting anonymously by default") : t("mobile.settings.postingNamed", "Posting with my name by default")}
                onPress={() => router.push("/settings/preferences")}
              />
              <SettingsRow title={t("mobile.privacy.title", "Privacy")} subtitle={t("mobile.privacy.settingsHint", "Private profile and who can message you")} onPress={() => router.push("/settings/privacy" as Href)} />
              <SettingsRow title={t("mobile.security.title", "Security")} subtitle={t("mobile.security.settingsHint", "Recent sign-ins and signing out other devices")} onPress={() => router.push("/settings/security" as Href)} />
              <SettingsRow
                title={t("mobile.sensitive.settingsTitle", "Sensitive content")}
                subtitle={t("mobile.sensitive.settingsHint", "Content warnings on posts, broadcasts and help requests")}
                onPress={() => router.push("/settings/sensitive-content" as Href)}
              />
              <SettingsRow
                title={t("mobile.settings.blocked", "Blocked members")}
                value={blockedCount ? t.number(blockedCount) : undefined}
                valueTone="muted"
                chevron
                onPress={() => router.push("/settings/blocked")}
              />
              <DownloadDataRow />
            </SettingsCard>
          </View>

          <View style={{ gap: spacing.sm + 2 }}>
            <GroupHeading label={t("mobile.settings.groupAbout", "About")} />
            <SettingsCard>
              <SettingsRow title={t("mobile.settings.websiteLook", "Website colours")} subtitle={t("mobile.settings.websiteLookHint", "Theme and colour strength on worldwecare.com")} onPress={() => router.push("/settings/appearance")} />
              <SettingsRow title={t("mobile.settings.help", "Help and support")} subtitle={t("mobile.settings.helpHint", "Urgent help lines and common questions")} onPress={() => openOnWeb("/help")} />
              <SettingsRow title={t("mobile.settings.contact", "Contact us")} onPress={() => openOnWeb("/contact")} />
              <SettingsRow title={t("mobile.settings.terms", "Terms")} onPress={() => openOnWeb("/terms")} />
              <SettingsRow title={t("mobile.settings.privacy", "Privacy policy")} onPress={() => openOnWeb("/privacy")} />
              <SettingsRow title={t("mobile.settings.admin", "Admin console")} subtitle={t("mobile.settings.adminHint", "For the World We Care team (separate sign-in)")} onPress={() => router.push("/admin")} last />
            </SettingsCard>
          </View>

          <Button title={t("mobile.settings.signOut", "Sign out")} variant="secondary" onPress={() => void confirmSignOut()} />

          <SettingsCard>
            <SettingsRow
              title={t("mobile.settings.dangerButton", "Deactivate or delete account")}
              subtitle={t("mobile.settings.dangerHint", "Pause or permanently delete your account.")}
              destructive
              onPress={() => router.push("/settings/danger")}
              last
            />
          </SettingsCard>

          <AppText variant="caption" tone="muted" align="center">
            {t("mobile.settings.memberSince", "Member since {date}", { date: t.date(s.createdAt, { month: "long", year: "numeric" }) })}
          </AppText>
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
    <SettingsRow
      title={busy ? t("mobile.settings.preparing", "Preparing…") : t("mobile.settings.downloadData", "Download your data")}
      subtitle={t("mobile.settings.downloadDataHint", "Everything you've written and done here, as a file")}
      onPress={() => void download()}
      last
    />
  );
}
