/**
 * Emails for things a member should hear about even when they're not in
 * the app. Templates: prisma/seed-member-emails.ts.
 *
 * All best effort. A failed send is logged in email_logs (sendEmail does
 * that) and never undoes or delays what the member or admin just did.
 */
import { getMasker } from "./banned-words";
import { prisma } from "./db";
import { appUrlFromEnv } from "./app-url";
import { sendEmail } from "./email";
import { getSetting } from "./settings";
import type { Prisma, UserNotifType } from "@prisma/client";
import { claimEmailSlot, wantedBy } from "./notification-prefs";

async function common() {
  const [siteName, supportEmail] = await Promise.all([
    getSetting<string>("general.siteName", "WorldWeCare"),
    getSetting<string>("email.replyToEmail", ""),
  ]);
  const appUrl = appUrlFromEnv();
  return { siteName, appUrl, supportEmail: supportEmail || `the contact form at ${appUrl || "our website"}/contact` };
}

export interface EmailNotice {
  title: string;
  body?: string | null;
  /** A site path ("/events/x") or a full link. */
  actionUrl?: string | null;
  /** The button's words, e.g. "See the event". */
  actionLabel: string;
  /** The notification type, so members who muted its group by email are skipped. */
  type?: UserNotifType;
  /**
   * Chatty kinds (comments, replies, confession activity): the thread
   * this is about. Each member gets at most one email an hour per
   * thread, and the email says so (template "notification_activity").
   */
  throttle?: string;
}

/**
 * The "notification" email to each member, in the background. Only to
 * confirmed, active, unbanned accounts: never to an address nobody has
 * proved is theirs.
 */
export function emailNotice(userIds: string[], notice: EmailNotice): void {
  const unique = [...new Set(userIds)].filter(Boolean);
  if (!unique.length) return;
  void (async () => {
    const ids = notice.type ? await wantedBy(unique, notice.type, "email") : unique;
    if (!ids.length) return;
    const [{ siteName, appUrl }, mask, users] = await Promise.all([
      common(),
      getMasker(),
      prisma.user.findMany({
        where: { id: { in: ids }, isActive: true, bannedAt: null, emailVerifiedAt: { not: null } },
        select: { id: true, email: true, displayName: true },
      }),
    ]);
    const path = notice.actionUrl ?? "/notifications";
    const actionUrl = /^https?:\/\//i.test(path) ? path : `${appUrl}${path.startsWith("/") ? path : `/${path}`}`;
    const settingsUrl = `${appUrl}/settings/notifications`;
    // One at a time: a cancelled event with 300 RSVPs mustn't hit the
    // provider's rate limit all at once.
    for (const u of users) {
      // Claimed only for those who'll actually get it, just before sending.
      if (notice.throttle && !(await claimEmailSlot(u.id, notice.throttle).catch(() => false))) continue;
      // Banned words starred out, as in the bell: these quote what people wrote.
      const variables = { name: u.displayName, siteName, appUrl, title: mask(notice.title), body: mask(notice.body ?? ""), actionUrl, actionLabel: notice.actionLabel, settingsUrl };
      const res = await sendEmail({ templateSlug: notice.throttle ? "notification_activity" : "notification", to: u.email, variables }).catch((err) => {
        console.warn("[email] notice failed:", err);
        return null;
      });
      // Before db:seed-notification-emails has run, the plain notice template stands in.
      if (notice.throttle && res?.message === "Template not found") {
        await sendEmail({ templateSlug: "notification", to: u.email, variables }).catch((err) => console.warn("[email] notice failed:", err));
      }
    }
  })().catch((err) => console.warn("[email] notice failed:", err));
}

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Announcement emails go out this many members at a time, one send every SEND_GAP_MS. */
const ANNOUNCE_BATCH = 50;
const SEND_GAP_MS = 600;

/**
 * A team announcement by email, in the background, to the members of
 * the audience who allow announcement emails (Settings → Notifications)
 * and whose address is confirmed. Small batches and one send at a time
 * with a short gap, so a big audience stays under the provider's rate
 * limit. Every attempt is in email_logs. Returns at once.
 */
export function emailAnnouncement(
  audience: Prisma.UserWhereInput,
  a: { title: string; body: string; actionUrl: string | null },
): void {
  void (async () => {
    const [{ siteName, appUrl }, mask] = await Promise.all([common(), getMasker()]);
    const path = a.actionUrl ?? "/notifications";
    const actionUrl = /^https?:\/\//i.test(path) ? path : `${appUrl}${path.startsWith("/") ? path : `/${path}`}`;
    const settingsUrl = `${appUrl}/settings/notifications`;
    let cursor: string | undefined;
    let sent = 0;
    let template = "announcement";
    for (;;) {
      const batch = await prisma.user.findMany({
        where: { AND: [audience, { isActive: true, bannedAt: null, emailVerifiedAt: { not: null } }] },
        select: { id: true, email: true, displayName: true },
        orderBy: { id: "asc" },
        take: ANNOUNCE_BATCH,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
      });
      if (!batch.length) break;
      cursor = batch[batch.length - 1].id;
      const allowed = new Set(await wantedBy(batch.map((u) => u.id), "ANNOUNCEMENT", "email"));
      for (const u of batch) {
        if (!allowed.has(u.id)) continue;
        const variables = { name: u.displayName, siteName, appUrl, title: mask(a.title), body: mask(a.body), actionUrl, actionLabel: a.actionUrl ? "Find out more" : `Open ${siteName}`, settingsUrl };
        let res = await sendEmail({ templateSlug: template, to: u.email, variables }).catch(() => null);
        // Before db:seed-notification-emails has run, the plain notice template stands in.
        if (res?.message === "Template not found" && template === "announcement") {
          template = "notification";
          res = await sendEmail({ templateSlug: template, to: u.email, variables }).catch(() => null);
        }
        if (res?.status === "sent") sent += 1;
        // Nothing went to the provider when sending is off: no need to wait.
        if (res?.status !== "skipped") await pause(SEND_GAP_MS);
      }
      if (batch.length < ANNOUNCE_BATCH) break;
    }
    if (sent) console.info(`[email] announcement "${a.title.slice(0, 40)}" emailed to ${sent} members`);
  })().catch((err) => console.warn("[email] announcement failed:", err));
}

/** To the account's address, just before the account is deleted. Awaited, so the address still exists to read. */
export async function sendAccountDeletedEmail(user: { email: string; displayName: string }): Promise<void> {
  const { siteName, appUrl, supportEmail } = await common();
  await sendEmail({ templateSlug: "account_deleted", to: user.email, variables: { name: user.displayName, siteName, appUrl, supportEmail } }).catch((err) =>
    console.warn("[email] account deleted failed:", err),
  );
}

/** "j•••@example.com": enough for the owner to recognise, not a full address for anyone reading over a shoulder. */
export function maskEmail(email: string): string {
  const [local = "", domain = ""] = email.split("@");
  return `${local.slice(0, 1)}•••@${domain}`;
}

/** To the OLD address once the change has happened. */
export async function sendEmailChangedAlert(user: { displayName: string }, oldEmail: string, newEmail: string): Promise<void> {
  const { siteName, appUrl, supportEmail } = await common();
  await sendEmail({
    templateSlug: "email_change_alert",
    to: oldEmail,
    variables: { name: user.displayName, siteName, appUrl, newEmail: maskEmail(newEmail), supportEmail },
  }).catch((err) => console.warn("[email] change alert failed:", err));
}
