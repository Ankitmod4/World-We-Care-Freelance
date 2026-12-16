/**
 * Settings → Security: recent sign-ins and failed attempts
 * (GET /api/user/settings/security: device from the user agent, a partly
 * masked address) and "Sign out of all other devices"
 * (POST …/security/sign-out-others). The server re-issues this phone's
 * cookie, so it stays signed in.
 */
import { useState } from "react";
import { Pressable, View } from "react-native";
import { useSignIns, useSignOutOthers } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Card, ErrorView, GroupHeading, Icon, LoadingView, Page, toast } from "@/ui";
import type { Account } from "@/types/api-types";

const SHOWN = 8;

export default function SecurityScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const q = useSignIns();
  const signOut = useSignOutOthers();
  const [all, setAll] = useState(false);
  const items = q.data?.signIns ?? [];
  const shown = all ? items : items.slice(0, SHOWN);

  const signOutOthers = async () => {
    const ok = await confirmAction({
      title: t("mobile.security.confirmTitle", "Sign out of all other devices?"),
      message: t("mobile.security.confirmMessage", "Everywhere else you're signed in will need your password again. This phone stays signed in."),
      confirmText: t("mobile.security.signOutOthers", "Sign out others"),
      destructive: true,
    });
    if (!ok) return;
    signOut.mutate(undefined, {
      onSuccess: () => toast(t("mobile.security.signedOut", "Signed out everywhere else. This phone stays signed in."), "success"),
      onError: (e) => toast(errorMessage(e, t("mobile.security.signOutFailed", "Couldn't sign the other devices out. Try again.")), "error"),
    });
  };

  return (
    <Page area="settings" title={t("mobile.security.title", "Security")} back refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20, marginTop: -spacing.xs }}>
        {t("mobile.security.intro", "Where your account was signed in from. If something looks wrong, change your password.")}
      </AppText>

      <Card>
        <View style={{ gap: spacing.xs }}>
          <AppText variant="label">{t("mobile.security.otherDevices", "Sign out of all other devices")}</AppText>
          <AppText variant="caption" tone="muted">
            {t("mobile.security.otherDevicesHint", "Other phones, browsers, anything you left signed in. You stay signed in here.")}
          </AppText>
        </View>
        <Button
          title={t("mobile.security.signOutOthers", "Sign out others")}
          icon="logout"
          variant="secondary"
          disabled={signOut.isPending}
          onPress={() => void signOutOthers()}
          style={{ marginTop: spacing.md }}
        />
      </Card>

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.security.recent", "Recent sign-ins")} />
        {q.isPending ? (
          <LoadingView />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : items.length === 0 ? (
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20, paddingHorizontal: spacing.xs }}>
            {t("mobile.security.none", "No sign-ins recorded yet.")}
          </AppText>
        ) : (
          <Card padding={0} style={{ paddingHorizontal: spacing.md + 2, paddingVertical: spacing.xs }}>
            {shown.map((s, i) => (
              <SignInRow key={s.id} s={s} divider={i < shown.length - 1} />
            ))}
          </Card>
        )}
        {items.length > SHOWN ? (
          <Pressable onPress={() => setAll((v) => !v)} accessibilityRole="button" style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: spacing.md }}>
            <AppText style={{ fontSize: 14, fontWeight: "600" }}>
              {all ? t("mobile.security.showFewer", "Show fewer") : t("mobile.security.showAll", "Show all {count}", { count: t.number(items.length) })}
            </AppText>
          </Pressable>
        ) : null}
      </View>
    </Page>
  );
}

function SignInRow({ s, divider }: { s: Account.AccountSignIn; divider: boolean }) {
  const { colors, spacing } = useTheme();
  const t = useT();
  const device = s.device ? t.server(s.device) : t("mobile.security.unknownDevice", "Unknown device");
  const when = t.date(s.at, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });
  const line = [when, s.ip, s.ok ? null : t.server(s.detail)].filter(Boolean).join(" · ");
  return (
    <View
      accessible
      accessibilityLabel={`${s.ok ? t("mobile.security.signedIn", "Signed in") : t("mobile.security.failed", "Failed attempt")}, ${device}, ${line}`}
      style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md, paddingVertical: spacing.sm + 2, borderBottomWidth: divider ? 1 : 0, borderBottomColor: colors.border }}
    >
      <Icon name={s.ok ? "check-circle" : "error-outline"} size={20} color={s.ok ? statusColors.success : statusColors.danger} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "600" }}>
          {device}
          {s.ok ? "" : ` · ${t("mobile.security.failedShort", "Failed")}`}
        </AppText>
        <AppText variant="caption" tone="muted">
          {line}
        </AppText>
      </View>
    </View>
  );
}
