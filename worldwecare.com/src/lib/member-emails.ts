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
import type { UserNotifType } from "@prisma/client";
import { wantedBy } from "./notification-prefs";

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
        select: { email: true, displayName: true },
      }),
    ]);
    const path = notice.actionUrl ?? "/notifications";
    const actionUrl = /^https?:\/\//i.test(path) ? path : `${appUrl}${path.startsWith("/") ? path : `/${path}`}`;
    // One at a time: a cancelled event with 300 RSVPs mustn't hit the
    // provider's rate limit all at once.
    for (const u of users) {
      await sendEmail({
        templateSlug: "notification",
        to: u.email,
        // Banned words starred out, as in the bell: these quote what people wrote.
        variables: { name: u.displayName, siteName, appUrl, title: mask(notice.title), body: mask(notice.body ?? ""), actionUrl, actionLabel: notice.actionLabel },
      }).catch((err) => console.warn("[email] notice failed:", err));
    }
  })().catch((err) => console.warn("[email] notice failed:", err));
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
