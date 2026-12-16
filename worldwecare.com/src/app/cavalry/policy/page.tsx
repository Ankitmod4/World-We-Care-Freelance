import type { Metadata } from "next";
import { LegalPage, Section } from "@/components/site/legal-page";
import { getT } from "@/lib/i18n";
import { getCurrentUser } from "@/lib/user-auth";
import { hasAcceptedCavalryPolicy } from "@/lib/cavalry-policy";
import { CavalryPolicyAccept } from "@/components/site/cavalry-policy-accept";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT();
  return {
    title: t("cavalry.policy.pageTitle", "Cavalry participation and safety policy"),
    description: t("cavalry.policy.pageDescription", "The rules for taking part in Rescue and First Responders."),
  };
}
export const dynamic = "force-dynamic";

/**
 * /cavalry/policy — PDF 3.2, "clear safety guidelines, liability policies
 * and participation restrictions". A draft for legal review (see
 * lib/cavalry-policy.ts); members accept it once before volunteering,
 * responding or going live in Cavalry. `?next=` brings them back.
 */
export default async function CavalryPolicyPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const t = await getT();
  const viewer = await getCurrentUser();
  const accepted = viewer ? await hasAcceptedCavalryPolicy(viewer.id) : false;
  const { next } = await searchParams;
  const back = typeof next === "string" && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : "/cavalry";

  return (
    <LegalPage title={t("cavalry.policy.title", "Cavalry participation and safety policy")} updated="December 2026">
      <p className="rounded-[12px] border border-[color:var(--color-warning-soft)] bg-[color:var(--color-warning-soft)] px-4 py-3 text-[14px] text-[color:var(--color-warning-ink)]">
        {t(
          "cavalry.policy.draftNote",
          "Draft for legal review. This text will be replaced by the final policy; if what you agree to changes, we will ask you to accept it again.",
        )}
      </p>
      <p>
        {t(
          "cavalry.policy.intro",
          "Cavalry is where members help people and animals in need (Rescue) and where verified first responders share what is happening in emergencies (First Responders). Taking part means agreeing to the following, on top of our Terms of use.",
        )}
      </p>

      <Section heading={t("cavalry.policy.h1", "We are not an emergency service")}>
        <p>
          {t(
            "cavalry.policy.p1",
            "If anyone is hurt or in danger, call your local emergency number first. World We Care does not send anyone, does not watch requests around the clock, and cannot promise that anyone will see or answer a post.",
          )}
        </p>
      </Section>

      <Section heading={t("cavalry.policy.h2", "Your safety comes first")}>
        <p>
          {t(
            "cavalry.policy.p2a",
            "Never confront criminals, gangs or armed people. Never go into burning or damaged buildings, flood water, traffic or any other dangerous place to help or to film. Follow the instructions of the police, fire and ambulance services, and keep out of their way.",
          )}
        </p>
        <p>
          {t(
            "cavalry.policy.p2b",
            "Only do what your own training and health allow. If you are not sure it is safe, it is not.",
          )}
        </p>
      </Section>

      <Section heading={t("cavalry.policy.h3", "Who may do what")}>
        <p>
          {t(
            "cavalry.policy.p3a",
            "Anyone may ask for help and report an incident. Any member may offer to help on a Rescue request. Only verified first responders may respond to incidents, broadcast in First Responders and share emergency updates there.",
          )}
        </p>
        <p>
          {t(
            "cavalry.policy.p3b",
            "Verified responders and organisations act on their own training and within the law and their own organisation's rules. Being verified here is not a licence, a job or an instruction from us.",
          )}
        </p>
      </Section>

      <Section heading={t("cavalry.policy.h4", "Respect the people you help")}>
        <p>
          {t(
            "cavalry.policy.p4",
            "Ask before filming or photographing anyone. Never show children's faces, victims, injuries close up or anyone's address. Share exact locations only privately with the people who come to help. Show the work, not people at their lowest.",
          )}
        </p>
      </Section>

      <Section heading={t("cavalry.policy.h5", "Money")}>
        <p>
          {t(
            "cavalry.policy.p5",
            "Donations in Cavalry go only to verified first responders and organisations, through the site. Never send money privately, and never ask for it. Report anything that looks like a scam.",
          )}
        </p>
      </Section>

      <Section heading={t("cavalry.policy.h6", "What we remove")}>
        <p>
          {t(
            "cavalry.policy.p6",
            "Broadcasts, requests and updates that put people in danger, encourage violence or vigilante action, expose private information or mislead people are removed straight away. Accounts can be suspended, and verification withdrawn, without warning.",
          )}
        </p>
      </Section>

      <Section heading={t("cavalry.policy.h7", "Your responsibility")}>
        <p>
          {t(
            "cavalry.policy.p7",
            "You take part of your own free will and at your own risk, and you are responsible for what you do. As far as the law allows, World We Care is not responsible for injury, loss or damage that comes from taking part, from what other members do, or from relying on anything posted in Cavalry.",
          )}
        </p>
      </Section>

      <CavalryPolicyAccept signedIn={!!viewer} accepted={accepted} back={back} />
    </LegalPage>
  );
}
