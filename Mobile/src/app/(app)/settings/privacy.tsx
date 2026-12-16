/**
 * Settings → Privacy (GET/PATCH /api/user/settings/privacy):
 *  • Private profile: people who aren't mutual followers see only your
 *    name, photo and a "This profile is private" notice.
 *  • Who can message me: everyone, people you follow, or nobody new.
 *    Only new conversations; ones you have carry on.
 * Saves as it's tapped.
 */
import { Pressable, View } from "react-native";
import { usePrivacy, useSavePrivacy } from "@/features/settings";
import { SettingsCard, SettingsRow } from "@/features/profile";
import { errorMessage } from "@/lib/api";
import { msg, useT, type Msg } from "@/lib/i18n";
import { alpha, useTheme } from "@/theme";
import { AppText, Card, ErrorView, GroupHeading, Icon, LoadingView, Page, Toggle, toast } from "@/ui";
import type { Account } from "@/types/api-types";

type Policy = Account.AccountMessagePolicy;

const POLICIES: readonly { value: Policy; title: Msg; hint: Msg }[] = [
  {
    value: "EVERYONE",
    title: msg("mobile.privacy.msgEveryone", "Everyone"),
    hint: msg("mobile.privacy.msgEveryoneHint", "People you don't follow land in your message requests."),
  },
  {
    value: "FOLLOWING",
    title: msg("mobile.privacy.msgFollowing", "People I follow"),
    hint: msg("mobile.privacy.msgFollowingHint", "Anyone else is told you only take new messages from people you follow."),
  },
  {
    value: "NOBODY",
    title: msg("mobile.privacy.msgNobody", "Nobody new"),
    hint: msg("mobile.privacy.msgNobodyHint", "No one can start a new conversation with you."),
  },
];

export default function PrivacyScreen() {
  const { colors, spacing, radius, gold } = useTheme();
  const t = useT();
  const q = usePrivacy();
  const save = useSavePrivacy();
  const p = q.data?.privacy;

  const change = (patch: Account.AccountPrivacyRequest, done: string) =>
    save.mutate(patch, {
      onSuccess: () => toast(done, "success"),
      onError: (e) => toast(errorMessage(e, t("mobile.privacy.saveFailed", "Couldn't save that change. Try again.")), "error"),
    });

  return (
    <Page area="settings" title={t("mobile.privacy.title", "Privacy")} back refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      {q.isPending ? (
        <LoadingView />
      ) : q.isError || !p ? (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        <>
          <View style={{ gap: spacing.sm + 2 }}>
            <GroupHeading label={t("mobile.privacy.profileHeading", "Your profile")} />
            <SettingsCard>
              <SettingsRow
                title={t("mobile.privacy.privateProfile", "Private profile")}
                subtitle={
                  p.privateProfile
                    ? t("mobile.privacy.privateOnHint", "Only people who follow you and you follow back see your posts, groups and details.")
                    : t("mobile.privacy.privateOffHint", "Anyone signed in can see your profile.")
                }
                trailing={
                  <Toggle
                    value={p.privateProfile}
                    disabled={save.isPending}
                    accessibilityLabel={t("mobile.privacy.privateProfile", "Private profile")}
                    onValueChange={(v) =>
                      change(
                        { privateProfile: v },
                        v ? t("mobile.privacy.privateOn", "Your profile is private.") : t("mobile.privacy.privateOff", "Your profile is public."),
                      )
                    }
                  />
                }
                last
              />
            </SettingsCard>
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18, paddingHorizontal: spacing.xs }}>
              {t(
                "mobile.privacy.privateNote",
                "Others see your name and photo and a note that the profile is private. What you post by name in rooms and the feed still shows there; anonymous posts aren't affected.",
              )}
            </AppText>
          </View>

          <View style={{ gap: spacing.sm + 2 }}>
            <GroupHeading label={t("mobile.privacy.whoCanMessage", "Who can message me")} />
            <Card padding={spacing.xs}>
              <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.privacy.whoCanMessage", "Who can message me")}>
                {POLICIES.map((o) => {
                  const on = p.messagePolicy === o.value;
                  const title = t.msg(o.title);
                  const hint = t.msg(o.hint);
                  return (
                    <Pressable
                      key={o.value}
                      disabled={save.isPending}
                      onPress={() => (on ? undefined : change({ messagePolicy: o.value }, t("mobile.privacy.msgSaved", "Saved.")))}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: on }}
                      accessibilityLabel={`${title}, ${hint}`}
                      style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 56, paddingVertical: spacing.sm, paddingHorizontal: spacing.md, borderRadius: radius.lg, backgroundColor: on ? alpha(gold, "14") : "transparent" }}
                    >
                      <View style={{ flex: 1, gap: 2 }}>
                        <AppText variant="label">{title}</AppText>
                        <AppText variant="caption" tone="muted">
                          {hint}
                        </AppText>
                      </View>
                      <Icon name={on ? "radio-button-checked" : "radio-button-unchecked"} size={22} color={on ? gold : colors.textMuted} />
                    </Pressable>
                  );
                })}
              </View>
            </Card>
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18, paddingHorizontal: spacing.xs }}>
              {t("mobile.privacy.msgNote", "Only for new conversations. The ones you already have carry on.")}
            </AppText>
          </View>
        </>
      )}
    </Page>
  );
}
