"use client";

/**
 * Announcements: write a message, pick who it goes to, see how it will
 * look, confirm, send. The history is underneath.
 *
 * Each audience shows how many members it reaches right now, so the
 * confirm step can say exactly how many people are about to get it.
 * Nothing goes out without that confirm: a notification can't be
 * taken back.
 *
 * LITERAL t() CALLS, so the string extractor can find them.
 */

import { useCallback, useEffect, useState } from "react";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/site/confirm-dialog";
import { useT } from "@/components/site/locale-context";
import { serverText } from "@/lib/i18n-core";
import { cn } from "@/lib/utils";
import { Pill, SectionTitle, When, useToast } from "../confessions/shared";

const AUDIENCES = ["ALL", "TEACHERS", "RESPONDERS", "ORGANIZATIONS", "PARENTS", "STUDENTS"] as const;
type Audience = (typeof AUDIENCES)[number];

interface Announcement {
  id: string;
  title: string;
  body: string;
  actionUrl: string | null;
  audience: Audience;
  sentByName: string;
  recipientCount: number;
  createdAt: string;
}

interface ListResponse {
  items: Announcement[];
  total: number;
  page: number;
  perPage: number;
  audiences: Record<Audience, number>;
}

const TITLE_MAX = 120;
const BODY_MAX = 1000;

type T = ReturnType<typeof useT>;

function audienceLabels(t: T): Record<Audience, { name: string; hint: string }> {
  return {
    ALL: {
      name: t("admin.announce.audAll", "Everyone"),
      hint: t("admin.announce.audAllHint", "Every active member."),
    },
    TEACHERS: {
      name: t("admin.announce.audTeachers", "Teachers"),
      hint: t("admin.announce.audTeachersHint", "Members verified as teachers."),
    },
    RESPONDERS: {
      name: t("admin.announce.audResponders", "First responders"),
      hint: t("admin.announce.audRespondersHint", "Members verified as first responders."),
    },
    ORGANIZATIONS: {
      name: t("admin.announce.audOrganizations", "Organisations"),
      hint: t("admin.announce.audOrganizationsHint", "Verified rescue organisations."),
    },
    PARENTS: {
      name: t("admin.announce.audParents", "Parents"),
      hint: t("admin.announce.audParentsHint", "Members who have added a child."),
    },
    STUDENTS: {
      name: t("admin.announce.audStudents", "Students"),
      hint: t("admin.announce.audStudentsHint", "Members enrolled in a course right now."),
    },
  };
}

/** "/path" on the site, or an https link: what the server accepts. */
function linkProblem(t: T, raw: string): string | null {
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith("/") && !s.startsWith("//")) return null;
  try {
    if (new URL(s).protocol === "https:") return null;
  } catch {
    /* fall through */
  }
  return t("admin.announce.linkInvalid", "Use a page on the site (starting with /) or an https link.");
}

export function AnnouncementsClient() {
  const t = useT();
  const AUD = audienceLabels(t);
  const toast = useToast();

  const [data, setData] = useState<ListResponse | null>(null);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [link, setLink] = useState("");
  const [audience, setAudience] = useState<Audience | null>(null);
  const [tried, setTried] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [sending, setSending] = useState(false);

  const load = useCallback(async (p: number) => {
    setFailed(false);
    const res = await fetch(`/api/admin/announcements?page=${p}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setFailed(true);
      return;
    }
    setData((await res.json()) as ListResponse);
  }, []);

  useEffect(() => {
    void load(page);
  }, [load, page]);

  const titleLen = title.trim().length;
  const bodyLen = body.trim().length;
  const titleErr =
    titleLen < 3 || titleLen > TITLE_MAX ? t("admin.announce.titleInvalid", "The title needs 3 to 120 characters.") : null;
  const bodyErr =
    bodyLen < 3 || bodyLen > BODY_MAX ? t("admin.announce.bodyInvalid", "The message needs 3 to 1000 characters.") : null;
  const linkErr = linkProblem(t, link);
  const audienceErr = audience ? null : t("admin.announce.audienceMissing", "Choose who it goes to.");
  const reach = audience && data ? data.audiences[audience] : null;
  const emptyAudience = reach === 0;

  const review = (e: React.FormEvent) => {
    e.preventDefault();
    setTried(true);
    setError(null);
    if (titleErr || bodyErr || linkErr || audienceErr || emptyAudience || !data) return;
    setConfirming(true);
  };

  const send = async () => {
    if (!audience) return;
    setSending(true);
    const res = await fetch("/api/admin/announcements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: title.trim(), body: body.trim(), audience, actionUrl: link.trim() || null }),
    }).catch(() => null);
    setSending(false);
    setConfirming(false);
    if (!res?.ok) {
      const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
      setError(serverText(t, d?.error) || t("admin.announce.sendFailed", "Couldn't send it. Try again."));
      return;
    }
    const d = (await res.json().catch(() => ({}))) as { recipients?: number };
    toast.push(
      true,
      t("admin.announce.sentToast", "Sent to {count} members.", { count: (d.recipients ?? 0).toLocaleString() }),
    );
    setTitle("");
    setBody("");
    setLink("");
    setAudience(null);
    setTried(false);
    if (page === 1) void load(1);
    else setPage(1);
  };

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.perPage)) : 1;

  return (
    <div className="space-y-6 max-w-5xl">
      <header>
        <h1 className="text-[22px] sm:text-[26px] font-semibold tracking-[-0.02em]">
          {t("admin.announce.title", "Announcements")}
        </h1>
        <p className="mt-1 text-[14px] text-[color:var(--color-text-muted)] max-w-2xl">
          {t(
            "admin.announce.introEmail",
            "Send a message from the team to a group of members. It lands in their notifications list, as a push, and by email for members who allow announcement emails (sent a few at a time, so a large audience takes a while). Members who switched off announcements still see it in the list. Every announcement is kept below and in the audit log.",
          )}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Compose */}
        <Card>
          <CardBody className="p-5">
            <form onSubmit={review} className="space-y-4" noValidate>
              <Field
                id="ann-title"
                label={t("admin.announce.fieldTitle", "Title")}
                count={`${titleLen}/${TITLE_MAX}`}
                error={tried ? titleErr : null}
              >
                <Input
                  id="ann-title"
                  value={title}
                  maxLength={TITLE_MAX + 20}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("admin.announce.titlePlaceholder", "e.g. New courses this month")}
                  invalid={tried && !!titleErr}
                />
              </Field>

              <Field
                id="ann-body"
                label={t("admin.announce.fieldBody", "Message")}
                count={`${bodyLen}/${BODY_MAX}`}
                error={tried ? bodyErr : null}
              >
                <Textarea
                  id="ann-body"
                  rows={5}
                  value={body}
                  maxLength={BODY_MAX + 50}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder={t("admin.announce.bodyPlaceholder", "What members need to know, in a few sentences.")}
                  invalid={tried && !!bodyErr}
                />
              </Field>

              <Field
                id="ann-link"
                label={t("admin.announce.fieldLink", "Link (optional)")}
                hint={t(
                  "admin.announce.linkHint",
                  "Where tapping the notification takes them: a page on the site like /education, or an https:// link.",
                )}
                error={link.trim() ? linkErr : null}
              >
                <Input
                  id="ann-link"
                  value={link}
                  maxLength={300}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="/education"
                  invalid={!!link.trim() && !!linkErr}
                />
              </Field>

              <fieldset>
                <legend className="mb-1.5 block text-[12px] font-medium text-[color:var(--color-text-muted)]">
                  {t("admin.announce.fieldAudience", "Who it goes to")}
                </legend>
                <div className="grid gap-2 sm:grid-cols-2" role="radiogroup">
                  {AUDIENCES.map((a) => {
                    const n = data?.audiences[a];
                    const active = audience === a;
                    return (
                      <button
                        key={a}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setAudience(a)}
                        className={cn(
                          "rounded-[12px] border px-3 py-2.5 text-left transition-colors",
                          active
                            ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] ring-2 ring-[color:var(--color-brand-soft)]"
                            : "border-[color:var(--color-border)] hover:bg-[color:var(--color-surface-hover)]",
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="text-[13.5px] font-medium">
                            {n === undefined
                              ? AUD[a].name
                              : t("admin.announce.audWithCount", "{name} ({count})", {
                                  name: AUD[a].name,
                                  count: n.toLocaleString(),
                                })}
                          </span>
                          <span
                            aria-hidden
                            className={cn(
                              "h-3.5 w-3.5 shrink-0 rounded-full border",
                              active
                                ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand)] shadow-[inset_0_0_0_2.5px_var(--color-surface)]"
                                : "border-[color:var(--color-border-strong)]",
                            )}
                          />
                        </span>
                        <span className="mt-0.5 block text-[11.5px] text-[color:var(--color-text-subtle)]">
                          {AUD[a].hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {tried && audienceErr && (
                  <p className="mt-1.5 text-[12px] text-[color:var(--color-danger)]">{audienceErr}</p>
                )}
                {emptyAudience && (
                  <p className="mt-1.5 text-[12px] text-[color:var(--color-warning)]">
                    {t("admin.announce.audienceEmpty", "Nobody is in this group right now, so there is no one to send it to.")}
                  </p>
                )}
              </fieldset>

              {error && (
                <p className="rounded-[10px] border border-[color:var(--color-danger)]/30 bg-[color:var(--color-danger)]/8 px-3 py-2 text-[12.5px] text-[color:var(--color-danger)]">
                  {error}
                </p>
              )}

              <div className="flex items-center gap-3 pt-1">
                <Button type="submit" disabled={!data || emptyAudience}>
                  {t("admin.announce.review", "Review and send")}
                </Button>
                {reach !== null && reach > 0 && (
                  <span className="text-[12.5px] text-[color:var(--color-text-muted)]">
                    {t("admin.announce.reaches", "Reaches {count} members", { count: reach.toLocaleString() })}
                  </span>
                )}
              </div>
            </form>
          </CardBody>
        </Card>

        {/* Preview */}
        <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
          <SectionTitle>{t("admin.announce.preview", "Preview")}</SectionTitle>
          <Preview title={title.trim()} body={body.trim()} hasLink={!!link.trim() && !linkErr} />
        </div>
      </div>

      {/* History */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <SectionTitle>{t("admin.announce.history", "Sent before")}</SectionTitle>
          {data && (
            <span className="text-[12px] tabular-nums text-[color:var(--color-text-subtle)]">
              {data.total.toLocaleString()}
            </span>
          )}
        </div>
        {failed ? (
          <Card>
            <CardBody className="p-5 text-[13px] text-[color:var(--color-text-muted)]">
              {t("admin.announce.loadFailed", "Couldn't load the announcements.")}{" "}
              <button type="button" className="font-medium text-[color:var(--color-brand)] hover:underline" onClick={() => void load(page)}>
                {t("admin.announce.retry", "Try again")}
              </button>
            </CardBody>
          </Card>
        ) : data === null ? (
          <p className="text-[13px] text-[color:var(--color-text-subtle)]">{t("common.loading", "Loading…")}</p>
        ) : data.items.length === 0 ? (
          <Card>
            <CardBody className="p-6 text-center text-[13px] text-[color:var(--color-text-muted)]">
              {t("admin.announce.none", "No announcements yet.")}
            </CardBody>
          </Card>
        ) : (
          <Card className="overflow-hidden">
            <ul className="divide-y divide-[color:var(--color-border-soft)]">
              {data.items.map((a) => (
                <li key={a.id} className="px-5 py-4">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <p className="min-w-0 text-[14px] font-semibold tracking-[-0.01em]">{a.title}</p>
                    <span className="shrink-0 text-[12px] text-[color:var(--color-text-subtle)]">
                      <When iso={a.createdAt} withTime />
                    </span>
                  </div>
                  <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-[color:var(--color-text-muted)] line-clamp-3">
                    {a.body}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--color-text-subtle)]">
                    <Pill tone="brand">{AUD[a.audience]?.name ?? a.audience}</Pill>
                    <span>
                      {t("admin.announce.recipients", "{count} members", { count: a.recipientCount.toLocaleString() })}
                    </span>
                    <span aria-hidden>·</span>
                    <span>{t("admin.announce.sentBy", "by {name}", { name: a.sentByName })}</span>
                    {a.actionUrl && (
                      <>
                        <span aria-hidden>·</span>
                        <a
                          href={a.actionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="max-w-[240px] truncate text-[color:var(--color-brand)] hover:underline"
                        >
                          {a.actionUrl}
                        </a>
                      </>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        )}
        {data && totalPages > 1 && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-[12.5px] text-[color:var(--color-text-subtle)]">
              {t("admin.announce.pageOf", "Page {page} of {pages}", { page: data.page, pages: totalPages })}
            </span>
            <div className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                {t("admin.announce.newer", "Newer")}
              </Button>
              <Button size="sm" variant="secondary" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)}>
                {t("admin.announce.older", "Older")}
              </Button>
            </div>
          </div>
        )}
      </section>

      {confirming && audience && reach !== null && (
        <ConfirmDialog
          title={t("admin.announce.confirmTitle", "Send to {count} members?", { count: reach.toLocaleString() })}
          message={t(
            "admin.announce.confirmBodyEmail",
            "“{title}” goes to {audience} as a notification, a push and, for members who allow it, an email. It can't be taken back once it's sent.",
            { title: title.trim(), audience: AUD[audience].name },
          )}
          confirmLabel={t("admin.announce.send", "Send")}
          cancelLabel={t("common.cancel", "Cancel")}
          danger={false}
          loading={sending}
          onConfirm={() => void send()}
          onCancel={() => setConfirming(false)}
        />
      )}

      {toast.node}
    </div>
  );
}

function Field({
  id,
  label,
  count,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  count?: string;
  hint?: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="block text-[12px] font-medium text-[color:var(--color-text-muted)]">
          {label}
        </label>
        {count && <span className="text-[11px] tabular-nums text-[color:var(--color-text-subtle)]">{count}</span>}
      </div>
      {children}
      {error ? (
        <p className="mt-1.5 text-[12px] text-[color:var(--color-danger)]">{error}</p>
      ) : hint ? (
        <p className="mt-1.5 text-[11.5px] leading-relaxed text-[color:var(--color-text-subtle)]">{hint}</p>
      ) : null}
    </div>
  );
}

/** The notification as it shows in the member's list, and as a push on their phone. */
function Preview({ title, body, hasLink }: { title: string; body: string; hasLink: boolean }) {
  const t = useT();
  const shownTitle = title || t("admin.announce.previewTitle", "Your title");
  const shownBody = body || t("admin.announce.previewBody", "Your message appears here.");
  return (
    <div className="space-y-3">
      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
          {t("admin.announce.previewList", "In their notifications")}
        </p>
        <div className="flex items-start gap-3 overflow-hidden rounded-[16px] border border-[color:var(--color-border)] bg-[color:var(--color-brand-tint)] px-4 py-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[color:var(--color-surface-muted)] text-[16px]">
            📣
          </span>
          <div className="min-w-0 flex-1">
            <p className={cn("text-[13.5px] font-semibold tracking-[-0.01em] break-words", !title && "opacity-50")}>
              {shownTitle}
            </p>
            <p className={cn("whitespace-pre-line break-words text-[12.5px] text-[color:var(--color-text-muted)]", !body && "opacity-50")}>
              {shownBody}
            </p>
            <p className="mt-0.5 text-[11px] text-[color:var(--color-text-subtle)]">
              {t("admin.announce.previewNow", "just now")}
            </p>
          </div>
          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[color:var(--color-brand)]" />
        </div>
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--color-text-subtle)]">
          {t("admin.announce.previewPush", "As a push on their phone")}
        </p>
        <div className="rounded-[18px] border border-[color:var(--color-border)] bg-[color:var(--color-surface-muted)] px-3.5 py-3 shadow-[var(--shadow-elevated)]">
          <div className="flex items-center gap-2 text-[11px] text-[color:var(--color-text-subtle)]">
            <span className="flex h-4 w-4 items-center justify-center rounded-[4px] bg-[color:var(--color-brand)] text-[9px] font-bold text-[color:var(--color-on-brand)]">
              W
            </span>
            <span className="font-medium uppercase tracking-[0.04em]">World We Care</span>
            <span className="ml-auto">{t("admin.announce.previewNowShort", "now")}</span>
          </div>
          <p className={cn("mt-1.5 text-[13.5px] font-semibold leading-snug break-words", !title && "opacity-50")}>
            {shownTitle}
          </p>
          <p className={cn("mt-0.5 text-[12.5px] leading-snug text-[color:var(--color-text-muted)] line-clamp-3", !body && "opacity-50")}>
            {shownBody}
          </p>
        </div>
      </div>

      <p className="text-[11.5px] leading-relaxed text-[color:var(--color-text-subtle)]">
        {hasLink
          ? t("admin.announce.previewTapLink", "Tapping it opens your link. The whole message shows on their notifications page.")
          : t("admin.announce.previewTapNoLink", "With no link, tapping it only marks it read. The whole message shows on their notifications page.")}
      </p>
    </div>
  );
}
