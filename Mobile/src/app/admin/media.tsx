import { useState } from "react";
import { Platform, View } from "react-native";
import { adminKey, copyWithToast, mediaAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, StatusPill, TextField } from "@/ui";

export default function MediaTools() {
  const { colors, spacing, radius } = useTheme();
  const stText = useStatusColors().text;
  const t = useT();
  const a = useArea("saved");
  const isOwner = useAdminCan("ffmpeg");
  const key = adminKey("ffmpeg");
  const [url, setUrl] = useState("");
  const [sha, setSha] = useState("");
  const install = useAdminMutation(mediaAdmin.installFfmpeg, { success: (r) => t.server(r.message), invalidate: [key] });
  // The report spawns ffmpeg/ffprobe on the server, so only poll while an install is running.
  const [installingElsewhere, setInstallingElsewhere] = useState(false);
  const q = useAdminQuery(key, mediaAdmin.ffmpeg, true, install.isPending || installingElsewhere ? 5_000 : undefined);
  const serverInstalling = q.data?.installing ?? false;
  if (serverInstalling !== installingElsewhere) setInstallingElsewhere(serverInstalling);
  const forget = useAdminMutation(() => mediaAdmin.removeFfmpeg(), { success: t("mobile.admin.media.removed", "Managed ffmpeg removed."), invalidate: [key] });

  if (q.isPending) return <LoadingView />;
  const s = q.data;
  if (!s) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const mono = { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontSize: 12 } as const;

  return (
    <Page area="saved" title={t("mobile.admin.media.title", "Media tools 🎞️")} subtitle={t("mobile.admin.media.subtitle", "ffmpeg converts uploaded videos so they play everywhere")} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card color={s.ready ? statusColors.success : statusColors.danger} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name={s.ready ? "check-circle" : "error-outline"} size={22} color={s.ready ? stText.success : stText.danger} />
          <AppText variant="cardTitle" style={{ flex: 1 }}>
            {s.installing ? t("mobile.admin.media.installing", "Installing…") : s.ready ? t("mobile.admin.media.ready", "Video processing is ready") : t("mobile.admin.media.notReady", "Video uploads can't be processed")}
          </AppText>
        </View>
        <AppText variant="caption" tone="muted">
          {t("mobile.admin.media.versionLine", "{version} · source: {origin} · {os}/{arch} · Node {node}", {
            version: s.version ?? t("mobile.admin.media.noVersion", "No version found"),
            origin: s.origin ?? t("mobile.admin.media.originNone", "none"),
            os: s.platform.os,
            arch: s.platform.arch,
            node: s.platform.node,
          })}
          {s.installedAt ? t("mobile.admin.media.installedAgo", " · installed {ago}", { ago: timeAgo(s.installedAt) }) : ""}
        </AppText>
      </Card>

      <FormSection title={t("mobile.admin.media.checks", "Checks")} color={a.strong}>
        {s.checks.map((c) => (
          <View key={c.id} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
            <Icon name={c.state === "pass" ? "check-circle" : c.state === "warn" ? "warning-amber" : "error-outline"} size={18} color={c.state === "pass" ? stText.success : c.state === "warn" ? stText.warning : stText.danger} />
            <View style={{ flex: 1 }}>
              <AppText variant="label">{c.label}</AppText>
              <AppText variant="caption" tone="muted">
                {c.detail}
              </AppText>
            </View>
          </View>
        ))}
        {s.ffmpegPath ? <AppText selectable style={[mono, { color: colors.textMuted }]}>ffmpeg: {s.ffmpegPath}</AppText> : null}
        {s.ffprobePath ? <AppText selectable style={[mono, { color: colors.textMuted }]}>ffprobe: {s.ffprobePath}</AppText> : null}
      </FormSection>

      <FormSection title={t("mobile.admin.media.install", "Install")} hint={t("mobile.admin.media.installHint", "Owners only. Downloads a static build into the managed folder; it can take a few minutes.")} color={a.strong}>
        {!isOwner ? (
          <AppText tone="muted">{t("mobile.admin.media.ownerOnly", "Only an owner can install or remove ffmpeg. To install it by hand on the server:")}</AppText>
        ) : s.installable ? (
          <>
            <TextField label={t("mobile.admin.media.downloadUrl", "Download URL (optional)")} value={url} onChangeText={setUrl} autoCapitalize="none" placeholder={t("mobile.admin.media.downloadUrlPlaceholder", "Default build for this server")} keyboardType="url" />
            <TextField label={t("mobile.admin.media.expectedSha", "Expected SHA-256 (optional)")} value={sha} onChangeText={setSha} autoCapitalize="none" placeholder={t("mobile.admin.media.expectedShaPlaceholder", "Verifies the download")} />
            <GradientButton
              title={s.ready ? t("mobile.admin.media.reinstall", "Reinstall ffmpeg") : t("mobile.admin.media.installButton", "Install ffmpeg")}
              loadingTitle={t("mobile.admin.media.installingKeepOpen", "Installing… keep this open")}
              loading={install.isPending || s.installing}
              gradient={[a.strong, a.deep]}
              onPress={async () => {
                if (await confirmAction({ title: t("mobile.admin.media.installConfirmTitle", "Install ffmpeg on the server?"), message: t("mobile.admin.media.installConfirmMessage", "This downloads and runs a binary on the server."), confirmText: t("mobile.admin.media.installConfirm", "Install") }))
                  install.mutate({ ...(url.trim() ? { url: url.trim() } : {}), ...(sha.trim() ? { expectedSha256: sha.trim() } : {}) });
              }}
            />
          </>
        ) : (
          <AppText tone="muted">{t("mobile.admin.media.noAutoInstall", "Automatic install isn't available on this server. Install it by hand:")}</AppText>
        )}
        <View style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, gap: spacing.sm }}>
          <AppText selectable style={[mono, { color: colors.text }]}>
            {s.manualCommand}
          </AppText>
          <Button title={t("mobile.admin.media.copyCommand", "Copy command")} icon="content-copy" variant="ghost" size="sm" color={a.text} onPress={() => void copyWithToast(s.manualCommand)} style={{ alignSelf: "flex-start" }} />
        </View>
        {s.archiveSha256 ? <AppText variant="caption" tone="muted">{t("mobile.admin.media.archiveSha", "Installed archive SHA-256: {sha}", { sha: s.archiveSha256 })}</AppText> : null}
        {install.data && !install.data.ok ? <AppText tone="danger">{t.server(install.data.message)}</AppText> : null}
        {isOwner && s.origin === "managed" ? (
          <Button
            title={t("mobile.admin.media.forget", "Forget the managed install")}
            icon="delete-outline"
            variant="danger"
            size="sm"
            loading={forget.isPending}
            onPress={async () => {
              if (await confirmAction({ title: t("mobile.admin.media.forgetConfirmTitle", "Remove the managed ffmpeg?"), message: t("mobile.admin.media.forgetConfirmMessage", "Video uploads stop being processed until ffmpeg is installed again."), confirmText: t("mobile.admin.media.remove", "Remove"), destructive: true })) forget.mutate(undefined);
            }}
            style={{ alignSelf: "flex-start" }}
          />
        ) : null}
        <StatusPill label={t("mobile.admin.media.managedFolder", "Managed folder: {path}", { path: s.managedRoot })} color={statusColors.neutral} />
      </FormSection>
    </Page>
  );
}
