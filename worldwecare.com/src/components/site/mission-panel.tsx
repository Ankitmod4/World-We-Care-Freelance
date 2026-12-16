"use client";

/**
 * The mission part of a campaign's page (a campaign started in a group):
 * when, where, how many responders it has and asks for, and "I'll
 * respond". Who can respond (lib/groups.ts rule 8): the group's members
 * and verified responders. Names only reach the organiser, the group's
 * members and the responders — the server leaves them out otherwise.
 */

import { useState } from "react";
import Link from "next/link";
import { useT } from "./locale-context";
import type { missionInfo } from "@/lib/groups";
import { Avatar, Bar, LineIcon, btnPrimary, btnSecondary, callApi, cardClass, membersText, respondersText, whenText } from "./group-parts";

export type MissionInfo = NonNullable<Awaited<ReturnType<typeof missionInfo>>>;

export function MissionPanel({
  slug,
  mission: initial,
  group,
}: {
  slug: string;
  mission: MissionInfo;
  group: { slug: string; name: string; memberCount: number } | null;
}) {
  const t = useT();
  const [m, setM] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const reload = async () => {
    const r = await callApi<{ campaign?: { mission?: MissionInfo | null } }>(t, `/api/user/campaigns/${slug}`);
    if (r.ok && r.data.campaign?.mission) setM(r.data.campaign.mission);
  };

  const respond = async (want: boolean) => {
    setBusy(true);
    setError(null);
    const r = await callApi<{ responding: boolean; responderCount: number }>(t, `/api/user/campaigns/${slug}/respond`, { method: want ? "POST" : "DELETE" });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    setM((x) => ({ ...x, responding: r.data.responding, responderCount: r.data.responderCount }));
    setNotice(
      r.data.responding
        ? t("missions.respondedToast", "You're in. The organiser has been told you're coming.")
        : t("missions.withdrewToast", "You're no longer responding."),
    );
    await reload();
  };

  const verified = Math.min(m.verifiedCount ?? 0, m.responderCount);
  const left = m.respondersNeeded != null ? Math.max(0, m.respondersNeeded - m.responderCount) : null;
  const ended = m.endsAt ? new Date(m.endsAt).getTime() <= Date.now() : false;

  const blockText: Record<string, string> = {
    OWN: t("missions.blockOwn", "You're running this mission."),
    NOT_LIVE: t("missions.blockNotLive", "This mission isn't live yet."),
    ENDED: t("missions.blockEnded", "This mission has ended."),
    FULL: t("missions.blockFull", "This mission already has all the responders it asked for."),
    NOT_ELIGIBLE: t("missions.blockNotEligible", "Join the group, or get verified as a responder, to respond to this mission."),
  };

  return (
    <section className={`${cardClass} mt-4 overflow-hidden`}>
      <div className="border-b border-[color:var(--color-border-soft)] px-4 py-3">
        <h2 className="text-[14px] font-semibold">{t("missions.heading", "Mission")}</h2>
        {group && (
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-subtle)]">
            {t("missions.ofGroup", "A mission of")}{" "}
            <Link href={`/groups/${group.slug}`} className="font-medium text-[color:var(--color-brand)] hover:underline">
              {group.name}
            </Link>{" "}
            · {membersText(t, group.memberCount)}
          </p>
        )}
      </div>
      <div className="space-y-2.5 px-4 py-3.5">
        {m.startsAt && (
          <p className="flex items-start gap-2 text-[14px]">
            <span className="mt-0.5 text-[color:var(--color-text-subtle)]">
              <LineIcon name="clock" size={16} />
            </span>
            <span suppressHydrationWarning>{whenText(m.startsAt, m.endsAt)}</span>
          </p>
        )}
        {m.meetingPlace && (
          <p className="flex items-start gap-2 text-[14px]">
            <span className="mt-0.5 text-[color:var(--color-text-subtle)]">
              <LineIcon name="pin" size={16} />
            </span>
            <span className="break-words">{m.meetingPlace}</span>
          </p>
        )}
        <div className="flex items-start gap-2 text-[14px]">
          <span className="mt-0.5 text-[color:var(--color-text-subtle)]">
            <LineIcon name="people" size={16} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="font-medium">{respondersText(t, m.responderCount, m.respondersNeeded)}</span>
            {verified > 0 && (
              <span className="text-[color:var(--color-text-subtle)]">
                {" · "}
                {verified === 1 ? t("missions.oneVerified", "1 verified responder") : t("missions.nVerified", "{count} verified responders", { count: verified })}
              </span>
            )}
            {m.respondersNeeded != null && (
              <span className="mt-1.5 block">
                <Bar value={m.responderCount} max={m.respondersNeeded} />
              </span>
            )}
            {left != null && left > 0 && !ended && (
              <span className="mt-1 block text-[12.5px] text-[color:var(--color-text-subtle)]">
                {left === 1 ? t("missions.oneSpotLeft", "1 spot left") : t("missions.nSpotsLeft", "{count} spots left", { count: left })}
              </span>
            )}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {m.responding ? (
            <>
              <span className="inline-flex min-h-11 items-center gap-1.5 text-[14px] font-medium text-[color:var(--color-brand)]">
                <LineIcon name="check" size={16} />
                {t("missions.youreResponding", "You're responding")}
              </span>
              {!ended && (
                <button type="button" onClick={() => void respond(false)} disabled={busy} className={btnSecondary}>
                  {t("missions.withdraw", "I can't make it")}
                </button>
              )}
            </>
          ) : m.isOrganiser ? (
            <span className="text-[13px] text-[color:var(--color-text-muted)]">{t("missions.youOrganise", "You're organising this mission. You'll be told when someone responds.")}</span>
          ) : m.block && m.block !== "SIGN_IN" ? (
            <span className="text-[13px] text-[color:var(--color-text-muted)]">{blockText[m.block] ?? ""}</span>
          ) : (
            <button type="button" onClick={() => void respond(true)} disabled={busy} className={btnPrimary}>
              {t("missions.respond", "I'll respond")}
            </button>
          )}
        </div>
        {m.verifiedResponder && !m.responding && !m.block && (
          <p className="text-[12.5px] text-[color:var(--color-text-subtle)]">{t("missions.asVerified", "You'll be shown as a verified responder.")}</p>
        )}
        {(error || notice) && (
          <p className={`text-[13px] ${error ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-brand)]"}`} role={error ? "alert" : "status"}>
            {error ?? notice}
          </p>
        )}
      </div>

      {m.responders.length > 0 && (
        <div className="border-t border-[color:var(--color-border-soft)]">
          <h3 className="px-4 pt-3 text-[12px] font-semibold uppercase tracking-wide text-[color:var(--color-text-subtle)]">{t("missions.whosComing", "Who's coming")}</h3>
          <ul className="max-h-[320px] divide-y divide-[color:var(--color-border-soft)] overflow-y-auto">
            {m.responders.map((r) => (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2.5">
                <Avatar name={r.name} url={r.avatar} size={30} />
                <Link href={`/u/${r.id}`} className="min-w-0 flex-1 truncate text-[13.5px] font-medium hover:underline">
                  {r.name}
                </Link>
                {r.verified && (
                  <span className="shrink-0 rounded-full bg-[color:var(--color-brand-soft)] px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide text-[color:var(--color-brand-ink)]">
                    {t("missions.verifiedBadge", "Verified responder")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
