/**
 * Settings → Notifications: push on this device (OS permission and this
 * device's opt-in), then which kinds of notification may reach the member by
 * push and by email (GET/PUT /api/user/settings/notifications). Each switch
 * saves as it's tapped. The in-app list always keeps everything; crisis
 * alerts and account / security notices can't be muted.
 */
import { ActivityIndicator, View } from "react-native";
import { router } from "expo-router";
import { SettingsCard, SettingsRow } from "@/features/profile";
import { usePushStatus } from "@/features/notifications";
import { useNotificationPrefs, useSaveNotificationPrefs } from "@/features/settings";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, ErrorView, GroupHeading, LoadingView, Page, Toggle, toast } from "@/ui";
import type { NotificationSettings } from "@/types/api-types";

type Group = NotificationSettings.Group;

/** Name and a short line on what each group covers (the types per group are in api-types). */
const GROUP_LABEL: Record<Group, { title: Msg; hint: Msg }> = {
  social: { title: msg("mobile.notifprefs.social", "Likes, comments and people inspired by you"), hint: msg("mobile.notifprefs.socialHintEmail", "Reactions to your posts, replies to your comments, people newly inspired by you. Emails cover comments and replies, at most one an hour per conversation") },
  messages: { title: msg("mobile.notifprefs.messages", "Messages"), hint: msg("mobile.notifprefs.messagesHint", "Direct messages, and replies, mentions and reactions in chat rooms") },
  events: { title: msg("mobile.notifprefs.events", "Events"), hint: msg("mobile.notifprefs.eventsHint", "Reminders, changes and cancellations, and reviews of events you submit") },
  submissions: { title: msg("mobile.notifprefs.submissions", "Your submissions"), hint: msg("mobile.notifprefs.submissionsHintNoConfessions", "Places, petitions, campaigns and town heroes you sent in") },
  confessions: { title: msg("mobile.notifprefs.confessions", "Your confessions"), hint: msg("mobile.notifprefs.confessionsHint", "Reactions and comments on your confessions, and decisions on them. Reactions never say who. Emails come at most once an hour per confession") },
  money: { title: msg("mobile.notifprefs.money", "Donations and payouts"), hint: msg("mobile.notifprefs.moneyHint", "Donations you receive and updates on your payouts") },
  cavalry: { title: msg("mobile.notifprefs.cavalry", "Cavalry"), hint: msg("mobile.notifprefs.cavalryHintEmail", "Updates on help requests you made or offered to help with, and urgent requests in your country if you're a verified responder or organisation") },
  education: { title: msg("mobile.notifprefs.education", "Education"), hint: msg("mobile.notifprefs.educationHintEmail", "Enrolment confirmations, classes moved or cancelled, course updates and class reminders") },
  account: { title: msg("mobile.notifprefs.account", "Verification and support"), hint: msg("mobile.notifprefs.accountHint", "Your verification requests and replies to your support tickets") },
  announcements: { title: msg("mobile.notifprefs.announcements", "Announcements"), hint: msg("mobile.notifprefs.announcementsHint", "News from the World We Care team") },
};

/** A group this app doesn't know yet (a newer server): "some_group" → "Some group". */
function plainName(g: string): string {
  const s = g.replace(/[_-]/g, " ");
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The column under "Push" / "Email": same width with or without a switch, so the rows line up. */
const SWITCH_COL = 54;

export default function NotificationSettingsScreen() {
  const { colors, spacing, gold } = useTheme();
  const t = useT();
  const push = usePushStatus();
  const prefs = useNotificationPrefs();
  const save = useSaveNotificationPrefs();

  let subtitle: string;
  if (push.loading) subtitle = t("mobile.notifications.pushChecking", "Checking…");
  else if (push.permission === "unsupported") subtitle = push.unsupportedReason ?? t("mobile.notifications.pushNotAvailable", "Not available on this device");
  else if (push.permission === "denied") subtitle = t("mobile.notifications.pushBlocked", "Blocked in your device settings");
  else if (push.enabled) subtitle = t("mobile.notifications.pushOn", "On for this device");
  else if (push.optedOut) subtitle = t("mobile.notifications.pushOff", "Off for this device");
  else subtitle = t("mobile.notifications.pushOffHint", "Off. Turn on to get replies, inspiration and updates");

  const trailing =
    push.loading || push.busy ? (
      <ActivityIndicator color={gold} accessibilityLabel={t("mobile.notifications.pushUpdatingA11y", "Updating push notifications")} />
    ) : push.permission === "denied" ? (
      <Button
        title={t("mobile.notifications.pushOpenSettings", "Open settings")}
        variant="tonal"
        size="sm"
        onPress={push.openSystemSettings}
        accessibilityLabel={t("mobile.notifications.pushOpenSettingsA11y", "Open system settings to allow notifications")}
      />
    ) : push.permission === "unsupported" ? undefined : (
      <Toggle value={push.enabled} onValueChange={(on) => void push.setEnabled(on)} accessibilityLabel={t("mobile.notifications.pushTitle", "Push notifications")} />
    );

  const setSwitch = (channel: "push" | "email", group: Group, on: boolean) =>
    save.mutate(
      { [channel]: { [group]: on } },
      { onError: (e) => toast(errorMessage(e, t("mobile.notifprefs.saveFailed", "Couldn't save that change. Try again.")), "error") },
    );

  const d = prefs.data;
  const emailGroups = new Set<string>(d?.emailGroups ?? []);

  return (
    <Page area="notifications" title={t("mobile.settings.notifications", "Notifications")} back refreshing={prefs.isRefetching} onRefresh={() => void prefs.refetch()}>
      <SettingsCard>
        <SettingsRow title={t("mobile.notifications.pushTitle", "Push notifications")} subtitle={subtitle} trailing={trailing} />
        <SettingsRow
          title={t("mobile.settings.digest", "Daily digest email")}
          subtitle={t("mobile.settings.digestHint", "A morning note with today's reflection")}
          onPress={() => router.push("/settings/digest")}
        />
        <SettingsRow title={t("mobile.settings.seeNotifications", "See your notifications")} onPress={() => router.push("/notifications")} last />
      </SettingsCard>
      {push.error ? (
        <AppText style={{ color: colors.danger, fontSize: 13.5, lineHeight: 18 }} accessibilityLiveRegion="polite">
          {push.error}
        </AppText>
      ) : null}

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.notifprefs.heading", "What to send me")} />
        {prefs.isPending ? (
          <LoadingView />
        ) : prefs.isError || !d ? (
          <ErrorView error={prefs.error} onRetry={() => void prefs.refetch()} />
        ) : (
          <SettingsCard>
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: spacing.md, paddingTop: spacing.xs }} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
              <AppText variant="caption" tone="muted" align="center" style={{ width: SWITCH_COL }}>
                {t("mobile.notifprefs.push", "Push")}
              </AppText>
              <AppText variant="caption" tone="muted" align="center" style={{ width: SWITCH_COL }}>
                {t("mobile.notifprefs.email", "Email")}
              </AppText>
            </View>
            {d.groups.map((g, i) => {
              const label = GROUP_LABEL[g] as (typeof GROUP_LABEL)[Group] | undefined;
              const title = label ? t.msg(label.title) : plainName(g);
              const hint = label ? t.msg(label.hint) : undefined;
              const hasEmail = emailGroups.has(g);
              return (
                <SettingsRow
                  key={g}
                  title={title}
                  subtitle={hint}
                  last={i === d.groups.length - 1}
                  trailing={
                    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, marginLeft: "auto" }}>
                      <View style={{ width: SWITCH_COL, alignItems: "center" }}>
                        <Toggle
                          value={d.prefs.push[g] ?? true}
                          onValueChange={(on) => setSwitch("push", g, on)}
                          accessibilityLabel={t("mobile.notifprefs.pushA11y", "Push for {group}", { group: title })}
                        />
                      </View>
                      <View style={{ width: SWITCH_COL, alignItems: "center" }}>
                        {hasEmail ? (
                          <Toggle
                            value={d.prefs.email[g] ?? true}
                            onValueChange={(on) => setSwitch("email", g, on)}
                            accessibilityLabel={t("mobile.notifprefs.emailA11y", "Email for {group}", { group: title })}
                          />
                        ) : (
                          <AppText tone="muted" accessibilityLabel={t("mobile.notifprefs.noEmailA11y", "No email for {group}", { group: title })}>
                            –
                          </AppText>
                        )}
                      </View>
                    </View>
                  }
                />
              );
            })}
          </SettingsCard>
        )}
      </View>

      <View style={{ paddingHorizontal: spacing.xs, gap: spacing.sm }}>
        {d && !push.loading && !push.enabled && push.permission !== "unsupported" ? (
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t("mobile.notifprefs.devicePushOff", "Push is off on this device, so the Push switches only apply to your other devices until you turn it on above.")}
          </AppText>
        ) : null}
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.notifprefs.noteEmail", "These switches decide what reaches you by push and email. Emails about comments and confessions are off until you turn them on. The list in the app always keeps every notification. Crisis alerts and notices about your account's security always come through, whatever you choose here.")}
        </AppText>
      </View>
    </Page>
  );
}
