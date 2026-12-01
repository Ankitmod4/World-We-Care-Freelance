import { useState } from "react";
import { Platform, View } from "react-native";
import { adminKey, mediaAdmin, useAdminCan, useAdminMutation, useAdminQuery } from "@/features/admin";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, StatusPill, TextField } from "@/ui";

export default function MediaTools() {
  const { colors, spacing, radius } = useTheme();
  const a = useArea("saved");
  const isOwner = useAdminCan("ffmpeg");
  const key = adminKey("ffmpeg");
  const q = useAdminQuery(key, mediaAdmin.ffmpeg, true, 5_000);
  const [url, setUrl] = useState("");
  const [sha, setSha] = useState("");
  const install = useAdminMutation(mediaAdmin.installFfmpeg, { success: (r) => r.message, invalidate: [key] });
  const forget = useAdminMutation(() => mediaAdmin.removeFfmpeg(), { success: "Managed ffmpeg removed.", invalidate: [key] });

  if (q.isPending) return <LoadingView />;
  const s = q.data;
  if (!s) return <ErrorView error={q.error} onRetry={() => q.refetch()} />;

  const mono = { fontFamily: Platform.OS === "ios" ? "Menlo" : "monospace", fontSize: 12 } as const;

  return (
    <Page area="saved" title="Media tools 🎞️" subtitle="ffmpeg converts uploaded videos so they play everywhere" refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <Card color={s.ready ? statusColors.success : statusColors.danger} tinted>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name={s.ready ? "check-circle" : "error-outline"} size={22} color={s.ready ? statusColors.success : statusColors.danger} />
          <AppText variant="cardTitle" style={{ flex: 1 }}>
            {s.installing ? "Installing…" : s.ready ? "Video processing is ready" : "Video uploads can't be processed"}
          </AppText>
        </View>
        <AppText variant="caption" tone="muted">
          {s.version ?? "No version found"} · source: {s.origin ?? "none"} · {s.platform.os}/{s.platform.arch} · Node {s.platform.node}
          {s.installedAt ? ` · installed ${timeAgo(s.installedAt)}` : ""}
        </AppText>
      </Card>

      <FormSection title="Checks" color={a.strong}>
        {s.checks.map((c) => (
          <View key={c.id} style={{ flexDirection: "row", gap: spacing.sm, alignItems: "flex-start" }}>
            <Icon name={c.state === "pass" ? "check-circle" : c.state === "warn" ? "warning-amber" : "error-outline"} size={18} color={c.state === "pass" ? statusColors.success : c.state === "warn" ? statusColors.warning : statusColors.danger} />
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

      <FormSection title="Install" hint="Owners only. Downloads a static build into the managed folder; it can take a few minutes." color={a.strong}>
        {!isOwner ? (
          <AppText tone="muted">Only an owner can install or remove ffmpeg. To install it by hand on the server:</AppText>
        ) : s.installable ? (
          <>
            <TextField label="Download URL (optional)" value={url} onChangeText={setUrl} autoCapitalize="none" placeholder="Default build for this server" keyboardType="url" />
            <TextField label="Expected SHA-256 (optional)" value={sha} onChangeText={setSha} autoCapitalize="none" placeholder="Verifies the download" />
            <GradientButton
              title={s.ready ? "Reinstall ffmpeg" : "Install ffmpeg"}
              loadingTitle="Installing… keep this open"
              loading={install.isPending || s.installing}
              gradient={[a.strong, a.deep]}
              onPress={async () => {
                if (await confirmAction({ title: "Install ffmpeg on the server?", message: "This downloads and runs a binary on the server.", confirmText: "Install" }))
                  install.mutate({ ...(url.trim() ? { url: url.trim() } : {}), ...(sha.trim() ? { expectedSha256: sha.trim() } : {}) });
              }}
            />
          </>
        ) : (
          <AppText tone="muted">Automatic install isn't available on this server. Install it by hand:</AppText>
        )}
        <View style={{ padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted }}>
          <AppText selectable style={[mono, { color: colors.text }]}>
            {s.manualCommand}
          </AppText>
        </View>
        {s.archiveSha256 ? <AppText variant="caption" tone="muted">Installed archive SHA-256: {s.archiveSha256}</AppText> : null}
        {install.data && !install.data.ok ? <AppText tone="danger">{install.data.message}</AppText> : null}
        {isOwner && s.origin === "managed" ? (
          <Button
            title="Forget the managed install"
            icon="delete-outline"
            variant="danger"
            size="sm"
            loading={forget.isPending}
            onPress={async () => {
              if (await confirmAction({ title: "Remove the managed ffmpeg?", message: "Video uploads stop being processed until ffmpeg is installed again.", confirmText: "Remove", destructive: true })) forget.mutate(undefined);
            }}
            style={{ alignSelf: "flex-start" }}
          />
        ) : null}
        <StatusPill label={`Managed folder: ${s.managedRoot}`} color={statusColors.neutral} />
      </FormSection>
    </Page>
  );
}
