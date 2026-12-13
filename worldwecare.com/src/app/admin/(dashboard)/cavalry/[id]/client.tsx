"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Img } from "@/components/ui/img";
import { useT } from "@/components/site/locale-context";
import { useCanOpen } from "@/components/admin/admin-access";
import { cn } from "@/lib/utils";
import { AdminSensitiveControl } from "@/components/admin/sensitive-control";
import { SensitiveBadge } from "@/components/site/sensitive-gate";
import {
  HeldPill,
  KindPill,
  Pill,
  ReasonModal,
  ReportCard,
  SectionPill,
  SectionTitle,
  StatusPill,
  UrgencyPill,
  When,
  cavalryAdminLabels,
  placeOf,
  postJson,
  useToast,
  type AidDecision,
  type AidDetail,
  type AidDetailUpdate,
  type AidReportLike,
  type CavalryAdminLabels,
  type PostResult,
  type ReasonRequest,
} from "../shared";

type T = ReturnType<typeof useT>;

const DECISION_VARIANT: Record<AidDecision, "primary" | "secondary" | "danger"> = {
  approve: "primary",
  restore: "primary",
  resolve: "secondary",
  close: "secondary",
  reopen: "secondary",
  remove: "danger",
};

/**
 * One help request (Rescue) or incident report (First Responders),
 * for the moderator.
 *
 * Left: the request, its reports, its updates, its volunteers, the
 * history. Right: the decision, the author, the place and the linked
 * broadcast.
 *
 * Resolve, close and reopen post a "World We Care team" update with
 * the note, if one is given, so everyone following it sees why.
 */
export function CavalryDetailClient({ initial }: { initial: AidDetail }) {
  const t = useT();
  const L = cavalryAdminLabels(t);
  const canOpen = useCanOpen();
  const toast = useToast();
  const [detail, setDetail] = useState(initial);
  const [modal, setModal] = useState<ReasonRequest | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const { item } = detail;
  /*
    The admin detail doesn't carry the warning yet, so it is read from
    the item when present and otherwise learned from the first change.
  */
  const fromItem = item as typeof item & { sensitive?: boolean; sensitiveLocked?: boolean };
  const [sensitive, setSensitive] = useState<{ sensitive: boolean; sensitiveLocked: boolean } | null>(
    typeof fromItem.sensitive === "boolean"
      ? { sensitive: fromItem.sensitive, sensitiveLocked: !!fromItem.sensitiveLocked }
      : null,
  );
  const failed = t("admin.cavalry.req.failed", "That didn't work. Try again.");

  const reload = useCallback(async () => {
    const res = await fetch(`/api/admin/cavalry/requests/${item.id}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) setDetail((await res.json()) as AidDetail);
  }, [item.id]);

  /** A failed write: say why, and when the request changed under us, show it as it is now. */
  const failedWith = async (r: Extract<PostResult<unknown>, { ok: false }>) => {
    if (r.status === 400 || r.status === 409) await reload();
    return r.error;
  };

  /* ── decisions ── */

  const decide = async (decision: AidDecision, reason?: string): Promise<string | null> => {
    const r = await postJson<AidDetail>(
      `/api/admin/cavalry/requests/${item.id}/decision`,
      { decision, ...(reason && { reason }) },
      failed,
    );
    if (!r.ok) return failedWith(r);
    setDetail(r.data);
    toast.push(true, L.decisions[decision].done);
    return null;
  };

  const withReason = (d: AidDecision, req: Omit<ReasonRequest, "submit" | "confirmLabel" | "title">) =>
    setModal({
      ...req,
      title: L.decisions[d].label,
      confirmLabel: L.decisions[d].label,
      submit: async (reason) => {
        const err = await decide(d, reason || undefined);
        if (!err) setModal(null);
        return err;
      },
    });

  const startDecision = (d: AidDecision) => {
    switch (d) {
      case "approve":
      case "restore":
        setBusy(d);
        void decide(d).then((err) => {
          setBusy(null);
          if (err) toast.push(false, err);
        });
        return;
      case "remove":
        withReason(d, {
          intro: t(
            "admin.cavalry.req.removeIntro",
            "It comes down for everyone and its open reports close. The author is told, with your reason.",
          ),
          label: t("admin.cavalry.req.reasonForAuthor", "Reason (the author reads this)"),
          minLength: 5,
          danger: true,
        });
        return;
      default:
        withReason(d, {
          intro:
            d === "resolve"
              ? t("admin.cavalry.req.resolveIntro", "Marks it resolved. The author is told.")
              : d === "close"
                ? t("admin.cavalry.req.closeIntro", "Closes it without it being resolved. The author is told.")
                : t("admin.cavalry.req.reopenIntro", "Opens it again so people can help. The author is told."),
          label: t("admin.cavalry.req.teamNote", "Note, posted as a World We Care team update"),
          minLength: 0,
        });
    }
  };

  /* ── updates ── */

  const removeUpdate = (u: AidDetailUpdate) =>
    setModal({
      title: t("admin.cavalry.req.removeUpdate", "Remove update"),
      intro: t("admin.cavalry.req.removeUpdateIntro", "It disappears from the request. You can put it back later."),
      label: t("admin.cavalry.req.reasonForTeam", "Reason, for the team"),
      minLength: 0,
      confirmLabel: t("admin.cavalry.req.removeUpdateConfirm", "Remove"),
      danger: true,
      submit: async (reason) => {
        const r = await postJson<AidDetail>(
          `/api/admin/cavalry/updates/${u.id}`,
          { action: "remove", ...(reason && { reason }) },
          failed,
        );
        if (!r.ok) return failedWith(r);
        setDetail(r.data);
        setModal(null);
        toast.push(true, t("admin.cavalry.req.updateRemoved", "Update removed."));
        return null;
      },
    });

  const restoreUpdate = async (u: AidDetailUpdate) => {
    setBusy(`restore:${u.id}`);
    const r = await postJson<AidDetail>(`/api/admin/cavalry/updates/${u.id}`, { action: "restore" }, failed);
    setBusy(null);
    if (!r.ok) {
      toast.push(false, await failedWith(r));
      return;
    }
    setDetail(r.data);
    toast.push(true, t("admin.cavalry.req.updateRestored", "Update put back."));
  };

  /* ── reports ── */

  const takeDownFromReport = (rep: AidReportLike) =>
    setModal({
      title: t("admin.cavalry.req.takeDownTitle", "Resolve and take down"),
      intro: t(
        "admin.cavalry.req.takeDownIntro",
        "The request comes down for everyone and every open report on it closes. The author is told, with your reason.",
      ),
      label: t("admin.cavalry.req.reasonForAuthor", "Reason (the author reads this)"),
      minLength: 5,
      confirmLabel: t("admin.cavalry.req.takeDown", "Take down"),
      danger: true,
      submit: async (reason) => {
        const r = await postJson<AidDetail>(`/api/admin/cavalry/reports/${rep.id}`, { action: "takeDown", reason }, failed);
        if (!r.ok) return failedWith(r);
        setDetail(r.data);
        setModal(null);
        toast.push(true, t("admin.cavalry.req.takenDownToast", "Taken down. The author has been told."));
        return null;
      },
    });

  /* ── shaping ── */

  const reports = useMemo(
    () => [...detail.reports].sort((a, b) => Number(b.status === "OPEN") - Number(a.status === "OPEN")),
    [detail.reports],
  );
  const openReportCount = detail.reports.filter((r) => r.status === "OPEN").length;
  const place = placeOf(item);
  const hasPoint = item.lat !== null && item.lng !== null;
  const osm = hasPoint
    ? `https://www.openstreetmap.org/?mlat=${item.lat}&mlon=${item.lng}#map=14/${item.lat}/${item.lng}`
    : null;
  const isIncident = item.section === "FIRST_RESPONDERS";

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="text-[12.5px]">
        <Link href="/admin/cavalry" className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]">
          ← {t("admin.cavalry.req.back", "All requests")}
        </Link>
      </div>

      {/* Header */}
      <header>
        <div className="flex items-center gap-1.5 flex-wrap">
          <SectionPill section={item.section} L={L} />
          <KindPill kind={item.kind} L={L} />
          <UrgencyPill urgency={item.urgency} L={L} />
          <StatusPill status={item.status} L={L} />
          {item.heldReason && <HeldPill reason={item.heldReason} L={L} />}
          {sensitive?.sensitive && <SensitiveBadge />}
          {openReportCount > 0 && (
            <Pill tone="danger">{t("admin.cavalry.req.openReports", "Open reports: {n}", { n: openReportCount })}</Pill>
          )}
        </div>
        <h1 className="mt-2 text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] break-words">{item.title}</h1>
        <p className="mt-1 text-[13.5px] text-[color:var(--color-text-muted)]">
          {item.author.name}
          {place && ` · ${place}`}
        </p>
        <p className="mt-1 text-[11.5px] text-[color:var(--color-text-subtle)]">
          {t("admin.cavalry.req.postedOn", "Posted")} <When iso={item.createdAt} withTime />
          {item.updatedAt !== item.createdAt && (
            <>
              {" · "}
              {t("admin.cavalry.req.updatedOn", "Last changed")} <When iso={item.updatedAt} withTime />
            </>
          )}
          {item.resolvedAt && (
            <>
              {" · "}
              {t("admin.cavalry.req.resolvedOn", "Resolved")} <When iso={item.resolvedAt} withTime />
            </>
          )}
          {item.closedAt && (
            <>
              {" · "}
              {t("admin.cavalry.req.closedOn", "Closed")} <When iso={item.closedAt} withTime />
            </>
          )}
        </p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* Left column */}
        <div className="xl:col-span-2 space-y-4 sm:space-y-6 min-w-0">
          {/* The request */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">{item.body}</p>
              {item.photoUrl && (
                <div className="mt-4">
                  <Img
                    src={item.photoUrl}
                    alt=""
                    className="max-h-96 rounded-[10px] border border-[color:var(--color-border)] object-contain"
                  />
                  <p className="mt-1.5 text-[11.5px] text-[color:var(--color-text-subtle)]">
                    {item.photoConsent
                      ? t("admin.cavalry.req.photoConsent", "The author confirmed everyone in the photo agreed to it being shared.")
                      : t("admin.cavalry.req.photoNoConsent", "The author did not confirm consent for this photo.")}
                  </p>
                </div>
              )}
              {item.removedReason && item.status === "REMOVED" && (
                <div className="mt-4 rounded-[12px] bg-[color:var(--color-danger-soft)] border border-[color:var(--color-danger-soft)] px-3.5 py-3">
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--color-danger-ink)] font-semibold">
                    {t("admin.cavalry.req.reasonGiven", "Reason given to the author")}
                    {item.removedAt && (
                      <span className="font-normal normal-case tracking-normal">
                        {" · "}
                        <When iso={item.removedAt} withTime />
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-[13px] whitespace-pre-wrap break-words">{item.removedReason}</p>
                </div>
              )}
              <dl className="mt-4 pt-3 border-t border-[color:var(--color-border-soft)] flex flex-wrap gap-x-6 gap-y-1 text-[12.5px]">
                <Stat
                  label={
                    isIncident
                      ? t("admin.cavalry.req.respondersWanted", "Responders wanted")
                      : t("admin.cavalry.req.volunteersWanted", "Volunteers wanted")
                  }
                  value={item.volunteersNeeded}
                />
                <Stat label={t("admin.cavalry.req.accepted", "Accepted")} value={item.volunteerCount} />
                <Stat label={t("admin.cavalry.req.updates", "Updates")} value={item.updateCount} />
                <Stat label={t("admin.cavalry.req.openReportsLabel", "Open reports")} value={openReportCount} danger={openReportCount > 0} />
              </dl>
            </CardBody>
          </Card>

          {/* Reports */}
          <section className="space-y-3">
            <SectionTitle>
              {t("admin.cavalry.req.reports", "Reports")}
              {detail.reports.length > 0 && (
                <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">
                  {detail.reports.length}
                </span>
              )}
            </SectionTitle>
            {reports.length === 0 ? (
              <p className="text-[13.5px] text-[color:var(--color-text-subtle)]">
                {t("admin.cavalry.req.noReports", "Nobody has reported this request.")}
              </p>
            ) : (
              reports.map((r) => (
                <ReportCard
                  key={r.id}
                  report={r}
                  L={L}
                  canTakeDown={item.status !== "REMOVED"}
                  onTakeDown={() => takeDownFromReport(r)}
                  onDone={async (res) => {
                    if (res.ok) {
                      setDetail(res.data);
                      toast.push(true, res.message);
                    } else {
                      toast.push(false, res.error);
                      await reload();
                    }
                  }}
                />
              ))
            )}
          </section>

          {/* Updates */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>
                {t("admin.cavalry.req.updates", "Updates")}
                {detail.updates.length > 0 && (
                  <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">
                    {detail.updates.length}
                  </span>
                )}
              </SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t("admin.cavalry.req.updatesHint", "Every update, oldest first, including removed ones (greyed out).")}
              </p>
              {detail.updates.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">{t("admin.cavalry.req.noUpdates", "No updates.")}</p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {detail.updates.map((u) => (
                    <li key={u.id}>
                      <UpdateRow
                        u={u}
                        L={L}
                        t={t}
                        canOpen={canOpen}
                        busy={busy}
                        onRemove={removeUpdate}
                        onRestore={(x) => void restoreUpdate(x)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          {/* Volunteers */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>
                {isIncident ? t("admin.cavalry.req.responders", "Responders") : t("admin.cavalry.req.volunteers", "Volunteers")}
                {detail.volunteers.length > 0 && (
                  <span className="ml-1.5 text-[13px] font-normal text-[color:var(--color-text-muted)] tabular-nums">
                    {detail.volunteers.length}
                  </span>
                )}
              </SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t("admin.cavalry.req.volunteersHint", "Everyone who offered to help, with the message they sent the author.")}
              </p>
              {detail.volunteers.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.cavalry.req.noVolunteers", "Nobody has offered to help yet.")}
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {detail.volunteers.map((v) => (
                    <li
                      key={v.id}
                      className="rounded-[12px] border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] px-3.5 py-3"
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
                        {canOpen(`/admin/users/${v.userId}`) ? (
                          <Link href={`/admin/users/${v.userId}`} className="font-medium hover:underline">
                            {v.name}
                          </Link>
                        ) : (
                          <span className="font-medium">{v.name}</span>
                        )}
                        <Pill tone={v.status === "ACCEPTED" ? "success" : v.status === "OFFERED" ? "brand" : "neutral"} dot>
                          {L.volunteerStatuses[v.status] ?? v.status}
                        </Pill>
                        <span className="text-[color:var(--color-text-subtle)]">
                          <When iso={v.createdAt} withTime />
                        </span>
                      </div>
                      {v.message ? (
                        <p className="mt-1.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words">{v.message}</p>
                      ) : (
                        <p className="mt-1.5 text-[12.5px] text-[color:var(--color-text-subtle)]">
                          {t("admin.cavalry.req.noMessage", "No message.")}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          {/* History */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>{t("admin.cavalry.req.history", "History")}</SectionTitle>
              {detail.history.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.cavalry.req.noHistory", "No moderator has acted on it yet.")}
                </p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {detail.history.map((h) => (
                    <li
                      key={h.id}
                      className="rounded-[12px] border px-3.5 py-3 bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]"
                    >
                      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                        <p className="text-[13.5px] font-medium">
                          {L.history[h.action] ?? h.action}
                          <span className="font-normal text-[color:var(--color-text-muted)]">
                            {" · "}
                            {h.adminName}
                          </span>
                        </p>
                        <span className="text-[11.5px] text-[color:var(--color-text-subtle)] tabular-nums">
                          <When iso={h.createdAt} withTime />
                        </span>
                      </div>
                      {h.reason && (
                        <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)] whitespace-pre-wrap break-words">{h.reason}</p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </CardBody>
          </Card>
        </div>

        {/* Right rail */}
        <div className="xl:col-span-1 space-y-4 sm:space-y-6">
          {/* Decision */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.cavalry.req.decision", "Decision")}</SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {item.status === "PENDING"
                  ? item.heldReason === "WORDS"
                    ? t("admin.cavalry.req.heldWordsHint", "Held because it contains a banned word. Nobody else can see it yet.")
                    : t("admin.cavalry.req.heldHint", "Waiting for review. Nobody else can see it yet.")
                  : L.statuses[item.status]}
              </p>
              {detail.actions.length === 0 ? (
                <p className="mt-3 text-[12.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.cavalry.req.noActions", "Nothing to decide right now.")}
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {detail.actions.map((d) => (
                    <Button
                      key={d}
                      variant={DECISION_VARIANT[d]}
                      size="sm"
                      loading={busy === d}
                      disabled={busy !== null}
                      onClick={() => startDecision(d)}
                    >
                      {L.decisions[d].label}
                    </Button>
                  ))}
                </div>
              )}
              {item.status !== "PENDING" && item.status !== "REMOVED" && (
                <a
                  href={`/cavalry/requests/${item.id}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                >
                  {t("admin.cavalry.req.viewOnSite", "See it on the site")} ↗
                </a>
              )}
            </CardBody>
          </Card>

          {/* Content warning */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.sensitive.title", "Content warning")}</SectionTitle>
              <div className="mt-2">
                <AdminSensitiveControl
                  kind="aid"
                  id={item.id}
                  sensitive={sensitive?.sensitive}
                  locked={sensitive?.sensitiveLocked}
                  onChanged={(r) => {
                    setSensitive(r);
                    toast.push(
                      true,
                      r.sensitive
                        ? t("admin.sensitive.added", "Content warning added. The author has been told.")
                        : t("admin.sensitive.removed", "Content warning removed."),
                    );
                    void reload();
                  }}
                  onError={(m) => toast.push(false, m)}
                />
              </div>
            </CardBody>
          </Card>

          {/* Author */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.cavalry.req.author", "Author")}</SectionTitle>
              <p className="mt-2 text-[14px] font-medium">{item.author.name}</p>
              {!item.author.id && (
                <p className="text-[12.5px] text-[color:var(--color-text-muted)]">
                  {t("admin.cavalry.req.authorGone", "Their account has been deleted.")}
                </p>
              )}
              {item.author.id && canOpen(`/admin/users/${item.author.id}`) && (
                <Link
                  href={`/admin/users/${item.author.id}`}
                  className="mt-2 inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                >
                  {t("admin.cavalry.req.openMember", "Open their member page")} →
                </Link>
              )}
            </CardBody>
          </Card>

          {/* Place */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("admin.cavalry.req.location", "Location")}</SectionTitle>
              <p className="mt-2 text-[13.5px]">{place ?? t("admin.cavalry.req.noPlace", "No city or country given.")}</p>
              {hasPoint ? (
                <>
                  <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)] tabular-nums">
                    {item.lat}, {item.lng}
                    <span className="text-[color:var(--color-text-subtle)]"> {t("admin.cavalry.req.roughly", "(to about 1 km)")}</span>
                  </p>
                  {osm && (
                    <a
                      href={osm}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-2 inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                    >
                      {t("admin.cavalry.req.openMap", "Open in OpenStreetMap")} ↗
                    </a>
                  )}
                </>
              ) : (
                <p className="mt-1 text-[12.5px] text-[color:var(--color-text-subtle)]">
                  {t("admin.cavalry.req.noPoint", "No map point.")}
                </p>
              )}
            </CardBody>
          </Card>

          {/* Linked broadcast */}
          {item.liveStream && (
            <Card>
              <CardBody className="p-5">
                <SectionTitle>{t("admin.cavalry.req.liveStream", "Linked broadcast")}</SectionTitle>
                <p className="mt-2 text-[13.5px] font-medium break-words">{item.liveStream.title}</p>
                <div className="mt-1">
                  <Pill tone={item.liveStream.status === "LIVE" ? "danger" : "neutral"} dot>
                    {item.liveStream.status === "LIVE"
                      ? t("admin.cavalry.req.streamLive", "On air")
                      : item.liveStream.status === "ENDED"
                        ? t("admin.cavalry.req.streamEnded", "Ended")
                        : t("admin.cavalry.req.streamIdle", "Not started")}
                  </Pill>
                </div>
                <a
                  href={`/live/${item.liveStream.slug}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                >
                  {t("admin.cavalry.req.openStream", "Open the broadcast")} ↗
                </a>
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      <ReasonModal request={modal} onClose={() => setModal(null)} />
      {toast.node}
    </div>
  );
}

function Stat({ label, value, danger = false }: { label: string; value: number; danger?: boolean }) {
  return (
    <div className="flex items-baseline gap-1.5">
      <dt className="text-[color:var(--color-text-muted)]">{label}</dt>
      <dd className={cn("font-semibold tabular-nums", danger && "text-[color:var(--color-danger)]")}>{value.toLocaleString()}</dd>
    </div>
  );
}

function UpdateRow({
  u,
  L,
  t,
  canOpen,
  busy,
  onRemove,
  onRestore,
}: {
  u: AidDetailUpdate;
  L: CavalryAdminLabels;
  t: T;
  canOpen: (path: string) => boolean;
  busy: string | null;
  onRemove: (u: AidDetailUpdate) => void;
  onRestore: (u: AidDetailUpdate) => void;
}) {
  const team = u.authorRole === "ADMIN";
  return (
    <div
      className={cn(
        "rounded-[12px] border px-3.5 py-3",
        u.removed
          ? "bg-[color:var(--color-surface-muted)] border-[color:var(--color-border-soft)]"
          : team
            ? "bg-[color:var(--color-brand-soft)] border-[color:var(--color-brand-soft)]"
            : "bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]",
      )}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px]">
        {team ? (
          <span className="font-medium">{L.roles.ADMIN}</span>
        ) : u.authorId && canOpen(`/admin/users/${u.authorId}`) ? (
          <Link href={`/admin/users/${u.authorId}`} className="font-medium hover:underline">
            {u.authorName}
          </Link>
        ) : (
          <span className="font-medium">{u.authorName}</span>
        )}
        {!team && <Pill>{L.roles[u.authorRole] ?? u.authorRole}</Pill>}
        {u.statusChange && (
          <Pill tone="brand">
            {t("admin.cavalry.req.statusTo", "Status: {status}", { status: L.statuses[u.statusChange] })}
          </Pill>
        )}
        <span className="text-[color:var(--color-text-subtle)]">
          <When iso={u.createdAt} withTime />
        </span>
        {u.removed && <Pill>{t("admin.cavalry.req.updateRemovedPill", "Removed")}</Pill>}
      </div>
      {u.body && (
        <p
          className={cn(
            "mt-1.5 text-[13.5px] leading-relaxed whitespace-pre-wrap break-words",
            u.removed && "text-[color:var(--color-text-subtle)] line-through decoration-[color:var(--color-border-strong)]",
          )}
        >
          {u.body}
        </p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {u.removed ? (
          <Button size="sm" variant="secondary" loading={busy === `restore:${u.id}`} disabled={busy !== null} onClick={() => onRestore(u)}>
            {t("admin.cavalry.req.restoreUpdate", "Put back")}
          </Button>
        ) : (
          <Button size="sm" variant="ghost" disabled={busy !== null} onClick={() => onRemove(u)}>
            {t("admin.cavalry.req.removeUpdateConfirm", "Remove")}
          </Button>
        )}
      </div>
    </div>
  );
}
