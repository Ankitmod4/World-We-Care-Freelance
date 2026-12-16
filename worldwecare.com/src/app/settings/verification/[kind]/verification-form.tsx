"use client";

/**
 * /settings/verification/[kind] — the member's application for one kind
 * of verification: their answers, their private documents, sending it
 * for review, and what the team said.
 *
 * The questions come from VERIFICATION_CONFIG (verification-kinds.ts) and
 * every word from verificationLabels(), so a new question there shows up
 * here without touching this file. Every API call returns the whole
 * application; it replaces what's on screen.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { CountrySelect, type CountryChoice } from "@/components/ui/country-select";
import { useT } from "@/components/site/locale-context";
import { serverText } from "@/lib/i18n-core";
import {
  KIND_SLUG,
  VERIFICATION_CONFIG,
  type VerificationDocTypeKey,
  type VerificationField,
  type VerificationKindKey,
} from "@/lib/verification-kinds";
import { verificationLabels } from "@/lib/verification-labels";
import type { VerificationApplicationDto } from "@/lib/verifications";
import { StatusPill } from "../status-pill";

type Item = VerificationApplicationDto;

interface Limits {
  maxMB: number;
  mimeTypes: string[];
  maxDocuments: number;
  storageReady: boolean;
}

interface FormState {
  legalName: string;
  dateOfBirth: string;
  countryId: string;
  about: string;
  details: Record<string, unknown>;
}

const card =
  "rounded-2xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface)] p-5 shadow-card";
const selectClass =
  "h-11 w-full rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[14px] text-[color:var(--color-text)] focus:border-[color:var(--color-brand)] focus:outline-none disabled:opacity-50";
const checkClass = "h-4 w-4 shrink-0 accent-[color:var(--color-brand)]";

const when = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });

function fileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formFrom(item: Item): FormState {
  return {
    legalName: item.legalName ?? "",
    dateOfBirth: item.dateOfBirth ?? "",
    countryId: item.countryId ?? "",
    about: item.about ?? "",
    details: { ...(item.details ?? {}) },
  };
}

/** What PUT gets: empty answers left out, numbers as numbers. Also used to tell if there are unsaved changes. */
function payload(kind: VerificationKindKey, form: FormState) {
  const cfg = VERIFICATION_CONFIG[kind];
  const details: Record<string, unknown> = {};
  for (const f of cfg.fields) {
    const v = form.details[f.key];
    if (v === undefined || v === null || v === "" || (Array.isArray(v) && v.length === 0)) continue;
    if (f.type === "number" && typeof v === "string") {
      const n = Number(v.trim());
      details[f.key] = v.trim() !== "" && Number.isFinite(n) ? n : v;
    } else {
      details[f.key] = v;
    }
  }
  return {
    legalName: form.legalName,
    ...(cfg.minAge !== null ? { dateOfBirth: form.dateOfBirth || null } : {}),
    countryId: form.countryId || null,
    about: form.about,
    details,
  };
}

export function VerificationForm({
  kind,
  initialItem,
  limits,
}: {
  kind: VerificationKindKey;
  initialItem: Item;
  limits: Limits;
}) {
  const t = useT();
  const L = verificationLabels(t);
  const cfg = VERIFICATION_CONFIG[kind];
  const isOrg = kind === "ORGANIZATION";
  const slug = KIND_SLUG[kind];

  const [item, setItem] = useState<Item>(initialItem);
  const [form, setForm] = useState<FormState>(() => formFrom(initialItem));
  const [countries, setCountries] = useState<CountryChoice[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [declared, setDeclared] = useState(false);
  const [toast, setToast] = useState<{ tone: "ok" | "bad"; text: string } | null>(null);

  const [docType, setDocType] = useState<VerificationDocTypeKey>(cfg.documentTypes[0]);
  const [docLabel, setDocLabel] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const say = useCallback((tone: "ok" | "bad", text: string) => {
    setToast({ tone, text });
    window.setTimeout(() => setToast(null), 3200);
  }, []);

  useEffect(() => {
    void fetch("/api/public/geo/countries")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { items?: CountryChoice[] } | null) => setCountries(d?.items ?? []))
      .catch(() => {});
  }, []);

  const status = item.status ?? "NONE";
  const canEdit = item.canEdit;
  const dirty = useMemo(
    () => canEdit && JSON.stringify(payload(kind, form)) !== JSON.stringify(payload(kind, formFrom(item))),
    [canEdit, kind, form, item],
  );

  /** One request; the application it returns, or null after showing the error. */
  const call = async (url: string, init: RequestInit): Promise<Item | null> => {
    const res = await fetch(url, init).catch(() => null);
    const d = (await res?.json().catch(() => null)) as { item?: Item; error?: string } | null;
    if (!res?.ok || !d?.item) {
      say("bad", serverText(t, d?.error) || t("common.wentWrong", "Something went wrong."));
      return null;
    }
    return d.item;
  };

  const put = () =>
    call(`/api/user/verifications/${slug}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload(kind, form)),
    });

  const save = async () => {
    setBusy("save");
    const next = await put();
    setBusy(null);
    if (!next) return;
    setItem(next);
    setForm(formFrom(next));
    say("ok", L.common.saved);
  };

  const send = async () => {
    setBusy("submit");
    // Unsaved edits go first; if something is still missing, the
    // server's answer to submit says so and the list below updates.
    if (item.canEdit) {
      const saved = await put();
      if (!saved) return setBusy(null);
      setItem(saved);
      setForm(formFrom(saved));
    }
    const next = await call(`/api/user/verifications/${slug}/submit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ declaration: true }),
    });
    setBusy(null);
    if (!next) return;
    setItem(next);
    setForm(formFrom(next));
    setDeclared(false);
    say("ok", L.common.submitted);
  };

  const withdraw = async () => {
    if (!window.confirm(L.common.withdrawConfirm)) return;
    setBusy("withdraw");
    const next = await call(`/api/user/verifications/${slug}/withdraw`, { method: "POST" });
    setBusy(null);
    if (!next) return;
    setItem(next);
    setForm(formFrom(next));
    say("ok", L.events.WITHDRAWN);
  };

  const upload = async () => {
    if (!file) return;
    if (file.size > limits.maxMB * 1024 * 1024) {
      say("bad", t("verify.tooBig", "That file is bigger than {mb} MB.", { mb: limits.maxMB }));
      return;
    }
    if (limits.mimeTypes.length && !limits.mimeTypes.includes(file.type)) {
      say("bad", L.common.documentsHint(limits.maxMB));
      return;
    }
    const body = new FormData();
    body.append("file", file);
    body.append("type", docType);
    if (docLabel.trim()) body.append("label", docLabel.trim());
    setBusy("upload");
    const next = await call(`/api/user/verifications/${slug}/documents`, { method: "POST", body });
    setBusy(null);
    if (!next) return;
    setItem(next);
    setFile(null);
    setDocLabel("");
    if (fileRef.current) fileRef.current.value = "";
  };

  const removeDoc = async (id: string) => {
    if (!window.confirm(L.common.removeConfirm)) return;
    setBusy(`del:${id}`);
    const next = await call(`/api/user/verifications/documents/${id}`, { method: "DELETE" });
    setBusy(null);
    if (next) setItem(next);
  };

  const openDoc = async (id: string) => {
    // Open the tab now, while the click still counts as the member's
    // own: a window opened after an await is often blocked as a pop-up.
    const win = window.open("", "_blank");
    if (win) win.opener = null;
    setBusy(`open:${id}`);
    const res = await fetch(`/api/user/verifications/documents/${id}/link`, { method: "POST" }).catch(() => null);
    const d = (await res?.json().catch(() => null)) as { url?: string; error?: string } | null;
    setBusy(null);
    if (!res?.ok || !d?.url) {
      win?.close();
      say("bad", serverText(t, d?.error) || t("common.wentWrong", "Something went wrong."));
      return;
    }
    if (win) win.location.href = d.url;
    else window.open(d.url, "_blank", "noopener");
  };

  const setDetail = (key: string, v: unknown) => setForm((f) => ({ ...f, details: { ...f.details, [key]: v } }));

  const legalNameLabel = isOrg ? L.core.legalNameOrganization : L.core.legalName;
  const aboutLabel = isOrg ? L.core.aboutOrganization : L.core.about;
  const showMissing =
    (status === "DRAFT" || status === "NEEDS_INFO" || status === "REJECTED" || (status === "APPROVED" && !!item.update)) &&
    item.missing.length > 0;
  const canSend = declared && canEdit && (item.canSubmit || dirty || status === "REJECTED");
  // Approved: what they change is an update the team reviews; they stay verified.
  const approved = status === "APPROVED";
  const identityLocked = item.identityLocked;
  const events = [...item.events].reverse();
  const uploaded = new Set(item.documents.map((d) => d.type));

  return (
    <div className="space-y-4">
      <header>
        <Link
          href="/settings/verification"
          className="text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
        >
          ← {L.common.title}
        </Link>
        <h1 className="mt-2 text-[27px] font-semibold leading-tight tracking-[-0.025em] sm:text-[30px]">
          {L.kinds[kind].title}
        </h1>
        <p className="mt-1 text-[13.5px] leading-relaxed text-[color:var(--color-text-muted)]">
          {L.kinds[kind].blurb}
        </p>
      </header>

      {/* ── status ── */}
      <section className={card}>
        <div className="flex flex-wrap items-center gap-2">
          <StatusPill status={status} label={L.statuses[status].label} />
          <p className="text-[13px] text-[color:var(--color-text-muted)]">{L.statuses[status].hint}</p>
        </div>
        {item.decisionNote && (status === "NEEDS_INFO" || status === "REJECTED" || status === "SUSPENDED") && (
          <div className="mt-3 rounded-xl border border-[color:var(--color-warning)]/40 bg-[color:var(--color-warning-soft)] px-3.5 py-3">
            <p className="text-[12px] font-semibold text-[color:var(--color-warning-ink)]">
              {L.common.messageFromTeam}
            </p>
            <p className="mt-0.5 whitespace-pre-line text-[13px] leading-relaxed text-[color:var(--color-warning-ink)]">
              {item.decisionNote}
            </p>
          </div>
        )}
        {item.id && (status === "REJECTED" || status === "SUSPENDED") && (
          <Link
            href={`/support/new?kind=APPEAL&targetType=VERIFICATION&targetId=${encodeURIComponent(item.id)}`}
            className="mt-2 inline-block text-[12.5px] font-semibold text-[color:var(--color-brand)] hover:underline"
          >
            {t("support.appealLink", "Appeal this decision")}
          </Link>
        )}
        {status === "SUBMITTED" && (
          <p className="mt-3 text-[12.5px] leading-relaxed text-[color:var(--color-text-subtle)]">
            {L.common.lockedSubmitted}
          </p>
        )}
        {approved && (
          <p className="mt-3 rounded-xl bg-[color:var(--color-surface-muted)] px-3.5 py-3 text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">
            {item.update?.submittedAt
              ? t("verify.updateWaiting", "Your update is waiting for review. You stay verified meanwhile.")
              : item.update
                ? t("verify.updateDraft", "You've started an update. Send it for review when it's ready; you stay verified meanwhile.")
                : t(
                    "verify.updateHow",
                    "Something changed, such as a new qualification or a background check to work with children? Change your answers or add a document, then send the update for review. You stay verified while the team looks at it.",
                  )}
          </p>
        )}
      </section>

      {/* ── answers ── */}
      <section className={card}>
        <h2 className="text-[15.5px] font-semibold leading-tight tracking-[-0.015em]">
          {t("verify.yourAnswers", "Your answers")}
        </h2>
        <div className="mt-4 space-y-4">
          <Field id="vf-legalName" label={legalNameLabel.label} hint={legalNameLabel.hint} required requiredLabel={L.common.required}>
            <Input
              id="vf-legalName"
              value={form.legalName}
              maxLength={120}
              autoComplete="name"
              disabled={!canEdit || identityLocked}
              onChange={(e) => setForm({ ...form, legalName: e.target.value })}
            />
          </Field>

          {cfg.minAge !== null && (
            <Field id="vf-dateOfBirth" label={L.core.dateOfBirth.label} hint={L.core.dateOfBirth.hint} required requiredLabel={L.common.required}>
              <Input
                id="vf-dateOfBirth"
                type="date"
                value={form.dateOfBirth}
                max={new Date().toISOString().slice(0, 10)}
                autoComplete="bday"
                disabled={!canEdit || identityLocked}
                onChange={(e) => setForm({ ...form, dateOfBirth: e.target.value })}
              />
            </Field>
          )}

          <Field id="vf-countryId" label={L.core.countryId.label} hint={L.core.countryId.hint} required requiredLabel={L.common.required}>
            <CountrySelect
              id="vf-countryId"
              value={form.countryId}
              onChange={(id) => setForm({ ...form, countryId: id })}
              countries={countries}
              placeholder={L.common.pickOne}
              disabled={!canEdit || identityLocked}
            />
          </Field>

          <Field id="vf-about" label={aboutLabel.label} hint={aboutLabel.hint} required requiredLabel={L.common.required}>
            <Textarea
              id="vf-about"
              rows={5}
              maxLength={3000}
              value={form.about}
              disabled={!canEdit}
              onChange={(e) => setForm({ ...form, about: e.target.value })}
            />
          </Field>

          {cfg.fields.map((f) => (
            <KindField
              key={f.key}
              field={f}
              value={form.details[f.key]}
              onChange={(v) => setDetail(f.key, v)}
              disabled={!canEdit}
              L={L}
            />
          ))}
        </div>

        {canEdit && (
          <div className="mt-5 flex items-center gap-3">
            <Button variant="secondary" loading={busy === "save"} disabled={!!busy} onClick={() => void save()}>
              {L.common.save}
            </Button>
          </div>
        )}
      </section>

      {/* ── documents ── */}
      <section className={card}>
        <h2 className="text-[15.5px] font-semibold leading-tight tracking-[-0.015em]">{L.common.documents}</h2>
        <p className="mt-1 text-[12.5px] leading-relaxed text-[color:var(--color-text-muted)]">
          {L.common.documentsHint(limits.maxMB)}
        </p>

        {item.requiredDocuments.length > 0 && (
          <ul className="mt-3 space-y-1">
            {(item.requiredDocuments as VerificationDocTypeKey[]).map((d) => (
              <li key={d} className="flex items-center gap-2 text-[13px]">
                <span
                  aria-hidden
                  className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold ${
                    uploaded.has(d)
                      ? "bg-[color:var(--color-success-soft)] text-[color:var(--color-success-ink)]"
                      : "border border-[color:var(--color-border)]"
                  }`}
                >
                  {uploaded.has(d) ? "✓" : ""}
                </span>
                <span>{L.documents[d].label}</span>
                <span className="text-[11px] font-semibold text-[color:var(--color-text-subtle)]">
                  {L.common.required}
                </span>
              </li>
            ))}
          </ul>
        )}

        {item.documents.length > 0 && (
          <div className="mt-4 divide-y divide-[color:var(--color-border-soft)] border-y border-[color:var(--color-border-soft)]">
            {item.documents.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[13.5px] font-medium">
                    {L.documents[d.type as VerificationDocTypeKey]?.label ?? d.type}
                    {d.label && <span className="font-normal text-[color:var(--color-text-muted)]"> · {d.label}</span>}
                    {d.pending && (
                      <span className="ml-2 rounded-full bg-[color:var(--color-warning-soft)] px-2 py-0.5 text-[10.5px] font-medium text-[color:var(--color-warning-ink)]">
                        {t("verify.docInUpdate", "In your update")}
                      </span>
                    )}
                  </p>
                  <p className="truncate text-[12px] text-[color:var(--color-text-subtle)]">
                    {d.originalName} · {fileSize(d.bytes)} · {when(d.createdAt)}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy === `open:${d.id}`}
                  onClick={() => void openDoc(d.id)}
                  className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline disabled:opacity-50"
                >
                  {L.common.open}
                </button>
                {canEdit && (!approved || d.pending) && (
                  <button
                    type="button"
                    disabled={!!busy}
                    onClick={() => void removeDoc(d.id)}
                    className="text-[12.5px] font-medium text-[color:var(--color-danger)] hover:underline disabled:opacity-50"
                  >
                    {L.common.remove}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {canEdit &&
          (limits.storageReady ? (
            <div className="mt-4 space-y-3 rounded-xl border border-[color:var(--color-border-soft)] bg-[color:var(--color-surface-muted)] p-4">
              <Field id="vf-docType" label={L.common.documentType} hint={L.documents[docType].hint}>
                <select
                  id="vf-docType"
                  value={docType}
                  onChange={(e) => setDocType(e.target.value as VerificationDocTypeKey)}
                  className={selectClass}
                >
                  {cfg.documentTypes.map((d) => (
                    <option key={d} value={d}>
                      {L.documents[d].label}
                      {item.requiredDocuments.includes(d) ? ` (${L.common.required})` : ""}
                    </option>
                  ))}
                </select>
              </Field>
              <Field id="vf-docLabel" label={L.common.documentLabel}>
                <Input id="vf-docLabel" value={docLabel} maxLength={120} onChange={(e) => setDocLabel(e.target.value)} />
              </Field>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                className="block w-full text-[13px] text-[color:var(--color-text-muted)] file:mr-3 file:h-8 file:rounded-[10px] file:border file:border-solid file:border-[color:var(--color-border)] file:bg-[color:var(--color-surface)] file:px-3 file:text-[13px] file:font-medium file:text-[color:var(--color-text)]"
              />
              <Button size="sm" loading={busy === "upload"} disabled={!file || !!busy} onClick={() => void upload()}>
                {L.common.upload}
              </Button>
            </div>
          ) : (
            <p className="mt-4 rounded-xl bg-[color:var(--color-warning-soft)] px-3.5 py-3 text-[12.5px] text-[color:var(--color-warning-ink)]">
              {L.common.storageOff}
            </p>
          ))}

        <p className="mt-4 text-[12px] leading-relaxed text-[color:var(--color-text-subtle)]">{L.common.privacy}</p>
      </section>

      {/* ── send / withdraw ── */}
      {(canEdit || item.canWithdraw) && (
        <section className={card}>
          {showMissing && (
            <div className="mb-4">
              <p className="text-[13px] font-medium">{L.common.stillNeeded}</p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-5 text-[13px] text-[color:var(--color-text-muted)]">
                {item.missing.map((m) => (
                  <li key={m}>{L.missingLabel(m, kind)}</li>
                ))}
              </ul>
            </div>
          )}

          {canEdit && (
            <>
              <label className="flex items-start gap-2.5 text-[13px] leading-relaxed">
                <input
                  type="checkbox"
                  checked={declared}
                  onChange={(e) => setDeclared(e.target.checked)}
                  className={`${checkClass} mt-0.5`}
                />
                <span>{L.common.declaration}</span>
              </label>
              <div className="mt-4">
                <Button loading={busy === "submit"} disabled={!canSend || !!busy || (approved && !item.update && !dirty)} onClick={() => void send()}>
                  {approved ? t("verify.sendUpdate", "Send the update for review") : L.common.submit}
                </Button>
              </div>
            </>
          )}

          {item.canWithdraw && (
            <Button variant="secondary" loading={busy === "withdraw"} disabled={!!busy} onClick={() => void withdraw()}>
              {approved ? t("verify.withdrawUpdate", "Take the update back to change it") : L.common.withdraw}
            </Button>
          )}
        </section>
      )}

      {/* ── history ── */}
      {events.length > 0 && (
        <section className={card}>
          <h2 className="text-[15.5px] font-semibold leading-tight tracking-[-0.015em]">{L.common.history}</h2>
          <ol className="mt-2 divide-y divide-[color:var(--color-border-soft)]">
            {events.map((e) => (
              <li key={e.id} className="py-3">
                <p className="text-[13.5px] font-medium">
                  {L.events[e.type as keyof typeof L.events] ?? e.type}
                </p>
                <p className="text-[12px] text-[color:var(--color-text-subtle)]">
                  {e.by === "TEAM" ? L.common.team : L.common.you} · {when(e.createdAt)}
                </p>
                {e.message && (
                  <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">
                    {e.message}
                  </p>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      {toast && <Toast tone={toast.tone}>{toast.text}</Toast>}
    </div>
  );
}

/* ── pieces ───────────────────────────────────────────────────── */

function Field({
  id,
  label,
  hint,
  required,
  requiredLabel,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  requiredLabel?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-center gap-2 text-[12.5px] font-medium">
        {label}
        {required && (
          <span className="text-[11px] font-semibold text-[color:var(--color-text-subtle)]">{requiredLabel}</span>
        )}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-[11.5px] leading-relaxed text-[color:var(--color-text-subtle)]">{hint}</p>}
    </div>
  );
}

function KindField({
  field: f,
  value,
  onChange,
  disabled,
  L,
}: {
  field: VerificationField;
  value: unknown;
  onChange: (v: unknown) => void;
  disabled: boolean;
  L: ReturnType<typeof verificationLabels>;
}) {
  const id = `vf-${f.key}`;
  const words = L.fields[f.key] ?? { label: f.key };
  const str = value === undefined || value === null ? "" : String(value);

  if (f.type === "boolean") {
    return (
      <div>
        <label className="flex items-start gap-2.5 text-[13.5px] font-medium">
          <input
            id={id}
            type="checkbox"
            checked={value === true}
            disabled={disabled}
            onChange={(e) => onChange(e.target.checked)}
            className={`${checkClass} mt-0.5`}
          />
          <span>{words.label}</span>
        </label>
        {words.hint && (
          <p className="mt-1 pl-[26px] text-[11.5px] leading-relaxed text-[color:var(--color-text-subtle)]">{words.hint}</p>
        )}
      </div>
    );
  }

  let control: React.ReactNode;
  switch (f.type) {
    case "textarea":
      control = (
        <Textarea id={id} rows={4} maxLength={f.max} value={str} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      );
      break;
    case "number":
      control = (
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={f.min}
          max={f.max}
          step={1}
          value={str}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
          className="max-w-[160px]"
        />
      );
      break;
    case "select":
      control = (
        <select id={id} value={str} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={selectClass}>
          <option value="">{L.common.pickOne}</option>
          {(f.options ?? []).map((o) => (
            <option key={o} value={o}>
              {L.options[o] ?? o}
            </option>
          ))}
        </select>
      );
      break;
    case "multiselect": {
      const picked = Array.isArray(value) ? (value as string[]) : [];
      control = (
        <div id={id} className="flex flex-wrap gap-1.5">
          {(f.options ?? []).map((o) => {
            const on = picked.includes(o);
            return (
              <label
                key={o}
                className={`inline-flex cursor-pointer items-center gap-2 rounded-full border px-3 py-1.5 text-[13px] transition-colors focus-within:ring-4 focus-within:ring-[color:var(--color-brand-soft)] ${
                  on
                    ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)]"
                    : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)]"
                } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
              >
                <input
                  type="checkbox"
                  checked={on}
                  disabled={disabled}
                  onChange={(e) => onChange(e.target.checked ? [...picked, o] : picked.filter((x) => x !== o))}
                  className="sr-only"
                />
                {L.options[o] ?? o}
              </label>
            );
          })}
        </div>
      );
      break;
    }
    default:
      control = (
        <Input
          id={id}
          type={f.type === "url" ? "url" : "text"}
          inputMode={f.type === "url" ? "url" : undefined}
          placeholder={f.type === "url" ? "https://" : undefined}
          maxLength={f.max}
          value={str}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        />
      );
  }

  return (
    <Field id={id} label={words.label} hint={words.hint} required={f.required} requiredLabel={L.common.required}>
      {control}
    </Field>
  );
}

function Toast({ tone, children }: { tone: "ok" | "bad"; children: React.ReactNode }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 bottom-[calc(1.5rem+var(--bottom-nav-h))] z-40 flex justify-center px-4"
    >
      <span
        className={`rounded-full px-4 py-2.5 text-[13.5px] font-medium shadow-[var(--shadow-elevated)] ${
          tone === "ok"
            ? "bg-[color:var(--color-text)] text-[color:var(--color-surface)]"
            : "bg-[color:var(--color-danger)] text-[color:var(--color-on-danger)]"
        }`}
      >
        {children}
      </span>
    </div>
  );
}
