/**
 * Email templates for things members should hear about even when they
 * aren't in the app:
 *
 *   notification         — an important notice (an event cancelled, a
 *                          reminder the day before, a payout sent or
 *                          turned down, a report looked at). One template
 *                          for all of them: the notice brings its own
 *                          title, text and link.
 *   account_deleted      — sent to the address on the account as it goes.
 *   email_change_alert   — sent to the OLD address after a change, so an
 *                          owner whose account was taken over finds out.
 *
 *   npm run db:seed-member-emails
 *
 * Create-only, like the other email seeds: a template that's already
 * there is left alone, because admins edit them.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** The digest's calm card, with the site's blue button. */
function card(inner: string, footer: string): string {
  return `<!doctype html>
<html><body style="margin:0;padding:0;background:#f6f5f3;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f5f3;padding:24px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;">
${inner}
        <tr><td style="padding:0 24px 24px 24px;">
          <p style="margin:0;font-size:12px;line-height:1.5;color:#a5a09a;">${footer}</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

const p = (text: string, style = "font-size:15px;line-height:1.55;color:#1c1b1a;") =>
  `        <tr><td style="padding:8px 24px;"><p style="margin:0;${style}">${text}</p></td></tr>`;
const button = (href: string, label: string) =>
  `        <tr><td style="padding:16px 24px 24px 24px;"><a href="${href}" style="display:inline-block;background:#1777b8;color:#ffffff;text-decoration:none;font-size:14px;font-weight:600;padding:11px 18px;border-radius:10px;">${label}</a></td></tr>`;

const TEMPLATES = [
  {
    slug: "notification",
    name: "Important notice",
    description:
      "Sent with the in-app notice for things that matter outside the app: an event you're going to is cancelled or is tomorrow, a payout is sent or turned down, a report you made was looked at. The notice supplies the title, text and link.",
    subject: "{{title}}",
    previewText: "{{body}}",
    htmlBody: card(
      [
        `        <tr><td style="padding:24px 24px 0 24px;"><p style="margin:0;font-size:13px;color:#8a8580;">Hi {{name}},</p></td></tr>`,
        p("{{title}}", "font-size:18px;line-height:1.4;font-weight:600;color:#1c1b1a;"),
        p("{{body}}"),
        button("{{actionUrl}}", "{{actionLabel}}"),
      ].join("\n"),
      "You're getting this because it's about something you're part of on {{siteName}}.",
    ),
    textBody: `Hi {{name}},

{{title}}

{{body}}

{{actionLabel}}: {{actionUrl}}

You're getting this because it's about something you're part of on {{siteName}}.
`,
    variables: ["name", "siteName", "appUrl", "title", "body", "actionUrl", "actionLabel"],
  },
  {
    slug: "account_deleted",
    name: "Account deleted",
    description: "Sent to the account's address when a member deletes their account, as the last thing before it goes.",
    subject: "Your {{siteName}} account has been deleted",
    previewText: "Your sign-in and profile are gone.",
    htmlBody: card(
      [
        `        <tr><td style="padding:24px 24px 0 24px;"><p style="margin:0;font-size:13px;color:#8a8580;">Hi {{name}},</p></td></tr>`,
        p("Your {{siteName}} account has been deleted, as you asked.", "font-size:18px;line-height:1.4;font-weight:600;color:#1c1b1a;"),
        p("Your sign-in and profile are gone, and this is the last email you'll get from us. Thank you for being part of the community."),
        p("If you didn't ask for this, contact us at {{supportEmail}}."),
        `        <tr><td style="padding:8px 24px 16px 24px;"></td></tr>`,
      ].join("\n"),
      "Sent once, because the account on {{siteName}} that used this address was deleted.",
    ),
    textBody: `Hi {{name}},

Your {{siteName}} account has been deleted, as you asked.

Your sign-in and profile are gone, and this is the last email you'll get from us. Thank you for being part of the community.

If you didn't ask for this, contact us at {{supportEmail}}.
`,
    variables: ["name", "siteName", "appUrl", "supportEmail"],
  },
  {
    slug: "email_change_alert",
    name: "Email address changed (to the old address)",
    description:
      "Sent to the PREVIOUS address once a member's email has been changed. If someone else changed it, this is how the real owner finds out.",
    subject: "The email on your {{siteName}} account was changed",
    previewText: "It's now {{newEmail}}.",
    htmlBody: card(
      [
        `        <tr><td style="padding:24px 24px 0 24px;"><p style="margin:0;font-size:13px;color:#8a8580;">Hi {{name}},</p></td></tr>`,
        p("The email address on your {{siteName}} account was changed to {{newEmail}}.", "font-size:18px;line-height:1.4;font-weight:600;color:#1c1b1a;"),
        p("If you did this, there's nothing else to do. Emails will go to the new address from now on."),
        p("If you didn't, someone else may have your password. Contact us straight away at {{supportEmail}} so we can lock the account."),
        `        <tr><td style="padding:8px 24px 16px 24px;"></td></tr>`,
      ].join("\n"),
      "Sent to this address because it was the one on the account until now.",
    ),
    textBody: `Hi {{name}},

The email address on your {{siteName}} account was changed to {{newEmail}}.

If you did this, there's nothing else to do. Emails will go to the new address from now on.

If you didn't, someone else may have your password. Contact us straight away at {{supportEmail}} so we can lock the account.
`,
    variables: ["name", "siteName", "appUrl", "newEmail", "supportEmail"],
  },
];

async function main() {
  for (const t of TEMPLATES) {
    const existing = await prisma.emailTemplate.findUnique({ where: { slug: t.slug } });
    if (existing) {
      console.log(`  kept    ${t.slug} — already there, not touched`);
      continue;
    }
    await prisma.emailTemplate.create({ data: { ...t, enabled: true } });
    console.log(`  created ${t.slug}`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
