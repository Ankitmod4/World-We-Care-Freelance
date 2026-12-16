"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Card, CardBody } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useT } from "@/components/site/locale-context";
import { useCanOpen } from "@/components/admin/admin-access";
import { verificationLabels, type VerificationLabels } from "@/lib/verification-labels";
import { VERIFICATION_CONFIG, type VerificationField } from "@/lib/verification-kinds";
import { cn } from "@/lib/utils";
import { Avatar, StatusPill, When, formatBytes, type AdminDetail } from "../shared";

type Decision = AdminDetail["allowedActions"][number];

/** These go to the applicant and must say why. */
const NEEDS_MESSAGE: readonly Decision[] = ["REJECT", "REQUEST_INFO", "SUSPEND", "REJECT_UPDATE"];

const DECISION_VARIANT: Record<Decision, "primary" | "secondary" | "danger"> = {
  APPROVE: "primary",
  REINSTATE: "primary",
  REQUEST_INFO: "secondary",
  REJECT: "danger",
  SUSPEND: "danger",
  APPROVE_UPDATE: "primary",
  REJECT_UPDATE: "danger",
};

/**
 * One verification application, for the reviewer.
 *
 * Left: what they answered, their documents, the history. Right: the
 * decision, the applicant, and the team's internal notes.
 *
 * Documents are never linked directly. "Open" asks the server for a
 * five-minute link, and that request is what writes the audit entry,
 * so every look at someone's ID is on record.
 */
export function VerificationDetailClient({ initial }: { initial: AdminDetail }) {
  const t = useT();
  const L = verificationLabels(t);
  const canOpen = useCanOpen();
  const [detail, setDetail] = useState(initial);
  const [deciding, setDeciding] = useState<Decision | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [savingNote, setSavingNote] = useState(false);
  const [toast, setToast] = useState<{ ok: boolean; message: string } | null>(null);

  const { item, user } = detail;
  const kind = item.kind;
  const status = item.status ?? "SUBMITTED";
  const isOrg = kind === "ORGANIZATION";
  const title =
    (isOrg && typeof item.details.orgName === "string" && item.details.orgName) || item.legalName || user.displayName;

  const pushToast = (ok: boolean, message: string) => {
    setToast({ ok, message });
    setTimeout(() => setToast(null), 3500);
  };

  const post = async (url: string, body: unknown): Promise<{ ok: true; data: AdminDetail } | { ok: false; error: string }> => {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as (AdminDetail & { error?: string }) | undefined;
    if (!res?.ok || !d?.item) return { ok: false, error: d?.error ?? t("verify.admin.failed", "That didn't work. Try again.") };
    return { ok: true, data: d };
  };

  const openDocument = async (docId: string) => {
    setOpening(docId);
    // Open the tab now, while the click still counts as the reader's,
    // or the browser blocks it as a pop-up once the link comes back.
    const tab = window.open("", "_blank");
    const res = await fetch(`/api/admin/verifications/documents/${docId}/link`, { method: "POST" }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { url?: string; error?: string } | undefined;
    setOpening(null);
    if (!res?.ok || !d?.url) {
      tab?.close();
      pushToast(false, d?.error ?? t("verify.admin.openFailed", "Couldn't open the document."));
      return;
    }
    if (tab) {
      tab.opener = null;
      tab.location.href = d.url;
    } else {
      window.open(d.url, "_blank", "noopener");
    }
  };

  const addNote = async () => {
    if (note.trim().length < 2) return;
    setSavingNote(true);
    const r = await post(`/api/admin/verifications/${item.id}/notes`, { note: note.trim() });
    setSavingNote(false);
    if (!r.ok) {
      pushToast(false, r.error);
      return;
    }
    setDetail(r.data);
    setNote("");
    pushToast(true, t("verify.admin.noteSaved", "Note added."));
  };

  const fields = VERIFICATION_CONFIG[kind].fields;
  const history = [...item.events].reverse();
  const missingDocs = item.requiredDocuments.filter((d) => !item.documents.some((doc) => doc.type === d));

  return (
    <div className="p-4 sm:p-6 lg:p-8 space-y-6">
      <div className="text-[12.5px]">
        <Link href="/admin/verifications" className="text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]">
          ← {t("verify.admin.back", "All applications")}
        </Link>
      </div>

      {/* Header */}
      <header>
        <div className="flex items-center gap-2 flex-wrap">
          <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em] break-words">{title}</h1>
          <StatusPill status={status} label={L.statuses[status].label} />
        </div>
        <p className="mt-1 text-[13.5px] text-[color:var(--color-text-muted)]">
          {L.kinds[kind].title}
        </p>
        <p className="mt-1 text-[11.5px] text-[color:var(--color-text-subtle)]">
          {t("verify.admin.sentOn", "Sent")} <When iso={item.submittedAt} withTime />
          {item.decidedAt && (
            <>
              {" · "}
              {t("verify.admin.decidedOn", "Last decision")} <When iso={item.decidedAt} withTime />
            </>
          )}
        </p>
      </header>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4 sm:gap-6">
        {/* Left column */}
        <div className="xl:col-span-2 space-y-4 sm:space-y-6">
          {/* An approved member's update: only what it changes. They stay verified meanwhile. */}
          {item.update && (
            <Card>
              <CardBody className="p-5 sm:p-6">
                <SectionTitle>
                  {item.update.submittedAt
                    ? t("verify.admin.updateWaiting", "Update waiting for review")
                    : t("verify.admin.updateDraft", "Update in progress (not sent yet)")}
                </SectionTitle>
                <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                  {t(
                    "verify.admin.updateHint",
                    "They stay verified while you review this. Approving it replaces the answers below and keeps the new documents (marked New); turning it down discards both.",
                  )}
                </p>
                <dl className="mt-3 divide-y divide-[color:var(--color-border-soft)]">
                  {item.update.about !== null && item.update.about !== item.about && (
                    <Answer label={isOrg ? L.core.aboutOrganization.label : L.core.about.label}>
                      <span className="whitespace-pre-wrap break-words">{item.update.about || "—"}</span>
                    </Answer>
                  )}
                  {item.update.details &&
                    fields
                      .filter((f) => JSON.stringify(item.update?.details?.[f.key] ?? null) !== JSON.stringify(item.details[f.key] ?? null))
                      .map((f) => (
                        <Answer key={f.key} label={L.fields[f.key]?.label ?? f.key}>
                          <FieldValue field={f} value={item.update?.details?.[f.key]} L={L} />
                        </Answer>
                      ))}
                </dl>
              </CardBody>
            </Card>
          )}

          {/* Answers */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>{t("verify.admin.answers", "Answers")}</SectionTitle>
              <dl className="mt-3 divide-y divide-[color:var(--color-border-soft)]">
                <Answer label={isOrg ? t("verify.admin.contactName", "Contact person's legal name") : L.core.legalName.label}>
                  {item.legalName || "—"}
                </Answer>
                {item.dateOfBirth && (
                  <Answer label={L.core.dateOfBirth.label}>
                    {item.dateOfBirth}{" "}
                    <span className="text-[color:var(--color-text-muted)]">
                      ({t("verify.admin.age", "{n} years old", { n: ageFrom(item.dateOfBirth) })})
                    </span>
                  </Answer>
                )}
                <Answer label={L.core.countryId.label}>{item.countryName ?? "—"}</Answer>
                <Answer label={isOrg ? L.core.aboutOrganization.label : L.core.about.label}>
                  <span className="whitespace-pre-wrap break-words">{item.about || "—"}</span>
                </Answer>
                {fields.map((f) => (
                  <Answer key={f.key} label={L.fields[f.key]?.label ?? f.key}>
                    <FieldValue field={f} value={item.details[f.key]} L={L} />
                  </Answer>
                ))}
              </dl>
            </CardBody>
          </Card>

          {/* Documents */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>{L.common.documents}</SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t(
                  "verify.admin.docsAudit",
                  "Each document opens in a new tab through a link that works for 5 minutes. Opening one is recorded in the audit log.",
                )}
              </p>
              {item.documents.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">
                  {t("verify.admin.noDocs", "No documents uploaded.")}
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-[color:var(--color-border-soft)]">
                  {item.documents.map((doc) => (
                    <li key={doc.id} className="py-3 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-2 flex-wrap text-[13.5px] font-medium">
                          {L.documents[doc.type]?.label ?? doc.type}
                          {item.requiredDocuments.includes(doc.type) && (
                            <span className="px-2 py-0.5 rounded-full bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)] text-[10.5px] font-medium">
                              {L.common.required}
                            </span>
                          )}
                          {doc.pending && (
                            <span className="px-2 py-0.5 rounded-full bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)] text-[10.5px] font-medium">
                              {t("verify.admin.docNew", "New, part of the update")}
                            </span>
                          )}
                        </p>
                        {doc.label && <p className="text-[12.5px] text-[color:var(--color-text-muted)] break-words">{doc.label}</p>}
                        <p className="text-[11.5px] text-[color:var(--color-text-subtle)] break-all">
                          {doc.originalName} · {formatBytes(doc.bytes)} · <When iso={doc.createdAt} />
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        size="sm"
                        loading={opening === doc.id}
                        disabled={opening !== null}
                        onClick={() => void openDocument(doc.id)}
                      >
                        {L.common.open}
                      </Button>
                    </li>
                  ))}
                </ul>
              )}
              {missingDocs.length > 0 && (
                <p className="mt-3 text-[12.5px] text-[color:var(--color-warning-ink)]">
                  {t("verify.admin.missingDocs", "Required but not uploaded:")}{" "}
                  {missingDocs.map((d) => L.documents[d as keyof typeof L.documents]?.label ?? d).join(", ")}
                </p>
              )}
            </CardBody>
          </Card>

          {/* History */}
          <Card>
            <CardBody className="p-5 sm:p-6">
              <SectionTitle>{L.common.history}</SectionTitle>
              {history.length === 0 ? (
                <p className="mt-4 text-[13.5px] text-[color:var(--color-text-subtle)]">—</p>
              ) : (
                <ol className="mt-3 space-y-2">
                  {history.map((e) => {
                    const isNote = e.type === "NOTE";
                    return (
                      <li
                        key={e.id}
                        className={cn(
                          "rounded-[12px] border px-3.5 py-3",
                          isNote
                            ? "bg-[color:var(--color-warning-soft)] border-[color:var(--color-warning-soft)]"
                            : "bg-[color:var(--color-surface)] border-[color:var(--color-border-soft)]",
                        )}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                          <p className="text-[13.5px] font-medium">
                            {L.events[e.type as keyof typeof L.events] ?? e.type}
                            <span className="font-normal text-[color:var(--color-text-muted)]">
                              {" · "}
                              {e.by === "TEAM" ? e.adminName ?? L.common.team : user.displayName}
                            </span>
                          </p>
                          <span className="text-[11.5px] text-[color:var(--color-text-subtle)] tabular-nums">
                            <When iso={e.createdAt} withTime />
                          </span>
                        </div>
                        {e.message && (
                          <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)] whitespace-pre-wrap break-words">
                            {e.message}
                          </p>
                        )}
                      </li>
                    );
                  })}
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
              <SectionTitle>{t("verify.admin.decision", "Decision")}</SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">{L.statuses[status].label}</p>
              {detail.allowedActions.length === 0 ? (
                <p className="mt-3 text-[13px] text-[color:var(--color-text-muted)]">
                  {t("verify.admin.noActions", "Nothing to decide right now. It's with the applicant.")}
                </p>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {detail.allowedActions.map((d) => (
                    <Button key={d} variant={DECISION_VARIANT[d]} size="sm" onClick={() => setDeciding(d)}>
                      {L.decisions[d].label}
                    </Button>
                  ))}
                </div>
              )}
              {item.decisionNote && (
                <div className="mt-4 rounded-[12px] bg-[color:var(--color-surface-muted)] border border-[color:var(--color-border-soft)] px-3.5 py-3">
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)] font-semibold">
                    {t("verify.admin.lastMessage", "Last message to the applicant")}
                  </p>
                  <p className="mt-1 text-[13px] whitespace-pre-wrap break-words">{item.decisionNote}</p>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Applicant */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{t("verify.admin.applicant", "Applicant")}</SectionTitle>
              <div className="mt-3 flex items-center gap-3">
                <Avatar user={user} size="lg" />
                <div className="min-w-0">
                  <p className="text-[14px] font-medium truncate">{user.displayName}</p>
                  <p className="text-[12.5px] text-[color:var(--color-text-muted)] truncate">{user.email}</p>
                </div>
              </div>
              <p className="mt-3 text-[12px] text-[color:var(--color-text-subtle)]">
                {t("verify.admin.joined", "Member since")} <When iso={user.joinedAt} />
              </p>
              {(user.isBanned || !user.isActive) && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {user.isBanned && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)] text-[10.5px] font-medium">
                      <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--color-danger)]" />
                      {t("verify.admin.banned", "Banned")}
                    </span>
                  )}
                  {!user.isActive && (
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[color:var(--color-surface-hover)] text-[color:var(--color-text-muted)] text-[10.5px] font-medium">
                      <span className="h-1.5 w-1.5 rounded-full bg-[color:var(--color-text-subtle)]" />
                      {t("verify.admin.deactivated", "Deactivated")}
                    </span>
                  )}
                </div>
              )}
              {canOpen(`/admin/users/${user.id}`) && (
                <Link
                  href={`/admin/users/${user.id}`}
                  className="mt-3 inline-block text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline"
                >
                  {t("verify.admin.openMember", "Open their member page")} →
                </Link>
              )}
              {detail.otherApplications.length > 0 && (
                <div className="mt-4 pt-3 border-t border-[color:var(--color-border-soft)]">
                  <p className="text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)] font-semibold">
                    {t("verify.admin.otherApplications", "Their other applications")}
                  </p>
                  <ul className="mt-2 space-y-1.5">
                    {detail.otherApplications.map((o) => (
                      <li key={o.id}>
                        <Link
                          href={`/admin/verifications/${o.id}`}
                          className="flex items-center justify-between gap-2 text-[13px] hover:text-[color:var(--color-brand)]"
                        >
                          <span className="truncate">{L.kinds[o.kind].title}</span>
                          <StatusPill status={o.status} label={L.statuses[o.status].label} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </CardBody>
          </Card>

          {/* Internal note */}
          <Card>
            <CardBody className="p-5">
              <SectionTitle>{L.events.NOTE}</SectionTitle>
              <p className="mt-1 text-[12.5px] text-[color:var(--color-text-muted)]">
                {t("verify.admin.noteHint", "Only the team sees notes. The applicant never does.")}
              </p>
              <Textarea
                className="mt-3"
                rows={3}
                maxLength={3000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                aria-label={L.events.NOTE}
              />
              <div className="mt-2 flex justify-end">
                <Button size="sm" variant="secondary" loading={savingNote} disabled={note.trim().length < 2} onClick={() => void addNote()}>
                  {t("verify.admin.addNote", "Add note")}
                </Button>
              </div>
            </CardBody>
          </Card>
        </div>
      </div>

      <DecisionModal
        decision={deciding}
        L={L}
        t={t}
        onClose={() => setDeciding(null)}
        onSubmit={async (d, message) => {
          const r = await post(`/api/admin/verifications/${item.id}/decision`, { decision: d, message: message || undefined });
          if (!r.ok) return r.error;
          setDetail(r.data);
          setDeciding(null);
          pushToast(true, t("verify.admin.decisionSaved", "Saved. The applicant has been told."));
          return null;
        }}
      />

      {toast && (
        <div className="fixed bottom-6 right-6 z-40 max-w-sm">
          <div
            className={cn(
              "rounded-[12px] px-4 py-3 shadow-[var(--shadow-elevated)] text-[13.5px]",
              toast.ok
                ? "bg-[color:var(--color-success)] text-[color:var(--color-on-success)]"
                : "bg-[color:var(--color-danger)] text-[color:var(--color-on-danger)]",
            )}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[16px] font-semibold tracking-[-0.01em]">{children}</h2>;
}

function Answer({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="py-2.5 grid grid-cols-1 sm:grid-cols-[12rem_1fr] gap-0.5 sm:gap-4">
      <dt className="text-[10.5px] sm:text-[11px] uppercase tracking-[0.08em] text-[color:var(--color-text-subtle)] font-semibold sm:pt-0.5">
        {label}
      </dt>
      <dd className="text-[13.5px] min-w-0">{children}</dd>
    </div>
  );
}

function FieldValue({ field, value, L }: { field: VerificationField; value: unknown; L: VerificationLabels }) {
  const empty = value === undefined || value === null || value === "" || (Array.isArray(value) && value.length === 0);
  if (field.type === "boolean") return <>{value === true ? L.common.yes : L.common.no}</>;
  if (empty) return <span className="text-[color:var(--color-text-subtle)]">—</span>;
  switch (field.type) {
    case "multiselect":
      return <>{(Array.isArray(value) ? value : [value]).map((v) => L.options[String(v)] ?? String(v)).join(", ")}</>;
    case "select":
      return <>{L.options[String(value)] ?? String(value)}</>;
    case "url": {
      const href = String(value);
      return /^https?:\/\//i.test(href) ? (
        <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="text-[color:var(--color-brand)] hover:underline break-all">
          {href}
        </a>
      ) : (
        <span className="break-all">{href}</span>
      );
    }
    default:
      return <span className="whitespace-pre-wrap break-words">{String(value)}</span>;
  }
}

/** Whole years from a YYYY-MM-DD date of birth. */
function ageFrom(dob: string): number {
  const [y, m, d] = dob.split("-").map(Number);
  const now = new Date();
  let age = now.getUTCFullYear() - y;
  const md = now.getUTCMonth() + 1 - m;
  if (md < 0 || (md === 0 && now.getUTCDate() < d)) age--;
  return age;
}

function DecisionModal({
  decision,
  L,
  t,
  onClose,
  onSubmit,
}: {
  decision: Decision | null;
  L: VerificationLabels;
  t: ReturnType<typeof useT>;
  onClose: () => void;
  /** Resolves to an error to show, or null when done. */
  onSubmit: (d: Decision, message: string) => Promise<string | null>;
}) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!decision) return;
    setMessage("");
    setError(null);
    requestAnimationFrame(() => fieldRef.current?.focus());
  }, [decision]);

  useEffect(() => {
    if (!decision) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [decision, busy, onClose]);

  if (!decision) return null;
  const required = NEEDS_MESSAGE.includes(decision);
  const tooShort = required && message.trim().length < 5;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (tooShort) {
      setError(t("verify.admin.messageRequired", "Write at least 5 characters. The applicant will read it."));
      return;
    }
    setBusy(true);
    setError(null);
    const err = await onSubmit(decision, message.trim());
    setBusy(false);
    if (err) setError(err);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="decision-title"
        className="relative w-full sm:max-w-md bg-[color:var(--color-surface)] rounded-t-2xl sm:rounded-2xl border border-[color:var(--color-border)] shadow-[var(--shadow-elevated)] overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-[color:var(--color-border-soft)] flex items-center justify-between gap-3">
          <h2 id="decision-title" className="text-[16px] font-semibold tracking-[-0.01em]">
            {L.decisions[decision].label}
          </h2>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label={t("verify.admin.close", "Close")}
            className="min-h-11 min-w-11 flex items-center justify-center rounded-[10px] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)] hover:bg-[color:var(--color-surface-hover)] disabled:opacity-50"
          >
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
              <path d="M4 4l8 8M12 4L4 12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        <form onSubmit={submit} className="p-5 space-y-4">
          <label className="block">
            <span className="mb-1.5 block text-[13px] font-medium text-[color:var(--color-text)]">
              {L.decisions[decision].prompt}
            </span>
            <Textarea
              ref={fieldRef}
              rows={5}
              maxLength={3000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              invalid={!!error && tooShort}
            />
          </label>
          {error && (
            <div className="rounded-[10px] bg-[color:var(--color-danger-soft)] border border-[color:var(--color-danger-soft)] text-[color:var(--color-danger)] text-[13px] px-3 py-2">
              {error}
            </div>
          )}
          <div className="flex gap-2 pt-1">
            <Button type="button" variant="secondary" className="flex-1" onClick={onClose} disabled={busy}>
              {t("verify.admin.cancel", "Cancel")}
            </Button>
            <Button
              type="submit"
              variant={DECISION_VARIANT[decision] === "danger" ? "danger" : "primary"}
              className="flex-1"
              loading={busy}
              disabled={tooShort}
            >
              {L.decisions[decision].label}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
