"use client";

/**
 * "Report" on a class chat message and on a group. Both go to
 * POST /api/user/reports (kinds CLASS_MESSAGE and GROUP) and the shared
 * report queue (lib/comment-reports): class chat to the education team,
 * groups to the group team.
 */
import { ReportLink } from "./report-modal";
import { useT } from "./locale-context";

export function ClassMessageReport({ id, author, body }: { id: string; author: string; body: string }) {
  return (
    <ReportLink
      what="message"
      endpoint="/api/user/reports"
      extra={{ kind: "CLASS_MESSAGE", id }}
      author={author}
      text={body}
      className="text-[12px] font-medium text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)] hover:underline"
    />
  );
}

export function GroupReport({ id, name, about }: { id: string; name: string; about: string }) {
  const t = useT();
  return (
    <p className="mt-4 text-center text-[12.5px] text-[color:var(--color-text-subtle)]">
      {t("groups.reportPrompt", "Something wrong with this group?")}{" "}
      <ReportLink
        what="group"
        endpoint="/api/user/reports"
        extra={{ kind: "GROUP", id }}
        author={name}
        text={about}
        className="font-medium text-[color:var(--color-text-muted)] underline-offset-2 hover:text-[color:var(--color-danger)] hover:underline"
      />
    </p>
  );
}
