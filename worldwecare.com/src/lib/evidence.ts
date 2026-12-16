/**
 * Keeping what was reported.
 *
 * A member could be reported, delete or edit what they wrote, and the
 * moderator would open the report to find nothing. Two rules fix it:
 *
 *  • A reported POST or CHAT MESSAGE is hidden when its author deletes
 *    it, and really deleted later. Its reports belong to the row, so
 *    deleting the row deletes them.
 *  • Everything else, and every edit, copies the original words into
 *    the report's notes. The content itself then goes as asked.
 *
 * Only OPEN reports count. Nothing is kept once nobody is looking at it.
 */
import type { ContentCommentKind } from "@prisma/client";
import { prisma } from "./db";

/** `removedReason` of content its author deleted while it was reported. */
export const AUTHOR_DELETED = "Deleted by its author while it was reported.";
/** …and the moderator then agreed with the report, so it stays on file. */
export const AUTHOR_DELETED_UPHELD = `${AUTHOR_DELETED} The report was upheld.`;

/** Staff must not bring back something its author deleted. */
export function assertRestorable(removedReason: string | null | undefined): void {
  if (removedReason?.startsWith(AUTHOR_DELETED)) {
    throw new Error("Its author deleted this, so it can't be put back.");
  }
}

type Target = "POST" | "POST_COMMENT" | "CHAT_MESSAGE" | ContentCommentKind;

/** Past this, a note has plenty in it. The column ends at 64 KB. */
const NOTES_MAX = 20_000;

/** Copy the original words into every open report about them. */
export async function keepOriginalWords(
  target: Target,
  items: Array<{ id: string; authorNameSnapshot: string; body: string }>,
  what: "deleted" | "edited",
): Promise<void> {
  if (!items.length) return;
  const byId = new Map(items.map((i) => [i.id, i]));
  const ids = [...byId.keys()];
  const open = { status: "OPEN" as const };

  const reports: Array<{ id: string; target: string | null; notes: string | null }> =
    target === "POST"
      ? (await prisma.postReport.findMany({ where: { ...open, postId: { in: ids }, targetType: "POST" } }))
          .map((r) => ({ id: r.id, target: r.postId, notes: r.notes }))
      : target === "POST_COMMENT"
        ? (await prisma.postReport.findMany({ where: { ...open, commentId: { in: ids } } }))
            .map((r) => ({ id: r.id, target: r.commentId, notes: r.notes }))
        : target === "CHAT_MESSAGE"
          ? (await prisma.chatMessageReport.findMany({ where: { ...open, messageId: { in: ids } } }))
              .map((r) => ({ id: r.id, target: r.messageId, notes: r.notes }))
          : (await prisma.contentCommentReport.findMany({ where: { ...open, kind: target, commentId: { in: ids } } }))
              .map((r) => ({ id: r.id, target: r.commentId, notes: r.notes }));

  for (const r of reports) {
    const item = r.target ? byId.get(r.target) : undefined;
    if (!item || (r.notes?.length ?? 0) > NOTES_MAX) continue;
    // No name: the reporter reads these notes in "Download my data", and
    // the author may have posted anonymously. Moderators see the author
    // on the report itself.
    const said = `[${what === "deleted" ? "Deleted" : "Edited"} by its author after this report. It had said: "${item.body}"]`;
    const where = { id: r.id };
    const data = { notes: r.notes ? `${r.notes}\n\n${said}` : said };
    if (target === "POST" || target === "POST_COMMENT") await prisma.postReport.update({ where, data });
    else if (target === "CHAT_MESSAGE") await prisma.chatMessageReport.update({ where, data });
    else await prisma.contentCommentReport.update({ where, data });
  }
}
