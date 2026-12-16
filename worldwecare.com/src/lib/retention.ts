/**
 * How long we keep things, enforced once a day.
 *
 * The privacy page promises these periods, so change both together:
 *
 *   ID and proof documents   90 days after an application is rejected,
 *                            withdrawn, or left as an untouched draft.
 *                            Kept while an application is approved or
 *                            being reviewed.
 *   Email links (tokens)     30 days after they were used or expired.
 *   Member notifications     180 days once read.
 *   Admin notifications      180 days once read.
 *   Email send log           180 days.
 *   Account activity         1 year.
 *
 * The admin action log is the audit trail and is not cleared here.
 *
 * Deletes go in batches so a first run over a large table doesn't hold
 * long locks.
 */
import { prisma } from "./db";
import { deletePrivateFile } from "./private-files";

const DAY = 24 * 60 * 60 * 1000;
const BATCH = 1000;

export const DOCUMENT_RETENTION_DAYS = 90;

const ago = (days: number) => new Date(Date.now() - days * DAY);

/** ID documents of applications that ended without approval, 90 days on. */
export async function purgeOldVerificationDocuments(): Promise<number> {
  const cutoff = ago(DOCUMENT_RETENTION_DAYS);
  let removed = 0;
  for (;;) {
    const docs = await prisma.verificationDocument.findMany({
      where: {
        application: {
          OR: [
            { status: "REJECTED", decidedAt: { lt: cutoff } },
            // Withdrawn applications go back to DRAFT; so do never-sent ones.
            { status: "DRAFT", updatedAt: { lt: cutoff } },
          ],
        },
      },
      select: { id: true, storageKey: true },
      take: 200,
    });
    if (!docs.length) break;
    for (const d of docs) {
      // File first: a row without a file is harmless, a file without a row is a leak.
      await deletePrivateFile(d.storageKey).catch((err) => console.warn("[retention] file", err));
    }
    const res = await prisma.verificationDocument.deleteMany({ where: { id: { in: docs.map((d) => d.id) } } });
    removed += res.count;
    if (docs.length < 200) break;
  }
  return removed;
}

async function inBatches(
  find: () => Promise<Array<{ id: string }>>,
  remove: (ids: string[]) => Promise<{ count: number }>,
): Promise<number> {
  let total = 0;
  for (;;) {
    const rows = await find();
    if (!rows.length) break;
    total += (await remove(rows.map((r) => r.id))).count;
    if (rows.length < BATCH) break;
  }
  return total;
}

export async function runRetention(): Promise<Record<string, number>> {
  const out: Record<string, number> = {};
  out.documents = await purgeOldVerificationDocuments();

  const tokenCutoff = ago(30);
  out.tokens = await inBatches(
    () =>
      prisma.verificationToken.findMany({
        where: { OR: [{ usedAt: { lt: tokenCutoff } }, { expiresAt: { lt: tokenCutoff } }] },
        select: { id: true },
        take: BATCH,
      }),
    (ids) => prisma.verificationToken.deleteMany({ where: { id: { in: ids } } }),
  );

  const readCutoff = ago(180);
  out.notifications = await inBatches(
    () => prisma.userNotification.findMany({ where: { isRead: true, createdAt: { lt: readCutoff } }, select: { id: true }, take: BATCH }),
    (ids) => prisma.userNotification.deleteMany({ where: { id: { in: ids } } }),
  );
  out.adminNotifications = await inBatches(
    () => prisma.adminNotification.findMany({ where: { readAt: { not: null }, createdAt: { lt: readCutoff } }, select: { id: true }, take: BATCH }),
    (ids) => prisma.adminNotification.deleteMany({ where: { id: { in: ids } } }),
  );
  out.emailLogs = await inBatches(
    () => prisma.emailLog.findMany({ where: { createdAt: { lt: readCutoff } }, select: { id: true }, take: BATCH }),
    (ids) => prisma.emailLog.deleteMany({ where: { id: { in: ids } } }),
  );

  const activityCutoff = ago(365);
  out.activity = await inBatches(
    () => prisma.userActivity.findMany({ where: { createdAt: { lt: activityCutoff } }, select: { id: true }, take: BATCH }),
    (ids) => prisma.userActivity.deleteMany({ where: { id: { in: ids } } }),
  );
  return out;
}

const g = globalThis as { __retention?: NodeJS.Timeout };

/** Once a day, first run ten minutes after start-up (not during a restart rush). */
export function startRetention(): void {
  if (g.__retention) return;
  const run = () => {
    void runRetention()
      .then((r) => {
        const done = Object.entries(r).filter(([, n]) => n > 0);
        if (done.length) console.log(`[retention] removed ${done.map(([k, n]) => `${n} ${k}`).join(", ")}`);
      })
      .catch((err) => console.warn("[retention]", err));
  };
  const first = setTimeout(run, 10 * 60 * 1000);
  first.unref();
  g.__retention = setInterval(run, DAY);
  g.__retention.unref();
}
