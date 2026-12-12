import { View } from "react-native";
import { router, type Href } from "expo-router";
import { adminCan, useAdminSession, type AdminPermission } from "@/features/admin";
import { msg, useT, type Msg } from "@/lib/i18n";
import { areas, useArea, useTheme } from "@/theme";
import { AppText, Card, GroupHeading, ListRow, Page, type IconName } from "@/ui";

const ITEMS: readonly { title: Msg; subtitle: Msg; icon: IconName; color: string; href: Href; needs: AdminPermission }[] = [
  { title: msg("mobile.admin.settings.hub.general", "General"), subtitle: msg("mobile.admin.settings.hub.generalHint", "Site name, tagline, logo, support email"), icon: "tune", color: areas.admin.color, href: "/admin/settings/general", needs: "siteSettings" },
  { title: msg("mobile.admin.settings.hub.email", "Email delivery"), subtitle: msg("mobile.admin.settings.hub.emailHint", "Resend key, sender, on/off"), icon: "outgoing-mail", color: areas.notifications.color, href: "/admin/settings/email", needs: "siteSettings" },
  { title: msg("mobile.admin.settings.hub.emailTemplates", "Email templates"), subtitle: msg("mobile.admin.settings.hub.emailTemplatesHint", "Verification, reset, receipts, digest…"), icon: "drafts", color: areas.notifications.color, href: "/admin/email-templates", needs: "siteSettings" },
  { title: msg("mobile.admin.settings.hub.emailLogs", "Email logs"), subtitle: msg("mobile.admin.settings.hub.emailLogsHint", "Every send attempt: sent, failed, queued"), icon: "mark-email-read", color: areas.notifications.color, href: "/admin/email-logs", needs: "siteSettings" },
  { title: msg("mobile.admin.settings.hub.storage", "Storage & uploads"), subtitle: msg("mobile.admin.settings.hub.storageHint", "Upload limits and public URL"), icon: "cloud-upload", color: areas.search.color, href: "/admin/settings/storage", needs: "siteSettings" },
  { title: msg("mobile.admin.settings.hub.cache", "Cache"), subtitle: msg("mobile.admin.settings.hub.cacheHint", "Settings cache, TTL, purge"), icon: "cached", color: areas.search.color, href: "/admin/settings/cache", needs: "siteSettings" },
  { title: msg("mobile.admin.settings.hub.stream", "Streaming server"), subtitle: msg("mobile.admin.settings.hub.streamHint", "MediaMTX, limits, health check"), icon: "settings-input-antenna", color: areas.live.color, href: "/admin/settings/stream", needs: "liveSettingsView" },
  { title: msg("mobile.admin.settings.hub.payments", "Payments & payouts"), subtitle: msg("mobile.admin.settings.hub.paymentsHint", "Stripe keys, fees, limits"), icon: "credit-card", color: areas.progress.color, href: "/admin/payments", needs: "money" },
  { title: msg("mobile.admin.settings.hub.translations", "Translations"), subtitle: msg("mobile.admin.settings.hub.translationsHint", "Languages, Google key, strings"), icon: "translate", color: areas.search.color, href: "/admin/translations", needs: "translations" },
  { title: msg("mobile.admin.settings.hub.media", "Media tools"), subtitle: msg("mobile.admin.settings.hub.mediaHint", "ffmpeg for video processing"), icon: "movie-filter", color: areas.saved.color, href: "/admin/media", needs: "media" },
];

export default function SettingsHub() {
  const { colors, spacing } = useTheme();
  const t = useT();
  const a = useArea("settings");
  const admin = useAdminSession((s) => s.admin);
  // Only the rows the admin's roles open; the rest would answer 403.
  const items = ITEMS.filter((it) => adminCan(admin, it.needs));
  return (
    <Page area="settings" title={t("mobile.admin.settings.hub.title", "Settings")} subtitle={t("mobile.admin.settings.hub.subtitle", "How the platform runs")}>
      <View style={{ gap: spacing.sm }}>
        <GroupHeading label={t("mobile.admin.settings.hub.groupPlatform", "Platform")} count={items.length} color={a.text} />
        <Card padding={spacing.sm}>
          {items.map((it, i) => (
            <View key={it.title.key} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.borderSoft } : undefined}>
              <ListRow title={t.msg(it.title)} subtitle={t.msg(it.subtitle)} icon={it.icon} color={it.color} onPress={() => router.push(it.href)} />
            </View>
          ))}
        </Card>
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.admin.settings.hub.footer", "Changes apply to the website and the app. Secrets are shown masked and only replaced when you type a new one.")}
        </AppText>
      </View>
    </Page>
  );
}
