"use client";

/**
 * /support: the member's own requests (help, complaints, payment
 * problems and appeals), open ones first, with a dot on any the team
 * has answered since the member last looked.
 *
 * The first list comes from the server; "Refresh" and coming back to
 * the tab read GET /api/user/support/tickets again.
 */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { timeAgo } from "@/lib/time-ago";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import {
  RefChip,
  SUPPORT_CARD,
  SUPPORT_LABEL,
  SupportKindChip,
  SupportStatusPill,
  categoryLabel,
  isActive,
  type SupportTicketSummary,
} from "./support-parts";

export function SupportListClient({ initial }: { initial: SupportTicketSummary[] }) {
  const t = useT();
  const [tickets, setTickets] = useState<SupportTicketSummary[]>(initial);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/user/support/tickets", { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { tickets?: SupportTicketSummary[] };
      setTickets(d.tickets ?? []);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  // Coming back from a request (or another tab) shows its new state.
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") void load();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);

  const active = tickets.filter((x) => isActive(x.status));
  const past = tickets.filter((x) => !isActive(x.status));

  return (
    <>
      <PageHeading
        title={t("support.list.title", "Help & support")}
        intro={t(
          "support.list.intro",
          "Ask the World We Care team for help, make a complaint, sort out a payment or appeal a decision. Replies come here and as a notification.",
        )}
        actions={
          <Link
            href="/support/new"
            className="inline-flex h-10 items-center rounded-full bg-[color:var(--color-brand)] px-4 text-[13px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
          >
            {t("support.list.new", "New request")}
          </Link>
        }
      />

      {failed && (
        <p role="alert" className="mb-3 text-[12.5px] text-[color:var(--color-danger)]">
          {t("support.list.loadFailed", "Couldn't refresh your requests.")}{" "}
          <button type="button" onClick={() => void load()} className="font-medium underline">
            {t("support.list.retry", "Try again")}
          </button>
        </p>
      )}

      {tickets.length === 0 ? (
        <div className={`${SUPPORT_CARD} px-5 py-14 text-center`}>
          <p className="text-[15px] font-semibold">{t("support.list.emptyTitle", "You haven't asked us anything yet")}</p>
          <p className="mx-auto mt-1 max-w-[48ch] text-[13px] text-[color:var(--color-text-muted)]">
            {t(
              "support.list.emptyBlurb",
              "If something isn't right, tell us here. A real person on the team reads every request.",
            )}
          </p>
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/support/new"
              className="inline-flex h-10 items-center rounded-full bg-[color:var(--color-brand)] px-5 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
            >
              {t("support.list.new", "New request")}
            </Link>
            <Link
              href="/help"
              className="inline-flex h-10 items-center rounded-full border border-[color:var(--color-border)] px-5 text-[13.5px] font-medium text-[color:var(--color-text)] transition-colors hover:border-[color:var(--color-brand)]"
            >
              {t("support.list.helpPages", "Read the help pages")}
            </Link>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {active.length > 0 && (
            <section>
              <h2 className={`mb-2 ${SUPPORT_LABEL}`}>{t("support.list.openHeading", "Open")}</h2>
              <ul className="space-y-2">
                {active.map((x) => (
                  <TicketRow key={x.id} ticket={x} />
                ))}
              </ul>
            </section>
          )}
          {past.length > 0 && (
            <section>
              <h2 className={`mb-2 ${SUPPORT_LABEL}`}>{t("support.list.pastHeading", "Resolved or closed")}</h2>
              <ul className="space-y-2">
                {past.map((x) => (
                  <TicketRow key={x.id} ticket={x} />
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}

function TicketRow({ ticket: x }: { ticket: SupportTicketSummary }) {
  const t = useT();
  return (
    <li>
      <Link
        href={`/support/${x.id}`}
        className={`${SUPPORT_CARD} group flex items-start gap-3 p-4 transition-all hover:border-[color:var(--color-border-strong)]`}
      >
        <span className="mt-[7px] flex h-2.5 w-2.5 shrink-0 items-center justify-center">
          {x.unread && (
            <span className="h-2.5 w-2.5 rounded-full bg-[color:var(--color-brand)]">
              <span className="sr-only">{t("support.list.unread", "New reply")}</span>
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <SupportKindChip kind={x.kind} />
            <SupportStatusPill status={x.status} />
            {x.category && (
              <span className="text-[11.5px] text-[color:var(--color-text-subtle)]">{categoryLabel(t, x.category)}</span>
            )}
          </div>
          <p
            className={
              "mt-1.5 break-words text-[14.5px] leading-snug tracking-[-0.01em] group-hover:text-[color:var(--color-brand)] " +
              (x.unread ? "font-semibold" : "font-medium")
            }
          >
            {x.subject}
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[12px] text-[color:var(--color-text-subtle)]">
            <RefChip value={x.ref} />
            <span aria-hidden>·</span>
            <span>
              {x.unread
                ? t("support.list.repliedAgo", "Team replied {when}", { when: timeAgo(t, x.lastMessageAt) })
                : t("support.list.updatedAgo", "Updated {when}", { when: timeAgo(t, x.lastMessageAt) })}
            </span>
          </p>
        </div>
      </Link>
    </li>
  );
}
