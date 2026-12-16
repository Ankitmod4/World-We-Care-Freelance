/**
 * Privacy and reporting bits that sit on other screens:
 *  • PrivateProfileNotice: on a private member's profile, for anyone who
 *    isn't a mutual follower (worldwecare.com src/lib/privacy.ts).
 *  • ReportClassMessageButton / ReportGroupButton: "Report" on a class chat
 *    message and on a group (POST /api/user/reports, kinds CLASS_MESSAGE
 *    and GROUP), into the shared report queue.
 */
import { useState } from "react";
import { View } from "react-native";
import { sendReport } from "@/features/feed/components/ReportButton";
import { ReportSheet } from "@/features/feed/components/ReportSheet";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Card, IconButton, IconTile } from "@/ui";

export function PrivateProfileNotice({ name }: { name: string }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <Card>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.md }}>
        <IconTile icon="lock" size={40} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText variant="label" accessibilityRole="header">
            {t("mobile.privacy.profilePrivateTitle", "This profile is private")}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
            {t(
              "mobile.privacy.profilePrivateBody",
              "{name} shares their posts, groups and details only with people they follow back. Get inspired by them, and once they follow you too, you'll see everything.",
              { name },
            )}
          </AppText>
        </View>
      </View>
    </Card>
  );
}

/** A small flag beside a class chat message. Leave it off the member's own messages. */
export function ReportClassMessageButton({ id, author }: { id: string; author: string }) {
  const { colors } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const title = t("mobile.report.classMessage", "Report this message");
  return (
    <>
      <IconButton icon="flag" tone="plain" color={colors.textMuted} label={t("mobile.report.classMessageA11y", "Report {name}'s message", { name: author })} onPress={() => setOpen(true)} />
      <ReportSheet visible={open} title={title} onClose={() => setOpen(false)} onSubmit={(b) => sendReport("CLASS_MESSAGE", id, b)} />
    </>
  );
}

/** A quiet "Report this group" for the end of a group's page. Leave it off the owner's own group. */
export function ReportGroupButton({ id }: { id: string }) {
  const { colors } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const title = t("mobile.report.group", "Report this group");
  return (
    <>
      <Button title={title} icon="flag" variant="ghost" size="sm" color={colors.textMuted} style={{ alignSelf: "center" }} onPress={() => setOpen(true)} />
      <ReportSheet visible={open} title={title} onClose={() => setOpen(false)} onSubmit={(b) => sendReport("GROUP", id, b)} />
    </>
  );
}
