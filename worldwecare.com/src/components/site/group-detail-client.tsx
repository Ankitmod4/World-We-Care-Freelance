"use client";

/**
 * /groups/[slug] — a group's page, matching the app's. The rules are the
 * server's (lib/groups.ts): pending/turned-down groups only for their
 * creator (rule 1), members chat (rule 5), petitions are voted in by two
 * thirds of members (rule 6), one petition a week each (rule 2).
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { SiteShell, type ShellViewer } from "./site-shell";
import { useT } from "./locale-context";
import { ConfirmDialog } from "./confirm-dialog";
import { GroupReport } from "./class-group-report";
import { Img } from "@/components/ui/img";
import type { GroupDetail } from "@/lib/groups";
import {
  Avatar,
  BackLink,
  Bar,
  GroupCover,
  LineIcon,
  RolePill,
  btnPrimary,
  btnSecondary,
  callApi,
  cardClass,
  dayText,
  inputClass,
  membersText,
  respondersText,
  whenText,
} from "./group-parts";

type Vote = GroupDetail["votes"][number];
type Backed = GroupDetail["petitions"][number];
type Mission = GroupDetail["currentMissions"][number];

function Time({ text }: { text: string }) {
  return <span suppressHydrationWarning>{text}</span>;
}

export function GroupDetailClient({
  viewer,
  initial,
  postPetition,
}: {
  viewer: ShellViewer;
  initial: GroupDetail;
  /** `?post=<petition slug>` from "Ask a group" on a petition: open the post panel with it picked. */
  postPetition: string | null;
}) {
  const t = useT();
  const router = useRouter();
  const [g, setG] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [takeOut, setTakeOut] = useState<{ id: string; title: string } | null>(null);
  const [posting, setPosting] = useState(!!postPetition && !!initial.myRole);
  const [copied, setCopied] = useState(false);

  const approved = g.status === "APPROVED";
  const member = !!g.myRole;
  const owner = g.myRole === "OWNER";

  const refresh = useCallback(async () => {
    const r = await callApi<{ group: GroupDetail }>(t, `/api/user/groups/${g.slug}`);
    if (r.ok) setG(r.data.group);
    else if (r.status === 404) router.refresh();
  }, [g.slug, router, t]);

  const say = (text: string) => {
    setNotice(text);
    setTimeout(() => setNotice((n) => (n === text ? null : n)), 4000);
  };

  const setMembership = async (join: boolean) => {
    setBusy(true);
    setError(null);
    const r = await callApi<{ member: boolean; memberCount: number }>(t, `/api/user/groups/${g.slug}/join`, { method: join ? "POST" : "DELETE" });
    setBusy(false);
    setConfirmLeave(false);
    if (!r.ok) return setError(r.error);
    say(join ? t("groups.joinedToast", "You joined {name}", { name: g.name }) : t("groups.leftToast", "You left {name}", { name: g.name }));
    await refresh();
  };

  /** The tally moves at once; the server's answer replaces it. */
  const vote = async (p: Vote, support: boolean) => {
    const before = g;
    setG((x) => ({
      ...x,
      votes: x.votes.map((v) =>
        v.id !== p.id
          ? v
          : {
              ...v,
              myVote: support,
              support: v.support + (support ? 1 : 0) - (v.myVote === true ? 1 : 0),
              against: v.against + (support ? 0 : 1) - (v.myVote === false ? 1 : 0),
            },
      ),
    }));
    const r = await callApi<{ endorsed: boolean }>(t, `/api/user/groups/${g.slug}/petitions/${p.id}/vote`, { method: "POST", body: { support } });
    if (!r.ok) {
      setG(before);
      setError(r.error);
      return;
    }
    if (r.data.endorsed) say(t("groups.nowBacked", "Two thirds reached: the group now supports this petition"));
    await refresh();
  };

  const removePetition = async () => {
    if (!takeOut) return;
    setBusy(true);
    const r = await callApi(t, `/api/user/groups/${g.slug}/petitions/${takeOut.id}`, { method: "DELETE" });
    setBusy(false);
    setTakeOut(null);
    if (!r.ok) return setError(r.error);
    say(t("groups.petitionRemoved", "Taken out of the group"));
    await refresh();
  };

  const share = async () => {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      await nav.share({ title: g.name, text: g.tagline ?? "", url }).catch(() => {});
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* the address bar has it */
    }
  };

  const needed = g.votes[0]?.needed ?? Math.max(1, Math.ceil((g.memberCount * 2) / 3));

  return (
    <SiteShell viewer={viewer}>
      <div className="pb-6">
        <BackLink href="/groups" label={t("groups.all", "All groups")} />

        {g.status === "PENDING" && (
          <div className="mb-3 rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-brand-tint)] px-4 py-3">
            <p className="text-[13.5px] font-semibold">{t("groups.bannerPendingTitle", "In review")}</p>
            <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
              {t("groups.bannerPendingMessage", "Only you can see this for now. Our team will check it, usually within a day, and you'll get a notification when it's live.")}
            </p>
          </div>
        )}
        {g.status === "REJECTED" && (
          <div className="mb-3 rounded-2xl border border-[color:var(--color-danger)]/40 bg-[color:var(--color-surface)] px-4 py-3">
            <p className="text-[13.5px] font-semibold">{t("common.notApproved", "Not approved")}</p>
            <p className="mt-0.5 text-[13px] text-[color:var(--color-text-muted)]">
              {g.rejectionReason ? t("groups.reason", "Reason: {note}", { note: g.rejectionReason }) : t("groups.rejectedNoReason", "Our team didn't approve this group.")}
            </p>
          </div>
        )}

        {/* ── header ───────────────────────────────────────── */}
        <header className={`${cardClass} overflow-hidden`}>
          <div className="aspect-[21/7] w-full overflow-hidden bg-[color:var(--color-surface-muted)]">
            <GroupCover url={g.coverUrl} category={g.category} />
          </div>
          <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              {g.category && (
                <Link href={`/groups?category=${g.category.slug}`} className="text-[12.5px] font-medium text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-brand)]">
                  {g.category.emoji ? `${g.category.emoji} ` : ""}
                  {g.category.name}
                </Link>
              )}
              <RolePill role={g.myRole} />
            </div>
            <h1 className="mt-1 break-words text-[26px] font-semibold leading-tight tracking-[-0.02em] sm:text-[30px]">{g.name}</h1>
            {g.tagline && <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-[color:var(--color-text-muted)]">{g.tagline}</p>}
            <p className="mt-3 text-[12.5px] tabular-nums text-[color:var(--color-text-subtle)]">
              {membersText(t, g.memberCount)}
              {g.creator.name ? ` · ${t("groups.startedBy", "Started by {name}", { name: g.creator.name })}` : ""}
              {" · "}
              <Time text={t("groups.since", "Group since {date}", { date: dayText(g.createdAt) })} />
            </p>

            {approved && (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                {!member ? (
                  <button type="button" onClick={() => void setMembership(true)} disabled={busy} className={btnPrimary}>
                    {t("groups.join", "Join group")}
                  </button>
                ) : owner ? (
                  <span className="inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-medium text-[color:var(--color-text-muted)]">
                    <LineIcon name="check" size={16} />
                    {t("groups.youRunIt", "You run this group")}
                  </span>
                ) : (
                  <>
                    <span className="inline-flex min-h-11 items-center gap-1.5 text-[13.5px] font-medium text-[color:var(--color-text-muted)]">
                      <LineIcon name="check" size={16} />
                      {t("groups.youreIn", "You're a member")}
                    </span>
                    <button type="button" onClick={() => setConfirmLeave(true)} disabled={busy} className={btnSecondary}>
                      {t("groups.leave", "Leave")}
                    </button>
                  </>
                )}
                <button type="button" onClick={() => void share()} className={btnSecondary}>
                  {copied ? t("campaignDetail.copied", "Link copied") : t("groups.shareThis", "Share this group")}
                </button>
              </div>
            )}
            {approved && !member && (
              <p className="mt-2 text-[12.5px] text-[color:var(--color-text-subtle)]">
                {t("groups.joinHint", "Members chat together, start missions and back each other's petitions.")}
              </p>
            )}

            {approved && member && (
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                <Link
                  href={`/campaigns/new?group=${encodeURIComponent(g.slug)}`}
                  className="flex items-center gap-3 rounded-xl border border-[color:var(--color-border-soft)] px-3.5 py-3 hover:border-[color:var(--color-brand)]"
                >
                  <LineIcon name="flag" size={20} />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold">{t("groups.startMission", "Start a mission")}</span>
                    <span className="block text-[12.5px] text-[color:var(--color-text-subtle)]">{t("groups.startMissionAsk", "Call for responders")}</span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setPosting(true)}
                  disabled={!!g.nextPetitionAt}
                  className="flex items-center gap-3 rounded-xl border border-[color:var(--color-border-soft)] px-3.5 py-3 text-left hover:border-[color:var(--color-brand)] disabled:opacity-60 disabled:hover:border-[color:var(--color-border-soft)]"
                >
                  <LineIcon name="plus" size={20} />
                  <span className="min-w-0">
                    <span className="block text-[14px] font-semibold">{t("groups.postPetition", "Post a petition")}</span>
                    <span className="block text-[12.5px] text-[color:var(--color-text-subtle)]">
                      {g.nextPetitionAt ? <Time text={t("groups.nextOn", "Next on {date}", { date: dayText(g.nextPetitionAt) })} /> : t("groups.onePerWeek", "One a week")}
                    </span>
                  </span>
                </button>
              </div>
            )}

            {(error || notice) && (
              <p className={`mt-3 text-[13px] ${error ? "text-[color:var(--color-danger)]" : "text-[color:var(--color-brand)]"}`} role={error ? "alert" : "status"}>
                {error ?? notice}
              </p>
            )}
          </div>
        </header>

        {member && g.chat && <ChatCard chat={g.chat} />}

        {/* ── missions in review (the viewer's own) ───────── */}
        {g.myMissionsInReview.length > 0 && (
          <Section title={t("groups.yourMissions", "Your missions")}>
            <ul className="divide-y divide-[color:var(--color-border-soft)]">
              {g.myMissionsInReview.map((m) => (
                <li key={m.id} className="flex items-start gap-3 px-4 py-3">
                  <span
                    className={`mt-0.5 shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide ${
                      m.status === "PENDING" ? "bg-[color:var(--color-brand)]/12 text-[color:var(--color-brand)]" : "bg-[color:var(--color-danger)]/10 text-[color:var(--color-danger)]"
                    }`}
                  >
                    {m.status === "PENDING" ? t("groups.missionInReview", "In review") : t("common.notApproved", "Not approved")}
                  </span>
                  <span className="min-w-0">
                    <Link href={m.status === "REJECTED" ? `/submissions` : `/campaigns/${m.slug}`} className="block truncate text-[14px] font-medium hover:text-[color:var(--color-brand)]">
                      {m.title}
                    </Link>
                    <span className="block text-[12.5px] text-[color:var(--color-text-subtle)]">
                      {m.status === "PENDING"
                        ? t("groups.missionInReviewHint", "Only you can see it until our team approves it.")
                        : m.reviewNote
                          ? t("groups.reason", "Reason: {note}", { note: m.reviewNote })
                          : t("groups.missionRejectedHint", "Open it to edit and send it again.")}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* ── up for a vote (members) ─────────────────────── */}
        {member && g.votes.length > 0 && (
          <Section
            title={t("groups.upForVote", "Up for a vote")}
            hint={t("groups.upForVoteHint", "The group supports a petition once two thirds of its members vote for it: {needed} of {members}.", { needed, members: g.memberCount })}
          >
            <ul className="divide-y divide-[color:var(--color-border-soft)]">
              {g.votes.map((p) => (
                <li key={p.id} className="px-4 py-3.5">
                  <PetitionLine p={p} />
                  <div className="mt-2.5">
                    <Bar value={p.support} max={p.needed} />
                    <p className="mt-1 text-[12px] tabular-nums text-[color:var(--color-text-subtle)]">
                      {t("groups.supportOfNeeded", "{count} of {needed} supports", { count: p.support, needed: p.needed })}
                      {p.against ? ` · ${t("groups.notNowCount", "{count} not now", { count: p.against })}` : ""}
                    </p>
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      aria-pressed={p.myVote === true}
                      onClick={() => void vote(p, true)}
                      className={p.myVote === true ? btnPrimary : btnSecondary}
                    >
                      {p.myVote === true ? t("groups.supportingShort", "Supporting") : t("groups.support", "Support")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={p.myVote === false}
                      onClick={() => void vote(p, false)}
                      className={`${btnSecondary} ${p.myVote === false ? "border-[color:var(--color-text-muted)] text-[color:var(--color-text)]" : ""}`}
                    >
                      {t("groups.notNow", "Not now")}
                    </button>
                    {p.canRemove && (
                      <button type="button" onClick={() => setTakeOut({ id: p.id, title: p.title })} className="ml-auto min-h-11 text-[12.5px] text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)]">
                        {t("groups.takeOut", "Take it out")}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* ── missions ─────────────────────────────────────── */}
        {approved && (
          <Section title={t("groups.missionsNow", "Missions on now")}>
            {g.currentMissions.length === 0 ? (
              <Empty
                title={t("groups.noMissionTitle", "No mission running")}
                text={member ? t("groups.noMissionMember", "Start one: something to do together, with a call for responders to come and help.") : t("groups.noMissionGuest", "When members start a mission, it shows up here.")}
              />
            ) : (
              <ul className="divide-y divide-[color:var(--color-border-soft)]">
                {g.currentMissions.map((m) => (
                  <MissionRow key={m.id} m={m} />
                ))}
              </ul>
            )}
          </Section>
        )}

        {/* ── petitions the group backs ───────────────────── */}
        {approved && (
          <Section title={t("groups.petitionsHeading", "Petitions the group backs")}>
            {g.petitions.length === 0 ? (
              <Empty
                title={t("groups.noPetitionsTitle", "No petitions yet")}
                text={t("groups.noPetitionsVoteMessage", "Members post petitions here and vote on them. When two thirds of the group supports one, it shows here and on the petition.")}
              />
            ) : (
              <ul className="divide-y divide-[color:var(--color-border-soft)]">
                {g.petitions.map((p) => (
                  <li key={p.id} className="px-4 py-3.5">
                    <PetitionLine p={p} backed />
                    {p.canRemove && (
                      <button type="button" onClick={() => setTakeOut({ id: p.id, title: p.title })} className="mt-1 min-h-9 text-[12.5px] text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)]">
                        {t("groups.takeOut", "Take it out")}
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>
        )}

        {g.pastMissions.length > 0 && (
          <Section title={`${t("groups.pastMissions", "Past missions")} (${g.pastMissionCount})`}>
            <ul className="divide-y divide-[color:var(--color-border-soft)]">
              {g.pastMissions.map((m) => (
                <MissionRow key={m.id} m={m} past />
              ))}
            </ul>
          </Section>
        )}

        {/* ── about and members ───────────────────────────── */}
        <Section title={t("groups.aboutHeading", "About")}>
          <p className="whitespace-pre-wrap break-words px-4 py-3.5 text-[14.5px] leading-relaxed">{g.about}</p>
        </Section>

        <Section
          title={membersText(t, g.memberCount)}
          action={
            approved || owner ? (
              <Link href={`/groups/${g.slug}/members`} className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline">
                {t("groups.seeAll", "See all")}
              </Link>
            ) : null
          }
        >
          <ul className="flex flex-wrap gap-3 px-4 py-3.5">
            {g.memberPreview.map((m) => (
              <li key={m.id}>
                <Link href={`/u/${m.id}`} className="flex items-center gap-2 rounded-full border border-[color:var(--color-border-soft)] py-1 pl-1 pr-3 hover:border-[color:var(--color-brand)]">
                  <Avatar name={m.name} url={m.avatar} size={28} />
                  <span className="max-w-[140px] truncate text-[13px] font-medium">{m.name}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Section>
        {approved && !owner && <GroupReport id={g.id} name={g.name} about={g.about} />}
      </div>

      <ConfirmDialog
        open={confirmLeave}
        title={t("groups.leaveTitle", "Leave {name}?", { name: g.name })}
        message={t("groups.leaveMessage", "You can join again any time.")}
        confirmLabel={t("groups.leave", "Leave")}
        loading={busy}
        onConfirm={() => void setMembership(false)}
        onCancel={() => setConfirmLeave(false)}
      />
      <ConfirmDialog
        open={!!takeOut}
        danger
        title={t("groups.takeOutTitle", "Take this petition out of the group?")}
        message={t("groups.takeOutMessage", "The vote ends and it leaves the group's page. Posting it again isn't possible.")}
        confirmLabel={t("groups.takeOut", "Take it out")}
        loading={busy}
        onConfirm={() => void removePetition()}
        onCancel={() => setTakeOut(null)}
      />
      {posting && member && approved && (
        <PostPetitionDialog
          slug={g.slug}
          preselect={postPetition}
          onClose={() => setPosting(false)}
          onPosted={() => {
            setPosting(false);
            say(t("groups.postedToast", "Posted. Members can vote on it now."));
            if (postPetition) router.replace(`/groups/${g.slug}`);
            void refresh();
          }}
        />
      )}
    </SiteShell>
  );
}

function Section({ title, hint, action, children }: { title: string; hint?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className={`${cardClass} mt-4 overflow-hidden`}>
      <div className="flex items-start gap-3 border-b border-[color:var(--color-border-soft)] px-4 py-3">
        <div className="min-w-0 flex-1">
          <h2 className="text-[14px] font-semibold">{title}</h2>
          {hint && <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-subtle)]">{hint}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

function Empty({ title, text }: { title: string; text: string }) {
  return (
    <div className="px-4 py-6 text-center">
      <p className="text-[14px] font-medium">{title}</p>
      <p className="mx-auto mt-1 max-w-[46ch] text-[13px] text-[color:var(--color-text-muted)]">{text}</p>
    </div>
  );
}

function PetitionLine({ p, backed }: { p: Vote | Backed; backed?: boolean }) {
  const t = useT();
  return (
    <Link href={`/petitions/${p.slug}`} className="group flex gap-3">
      {p.coverUrl ? (
        <Img src={p.coverUrl} alt="" variant="thumb" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
      ) : (
        <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-subtle)]">
          <LineIcon name="flag" size={22} />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-[14.5px] font-semibold leading-snug group-hover:text-[color:var(--color-brand)]">{p.title}</span>
        <span className="mt-0.5 block truncate text-[12.5px] text-[color:var(--color-text-subtle)]">{t("groups.toTarget", "To {target}", { target: p.target })}</span>
        <span className="mt-0.5 block text-[12px] tabular-nums text-[color:var(--color-text-subtle)]">
          {p.goal ? t("groups.signaturesOfGoal", "{count} of {goal} signatures", { count: p.signatureCount.toLocaleString(), goal: p.goal.toLocaleString() }) : t("groups.nSignatures", "{count} signatures", { count: p.signatureCount.toLocaleString() })}
          {!p.open ? ` · ${t("groups.closed", "Closed")}` : ""}
          {" · "}
          {backed && p.endorsedAt ? (
            <span suppressHydrationWarning>{t("groups.backedSince", "Group-backed since {date}", { date: dayText(p.endorsedAt) })}</span>
          ) : (
            t("groups.postedBy", "Posted by {name}", { name: p.sharedBy })
          )}
        </span>
        {p.note && <span className="mt-1 block whitespace-pre-wrap break-words text-[13px] text-[color:var(--color-text-muted)]">“{p.note}”</span>}
      </span>
    </Link>
  );
}

function MissionRow({ m, past }: { m: Mission; past?: boolean }) {
  const t = useT();
  const when = past && m.endsAt ? t("groups.endedOn", "ended {date}", { date: dayText(m.endsAt) }) : whenText(m.startsAt, m.endsAt);
  return (
    <li>
      <Link href={`/campaigns/${m.slug}`} className="group flex gap-3 px-4 py-3.5">
        {m.coverUrl ? (
          <Img src={m.coverUrl} alt="" variant="thumb" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
        ) : (
          <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[color:var(--color-surface-muted)] text-[color:var(--color-text-subtle)]">
            <LineIcon name="flag" size={22} />
          </span>
        )}
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[14.5px] font-semibold leading-snug group-hover:text-[color:var(--color-brand)]">{m.title}</span>
          {when && (
            <span className="mt-0.5 flex items-center gap-1 text-[12.5px] text-[color:var(--color-text-subtle)]">
              <LineIcon name="clock" size={13} />
              <span suppressHydrationWarning>{when}</span>
            </span>
          )}
          {m.meetingPlace && (
            <span className="mt-0.5 flex items-center gap-1 text-[12.5px] text-[color:var(--color-text-subtle)]">
              <LineIcon name="pin" size={13} />
              <span className="truncate">{m.meetingPlace}</span>
            </span>
          )}
          <span className="mt-0.5 block text-[12px] text-[color:var(--color-text-subtle)]">
            {respondersText(t, m.responderCount ?? 0, m.respondersNeeded)}
            {m.startedBy ? ` · ${t("groups.byName", "by {name}", { name: m.startedBy })}` : ""}
          </span>
        </span>
      </Link>
    </li>
  );
}

function ChatCard({ chat }: { chat: NonNullable<GroupDetail["chat"]> }) {
  const t = useT();
  const last = chat.last;
  const line = !last
    ? t("groups.chatEmpty", "No messages yet. Say hello!")
    : last.body
      ? `${last.authorName}: ${last.body}`
      : last.mission
        ? t("groups.chatMissionLive", "{name}'s mission is live", { name: last.authorName })
        : last.vote
          ? t("groups.chatVotePosted", "{name} posted a petition for a vote", { name: last.authorName })
          : `${last.authorName} ${t("groups.chatShared", "shared something")}`;
  return (
    <Link href={`/chatrooms/${chat.slug}`} className={`${cardClass} mt-4 flex items-center gap-3 px-4 py-3.5 hover:border-[color:var(--color-brand)]`}>
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)]">
        <LineIcon name="chat" size={20} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[14px] font-semibold">{t("groups.chatTitle", "Group chat")}</span>
        <span className={`block truncate text-[13px] ${chat.unread ? "text-[color:var(--color-text)]" : "text-[color:var(--color-text-muted)]"}`}>{line}</span>
      </span>
      {chat.unread > 0 && (
        <span
          className="shrink-0 rounded-full bg-[color:var(--color-brand)] px-2 py-0.5 text-[12px] font-bold tabular-nums text-[color:var(--color-on-brand)]"
          aria-label={chat.unread === 1 ? t("groups.oneUnread", "1 unread message") : t("groups.nUnread", "{count} unread messages", { count: chat.unread })}
        >
          {chat.unread > 99 ? "99+" : chat.unread}
        </span>
      )}
    </Link>
  );
}

interface Choice {
  id: string;
  slug: string;
  title: string;
  target: string;
  coverUrl: string | null;
  goal: number | null;
  signatureCount: number;
  mine: boolean;
}

/** Pick a live petition (own first, or search) and add a note: it goes to the members' vote. */
function PostPetitionDialog({ slug, preselect, onClose, onPosted }: { slug: string; preselect: string | null; onClose: () => void; onPosted: () => void }) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const [q, setQ] = useState("");
  const [data, setData] = useState<{ selected: Choice | null; mine: Choice[]; others: Choice[]; nextPetitionAt: string | null } | null>(null);
  const [picked, setPicked] = useState<Choice | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    const id = setTimeout(() => setQ(typed.trim()), 300);
    return () => clearTimeout(id);
  }, [typed]);

  useEffect(() => {
    const n = ++seq.current;
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (preselect) params.set("petition", preselect);
    void callApi<{ selected: Choice | null; mine: Choice[]; others: Choice[]; nextPetitionAt: string | null }>(t, `/api/user/groups/${slug}/petition-choices?${params}`).then((r) => {
      if (n !== seq.current) return;
      if (!r.ok) return setError(r.error);
      setData(r.data);
      if (r.data.selected) setPicked((p) => p ?? r.data.selected);
    });
  }, [q, preselect, slug, t]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async () => {
    if (!picked) return;
    setBusy(true);
    setError(null);
    const r = await callApi(t, `/api/user/groups/${slug}/petitions`, { method: "POST", body: { petitionSlug: picked.slug, note: note.trim() || null } });
    setBusy(false);
    if (!r.ok) return setError(r.error);
    onPosted();
  };

  const row = (c: Choice) => (
    <li key={c.id}>
      <button
        type="button"
        onClick={() => setPicked(c)}
        aria-pressed={picked?.id === c.id}
        className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left ${picked?.id === c.id ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)]" : "border-[color:var(--color-border-soft)] hover:border-[color:var(--color-brand)]"}`}
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[13.5px] font-medium leading-snug">{c.title}</span>
          <span className="block truncate text-[12px] text-[color:var(--color-text-subtle)]">
            {t("groups.toTarget", "To {target}", { target: c.target })} · {c.signatureCount.toLocaleString()}
          </span>
        </span>
        {picked?.id === c.id && <LineIcon name="check" size={18} />}
      </button>
    </li>
  );

  const list = data ? [...(data.selected ? [data.selected] : []), ...data.mine, ...data.others].filter((c, i, all) => all.findIndex((x) => x.id === c.id) === i) : null;

  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/40 p-0 sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label={t("groups.postPetition", "Post a petition")} onClick={onClose}>
      <div className="flex max-h-[92dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl bg-[color:var(--color-surface)] shadow-xl sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="border-b border-[color:var(--color-border-soft)] px-5 py-4">
          <h2 className="text-[17px] font-semibold">{t("groups.postPetition", "Post a petition")}</h2>
          <p className="mt-0.5 text-[12.5px] text-[color:var(--color-text-muted)]">
            {t("groups.postHint", "Members vote on it. The group backs it once two thirds support it. You can post one a week.")}
          </p>
        </div>
        <div className="flex-1 space-y-3 overflow-y-auto px-5 py-4">
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            maxLength={80}
            placeholder={t("groups.searchPetitions", "Search live petitions")}
            className={inputClass}
          />
          {list === null ? (
            <ul className="space-y-2" aria-hidden>
              {[0, 1, 2].map((i) => (
                <li key={i} className="h-14 animate-pulse rounded-xl bg-[color:var(--color-surface-muted)]" />
              ))}
            </ul>
          ) : list.length === 0 ? (
            <p className="py-4 text-center text-[13px] text-[color:var(--color-text-muted)]">{t("groups.noChoices", "No live petitions to post here. Ones already in the group aren't listed.")}</p>
          ) : (
            <ul className="space-y-2">{list.map(row)}</ul>
          )}
          {picked && (
            <label className="block">
              <span className="mb-1 block text-[13px] font-medium">{t("groups.noteLabel", "A note for the members (optional)")}</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={280} rows={3} className={`${inputClass} resize-y`} />
            </label>
          )}
          {error && (
            <p className="text-[13px] text-[color:var(--color-danger)]" role="alert">
              {error}
            </p>
          )}
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[color:var(--color-border-soft)] px-5 py-3">
          <button type="button" onClick={onClose} className={btnSecondary}>
            {t("common.cancel", "Cancel")}
          </button>
          <button type="button" onClick={() => void submit()} disabled={!picked || busy} className={btnPrimary}>
            {busy ? t("groups.posting", "Posting…") : t("groups.postForVote", "Post for a vote")}
          </button>
        </div>
      </div>
    </div>
  );
}
