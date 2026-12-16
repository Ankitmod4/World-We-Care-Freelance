import { useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { Button } from "@/ui";
import type { Account, Feed } from "@/types/api-types";
import { ReportSheet } from "./ReportSheet";

/** Posts, comments, chat messages and places have their own report routes. */
export const sendReport = (kind: Account.ReportableKind, id: string, b: Feed.FeedReportRequest) =>
  api.post<Feed.FeedReportResponse>("/api/user/reports", { kind, id, ...b } satisfies Account.ReportRequest);

/** A quiet "Report" and its sheet, for the end of a page. Leave it off the member's own things. */
export function ReportButton({ kind, id }: { kind: Exclude<Account.ReportableKind, "DIRECT_MESSAGE" | "GRATITUDE_POST" | "LIVE_COMMENT" | "CLASS_MESSAGE" | "GROUP">; id: string }) {
  const { colors } = useTheme();
  const t = useT();
  const [open, setOpen] = useState(false);
  const title = {
    MEMBER: t("mobile.report.member", "Report this member"),
    EVENT: t("mobile.report.event", "Report this event"),
    PETITION: t("mobile.report.petition", "Report this petition"),
    CAMPAIGN: t("mobile.report.campaign", "Report this campaign"),
    TOWN_HERO: t("mobile.report.hero", "Report this story"),
    LIVE_STREAM: t("mobile.report.stream", "Report this broadcast"),
  }[kind];
  return (
    <>
      <Button title={title} icon="flag" variant="ghost" size="sm" color={colors.textMuted} style={{ alignSelf: "center" }} onPress={() => setOpen(true)} />
      <ReportSheet visible={open} title={title} onClose={() => setOpen(false)} onSubmit={(b) => sendReport(kind, id, b)} />
    </>
  );
}
