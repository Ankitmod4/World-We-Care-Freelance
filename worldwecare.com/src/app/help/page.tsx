import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Section } from "@/components/site/legal-page";
import { getT } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("page.help.title", "Help and support"),
    description: t("page.help.description", "Where to get help right now, and answers to common questions about WorldWeCare."),
  };
}

const linkClass = "font-medium text-[color:var(--color-brand)] hover:underline";

/**
 * /help
 *
 * One page to send people to: urgent help first, then the everyday
 * questions. Linked from the footer, the sidebar, the account menu and
 * the app's settings. Crisis help also shows where it matters most (the
 * support card on the walls, the crisis rooms), but someone looking for
 * "help" should find it in one obvious place too.
 *
 * Phone numbers here are only ones that are free, national and around
 * the clock. For everywhere else it points to a directory rather than a
 * list we would have to keep current.
 */
export default async function HelpPage() {
  const t = await getT();
  return (
    <LegalPage title={t("help.title", "Help and support")} updated="December 2026">
      <Section heading={t("help.dangerHeading", "If you or someone else is in danger")}>
        <p>
          <strong className="text-[color:var(--color-text)]">
            {t("help.emergency", "Call your local emergency number now.")}
          </strong>{" "}
          {t(
            "help.dangerBody",
            "WorldWeCare is a community, not an emergency or crisis service, and nobody here is watching around the clock.",
          )}
        </p>
      </Section>

      <Section heading={t("help.talkHeading", "Talk to someone today")}>
        <p>{t("help.talkIntro", "These lines are free, confidential and open day and night:")}</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            <strong className="text-[color:var(--color-text)]">{t("help.us", "United States")}</strong> —{" "}
            {t("help.usLine", "call or text {number} (Suicide & Crisis Lifeline)", { number: "988" })}
          </li>
          <li>
            <strong className="text-[color:var(--color-text)]">{t("help.ukie", "United Kingdom and Ireland")}</strong> —{" "}
            {t("help.ukieLine", "call {number} (Samaritans)", { number: "116 123" })}
          </li>
          <li>
            <strong className="text-[color:var(--color-text)]">{t("help.elsewhere", "Anywhere else")}</strong> —{" "}
            <a href="https://findahelpline.com" target="_blank" rel="noopener noreferrer" className={linkClass}>
              {t("help.findLine", "find a helpline in your country")}
            </a>
          </li>
        </ul>
      </Section>

      <Section heading={t("help.onSiteHeading", "Support on WorldWeCare")}>
        <p>
          {t(
            "help.onSiteBody",
            "Some chat rooms are for crisis support. When you write there, the room's moderators are alerted, but they are volunteers and may not answer at once.",
          )}{" "}
          <Link href="/chatrooms" className={linkClass}>
            {t("help.browseRooms", "Browse chat rooms")}
          </Link>
        </p>
      </Section>

      <Section heading={t("help.reportHeading", "Something here is wrong or unsafe")}>
        <p>
          {t(
            "help.reportBody",
            "Use Report on the post, comment, message, room or place itself. Moderators see it with everything around it, which is faster than an email. You'll get a notification when it has been looked at.",
          )}
        </p>
        <p>
          {t("help.blockBody", "To stop someone contacting you, open their profile and choose Block. They aren't told.")}
        </p>
      </Section>

      <Section heading={t("help.accountHeading", "Your account")}>
        <ul className="list-disc space-y-1 pl-5">
          <li>
            {t("help.lockedOut", "Can't sign in:")}{" "}
            <Link href="/forgot-password" className={linkClass}>
              {t("help.resetPassword", "reset your password")}
            </Link>
          </li>
          <li>
            {t("help.settingsLine", "Email, password, notifications, your data, or deleting your account:")}{" "}
            <Link href="/settings" className={linkClass}>
              {t("help.openSettings", "open Settings")}
            </Link>
          </li>
          <li>
            {t("help.privacyLine", "What we keep and who can see it:")}{" "}
            <Link href="/privacy" className={linkClass}>
              {t("help.readPrivacy", "read the privacy policy")}
            </Link>
          </li>
        </ul>
      </Section>

      <Section heading={t("help.stuckHeading", "Still stuck")}>
        <p>
          <Link href="/contact" className={linkClass}>
            {t("help.contactUs", "Contact us")}
          </Link>{" "}
          — {t("help.contactBody", "messages are read by people on a small team.")}
        </p>
      </Section>
    </LegalPage>
  );
}
