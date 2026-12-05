/**
 * Telling a member what came of their report.
 *
 * In the app (and by push), not by email: it's worth knowing, but not
 * urgent, and a stream of emails about other people's posts isn't calm.
 * The words never say what was done to whom, only that it was looked at.
 */
import { createManyUserNotifications } from "./notifications";

/** "acted": taken down (or, for a place, corrected). "kept": looked at and left as it is. Not the report's status: a report can be "resolved" with the post kept. */
export type ReportOutcome = "acted" | "kept";

export async function tellReporters(
  reporterIds: (string | null | undefined)[],
  outcome: ReportOutcome,
  opts: { placeName?: string; actionUrl?: string | null } = {},
): Promise<void> {
  const ids = reporterIds.filter((x): x is string => !!x);
  if (!ids.length) return;
  const copy = opts.placeName
    ? outcome === "acted"
      ? { title: "Thanks for your report", body: `We checked “${opts.placeName}” and made the changes it needed.` }
      : { title: "We looked at your report", body: `We checked “${opts.placeName}” and left it as it is for now.` }
    : outcome === "acted"
      ? { title: "Thanks for your report", body: "We looked into what you reported and took action. Thank you for helping keep this a safe place." }
      : { title: "We looked at your report", body: "It didn't break the community guidelines, so we've left it up. You can always block someone you'd rather not see." };
  await createManyUserNotifications(ids, { type: "SYSTEM", ...copy, actionUrl: opts.actionUrl ?? null }).catch(() => {});
}
