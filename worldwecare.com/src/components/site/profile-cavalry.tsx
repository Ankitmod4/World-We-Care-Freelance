"use client";

/**
 * The Cavalry sections of a member's profile: "Verified first
 * responder" and "Verified rescue organisation", from their approved
 * verifications (src/lib/cavalry-profile.ts). Only what the Rescue and
 * First Responders pages already show publicly; nothing for anyone who
 * isn't verified.
 */

import Link from "next/link";
import type { CavalryProfile } from "@/lib/cavalry-profile";
import { verificationLabels } from "@/lib/verification-labels";
import { monthYear } from "@/lib/month-year";
import { useLocale, useT } from "./locale-context";

const CARD =
  "rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-4 shadow-card sm:p-5";
const HEADING =
  "mb-3 px-1 text-[13px] font-semibold uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)]";
const LINK =
  "inline-flex h-9 items-center rounded-full border border-[color:var(--color-border)] px-4 text-[13px] font-semibold transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)]";

function ShieldIcon() {
  return (
    <svg width="22" height="22" viewBox="0 0 256 256" fill="currentColor" aria-hidden className="mt-0.5 shrink-0 text-[color:var(--color-brand)]">
      <path d="M208,40H48A16,16,0,0,0,32,56v58.78c0,89.61,75.82,119.34,91,124.39a15.53,15.53,0,0,0,10,0c15.2-5.05,91-34.78,91-124.39V56A16,16,0,0,0,208,40Zm0,74.79c0,78.42-66.35,104.62-80,109.18-13.53-4.51-80-30.69-80-109.18V56H208ZM82.34,141.66a8,8,0,0,1,11.32-11.32L112,148.69l50.34-50.35a8,8,0,0,1,11.32,11.32l-56,56a8,8,0,0,1-11.32,0Z" />
    </svg>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">{label}</dt>
      <dd className="mt-0.5 text-[13.5px] [overflow-wrap:anywhere]">{children}</dd>
    </div>
  );
}

export function ProfileCavalrySection({ profile }: { profile: CavalryProfile | null }) {
  const t = useT();
  const { locale } = useLocale();
  if (!profile || (!profile.responder && !profile.organization)) return null;
  const opts = verificationLabels(t).options as Record<string, string>;
  const opt = (k: string | null) => (k ? (opts[k] ?? null) : null);
  const { responder: r, organization: o } = profile;

  return (
    <>
      {r && (
        <section className="mt-5">
          <h2 className={HEADING}>{t("profile.cavalry.responderHeading", "Verified first responder")}</h2>
          <div className={CARD}>
            <div className="flex items-start gap-3">
              <ShieldIcon />
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-2 text-[15.5px] font-semibold leading-snug">
                  {t("profile.cavalry.responderTitle", "Identity and qualifications checked by the team")}
                  {r.availableNow && (
                    <span className="inline-flex items-center rounded-full bg-[color:var(--color-success-soft)] px-2 py-0.5 text-[11px] font-semibold text-[color:var(--color-success-ink)]">
                      {t("profile.cavalry.availableNow", "Available now")}
                    </span>
                  )}
                </p>
                {r.verifiedAt && (
                  <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                    {t("profile.cavalry.verifiedSince", "Verified since {date}", { date: monthYear(r.verifiedAt, locale) })}
                  </p>
                )}
                <dl className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {r.training.length > 0 && (
                    <Fact label={t("profile.cavalry.training", "Skills and training")}>
                      {r.training.map((k) => opt(k) ?? k).join(", ")}
                    </Fact>
                  )}
                  {r.yearsExperience != null && (
                    <Fact label={t("profile.cavalry.experience", "Experience")}>
                      {r.yearsExperience === 1
                        ? t("profile.cavalry.oneYear", "1 year")
                        : t("profile.cavalry.years", "{n} years", { n: r.yearsExperience })}
                    </Fact>
                  )}
                  {r.organization && <Fact label={t("profile.cavalry.affiliation", "Organisation")}>{r.organization}</Fact>}
                  {opt(r.availability) && <Fact label={t("profile.cavalry.availability", "Usually available")}>{opt(r.availability)}</Fact>}
                  {r.country && (
                    <Fact label={t("profile.cavalry.country", "Country")}>
                      {r.country.emojiFlag && <span aria-hidden>{r.country.emojiFlag} </span>}
                      {r.country.name}
                    </Fact>
                  )}
                  <Fact label={t("profile.cavalry.helped", "Helped resolve")}>
                    {r.helpedCount === 1
                      ? t("profile.cavalry.oneRequest", "1 request or incident")
                      : t("profile.cavalry.nRequests", "{n} requests and incidents", { n: r.helpedCount.toLocaleString() })}
                  </Fact>
                </dl>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/cavalry/responders" className={LINK}>
                {t("profile.cavalry.respondersLink", "First Responders")}
              </Link>
            </div>
          </div>
        </section>
      )}

      {o && (
        <section className="mt-5">
          <h2 className={HEADING}>{t("profile.cavalry.orgHeading", "Verified rescue organisation")}</h2>
          <div className={CARD}>
            <div className="flex items-start gap-3">
              <ShieldIcon />
              <div className="min-w-0 flex-1">
                <p className="text-[15.5px] font-semibold leading-snug [overflow-wrap:anywhere]">{o.name}</p>
                <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
                  {[
                    opt(o.orgType),
                    o.country ? `${o.country.emojiFlag ? `${o.country.emojiFlag} ` : ""}${o.country.name}` : null,
                    o.verifiedAt ? t("profile.cavalry.verifiedSince", "Verified since {date}", { date: monthYear(o.verifiedAt, locale) }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-3">
                  <Fact label={t("profile.cavalry.orgOpen", "Open requests")}>
                    <span className="tabular-nums">{o.openCount.toLocaleString()}</span>
                  </Fact>
                  <Fact label={t("profile.cavalry.orgCompleted", "Completed")}>
                    <span className="tabular-nums">{o.completedCount.toLocaleString()}</span>
                  </Fact>
                </dl>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {o.website && (
                <a href={o.website} target="_blank" rel="noopener noreferrer nofollow" className={LINK}>
                  {t("profile.cavalry.website", "Website")}
                </a>
              )}
              <Link href="/cavalry/rescue" className={LINK}>
                {t("profile.cavalry.rescueLink", "Rescue")}
              </Link>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
