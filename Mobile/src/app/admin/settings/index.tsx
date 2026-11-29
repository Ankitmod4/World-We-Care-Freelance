import { View } from "react-native";
import { router, type Href } from "expo-router";
import { areas, useArea, useTheme } from "@/theme";
import { AppText, Card, GroupHeading, ListRow, Page, type IconName } from "@/ui";

const ITEMS: readonly { title: string; subtitle: string; icon: IconName; color: string; href: Href }[] = [
  { title: "General", subtitle: "Site name, tagline, logo, support email", icon: "tune", color: areas.admin.color, href: "/admin/settings/general" },
  { title: "Email delivery", subtitle: "Resend key, sender, on/off", icon: "outgoing-mail", color: areas.notifications.color, href: "/admin/settings/email" },
  { title: "Email templates", subtitle: "Verification, reset, receipts, digest…", icon: "drafts", color: areas.notifications.color, href: "/admin/email-templates" },
  { title: "Storage & uploads", subtitle: "Upload limits and public URL", icon: "cloud-upload", color: areas.search.color, href: "/admin/settings/storage" },
  { title: "Cache", subtitle: "Settings cache, TTL, purge", icon: "cached", color: areas.search.color, href: "/admin/settings/cache" },
  { title: "Streaming server", subtitle: "MediaMTX, limits, health check", icon: "settings-input-antenna", color: areas.live.color, href: "/admin/settings/stream" },
  { title: "Payments & payouts", subtitle: "Stripe keys, fees, limits", icon: "credit-card", color: areas.progress.color, href: "/admin/payments" },
  { title: "Translations", subtitle: "Languages, Google key, strings", icon: "translate", color: areas.search.color, href: "/admin/translations" },
  { title: "Media tools", subtitle: "ffmpeg for video processing", icon: "movie-filter", color: areas.saved.color, href: "/admin/media" },
];

export default function SettingsHub() {
  const { colors, spacing } = useTheme();
  const a = useArea("settings");
  return (
    <Page area="settings" title="Settings ⚙️" subtitle="How the platform runs">
      <View style={{ gap: spacing.sm }}>
        <GroupHeading label="Platform" count={ITEMS.length} color={a.text} />
        <Card padding={spacing.sm}>
          {ITEMS.map((it, i) => (
            <View key={it.title} style={i > 0 ? { borderTopWidth: 1, borderTopColor: colors.borderSoft } : undefined}>
              <ListRow title={it.title} subtitle={it.subtitle} icon={it.icon} color={it.color} onPress={() => router.push(it.href)} />
            </View>
          ))}
        </Card>
        <AppText variant="caption" tone="muted" align="center">
          Changes apply to the website and the app. Secrets are shown masked and only replaced when you type a new one.
        </AppText>
      </View>
    </Page>
  );
}
