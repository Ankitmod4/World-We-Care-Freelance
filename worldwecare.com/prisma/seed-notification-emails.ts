/**
 * Email templates for notifications that members choose to get by email
 * (Settings → Notifications, src/lib/notification-prefs.ts):
 *
 *   notification_activity — comments on your posts, replies to your
 *                           comments, activity on your confessions,
 *                           updates on a help request. At most one an
 *                           hour per conversation, and it says so.
 *   announcement          — a message from the team (Admin →
 *                           Announcements), to members who allow
 *                           announcement emails.
 *
 * Both bring their own title, text and link, like the "notification"
 * template (prisma/seed-member-emails.ts), and both carry a link to the
 * member's notification settings.
 *
 *   npm run db:seed-notification-emails
 *
 * Create-only, like the other email seeds: a template that's already
 * there is left alone, because admins edit them. Safe to run again.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/** The digest's calm card, with the site's blue button (same as seed-member-emails). */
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
const hello = `        <tr><td style="padding:24px 24px 0 24px;"><p style="margin:0;font-size:13px;color:#8a8580;">Hi {{name}},</p></td></tr>`;
const headline = (text: string) => p(text, "font-size:18px;line-height:1.4;font-weight:600;color:#1c1b1a;");
const settingsLink = `<a href="{{settingsUrl}}" style="color:#8a8580;">notification settings</a>`;

const TEMPLATES = [
  {
    slug: "notification_activity",
    name: "Activity on your posts and confessions",
    description:
      "Sent with the in-app notice when someone comments on a member's post, replies to their comment, reacts to or comments on their confession, or posts an update on a help request they're part of. Only to members who turned these emails on. At most one an hour per conversation. The notice supplies the title, text and link.",
    subject: "{{title}}",
    previewText: "{{body}}",
    htmlBody: card(
      [hello, headline("{{title}}"), p("{{body}}"), button("{{actionUrl}}", "{{actionLabel}}")].join("\n"),
      `You get at most one email an hour about each conversation on {{siteName}}. You can turn these off in your ${settingsLink}.`,
    ),
    textBody: `Hi {{name}},

{{title}}

{{body}}

{{actionLabel}}: {{actionUrl}}

You get at most one email an hour about each conversation on {{siteName}}. You can turn these off in your notification settings: {{settingsUrl}}
`,
    variables: ["name", "siteName", "appUrl", "title", "body", "actionUrl", "actionLabel", "settingsUrl"],
  },
  {
    slug: "announcement",
    name: "Announcement from the team",
    description:
      "An announcement sent from Admin → Announcements, emailed to the members of its audience who allow announcement emails. The announcement supplies the title, message and link.",
    subject: "{{title}}",
    previewText: "{{body}}",
    htmlBody: card(
      [hello, headline("{{title}}"), p("{{body}}"), button("{{actionUrl}}", "{{actionLabel}}")].join("\n"),
      `A message from the {{siteName}} team. You can stop announcement emails in your ${settingsLink}.`,
    ),
    textBody: `Hi {{name}},

{{title}}

{{body}}

{{actionLabel}}: {{actionUrl}}

A message from the {{siteName}} team. You can stop announcement emails in your notification settings: {{settingsUrl}}
`,
    variables: ["name", "siteName", "appUrl", "title", "body", "actionUrl", "actionLabel", "settingsUrl"],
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
