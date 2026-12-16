"use client";

/**
 * /cavalry/requests: Rescue help requests and First Responders
 * incident reports, with "Mine" and "Volunteering" for a signed-in
 * member.
 *
 * Public, like the hub: somebody deciding whether to help should not
 * meet a login wall first. Filtering, searching and paging all happen
 * in GET /api/user/cavalry/requests; this only keeps the query.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { AidRequestCard } from "@/lib/aid-requests";
import { AID_URGENCIES, INCIDENT_KINDS, RESCUE_KINDS } from "@/lib/aid-kinds";
import { PageHeading } from "./page-heading";
import { useT } from "./locale-context";
import { AID_CARD, AidCard, aidKindLabel, urgencyLabel } from "./aid-parts";

export type AidTab = "RESCUE" | "FIRST_RESPONDERS" | "mine" | "volunteering";
/** Completed = resolved; closed = closed without being resolved (kept apart, PDF 3.1). */
export type AidStatusFilter = "active" | "completed" | "closed";
type StatusFilter = AidStatusFilter;
type Sort = "new" | "urgent";

const PILL_GROUP =
  "inline-flex h-10 items-center rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-1";
const SELECT =
  "h-10 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 text-[12.5px] font-medium text-[color:var(--color-text-muted)] focus:border-[color:var(--color-brand)] focus:outline-none";

function pillClass(on: boolean): string {
  return (
    "h-8 rounded-full px-3 text-[12.5px] font-medium transition-colors " +
    (on
      ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
      : "text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
  );
}

export function AidListClient({
  initialTab,
  initialKind = "",
  initialStatus = "active",
  signedIn,
}: {
  initialTab: AidTab;
  /** From `?kind=` (the section pages' category tiles). */
  initialKind?: string;
  /** From `?status=` ("See all" under completed activities). */
  initialStatus?: AidStatusFilter;
  signedIn: boolean;
}) {
  const t = useT();
  const [tab, setTab] = useState<AidTab>(initialTab);
  const [status, setStatus] = useState<StatusFilter>(initialStatus);
  // "Near me": the browser's position, only ever sent with the list query, never saved.
  const [near, setNear] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateFailed, setLocateFailed] = useState(false);
  const toggleNear = () => {
    if (near) {
      setNear(null);
      return;
    }
    if (!("geolocation" in navigator)) {
      setLocateFailed(true);
      return;
    }
    setLocating(true);
    setLocateFailed(false);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setNear({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocating(false);
      },
      // Saying no is a normal answer; the list works without it.
      () => {
        setLocating(false);
        setLocateFailed(true);
      },
      { timeout: 10_000, maximumAge: 5 * 60_000 },
    );
  };
  const [kind, setKind] = useState(initialKind);
  const [urgency, setUrgency] = useState("");
  // Location-based (PDF 3.1): by country, from the same list as the forms.
  const [countryId, setCountryId] = useState("");
  const [countries, setCountries] = useState<Array<{ id: string; name: string; emojiFlag: string | null }>>([]);
  useEffect(() => {
    void fetch("/api/public/geo/countries")
      .then((r) => (r.ok ? r.json() : { items: [] }))
      .then((d: { items?: Array<{ id: string; name: string; emojiFlag: string | null }> }) => setCountries(d.items ?? []))
      .catch(() => undefined);
  }, []);
  const [sort, setSort] = useState<Sort>("urgent");
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<AidRequestCard[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [moreError, setMoreError] = useState(false);
  // Only the newest request may write to the list (typing fires several).
  const requestId = useRef(0);

  const section = tab === "RESCUE" || tab === "FIRST_RESPONDERS" ? tab : null;
  const kinds = section === "RESCUE" ? RESCUE_KINDS : section === "FIRST_RESPONDERS" ? INCIDENT_KINDS : [];

  useEffect(() => {
    const id = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  // Keep the tab in the address, so "See all" and the back button land on it.
  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set("section", tab);
    if (kind) url.searchParams.set("kind", kind);
    else url.searchParams.delete("kind");
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
  }, [tab, kind]);

  const query = useCallback(
    (next?: string | null) => {
      const p = new URLSearchParams();
      if (section) p.set("section", section);
      if (tab === "mine") p.set("mine", "1");
      if (tab === "volunteering") p.set("volunteering", "1");
      if (tab !== "mine") p.set("status", status);
      if (section && kind) p.set("kind", kind);
      if (urgency) p.set("urgency", urgency);
      if (countryId) p.set("countryId", countryId);
      if (q) p.set("q", q);
      p.set("sort", sort);
      if (near) {
        p.set("lat", near.lat.toFixed(4));
        p.set("lng", near.lng.toFixed(4));
      }
      if (next) p.set("cursor", next);
      return `/api/user/cavalry/requests?${p.toString()}`;
    },
    [section, tab, status, kind, urgency, countryId, q, sort, near],
  );

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    setMoreError(false);
    try {
      const res = await fetch(query(), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: AidRequestCard[]; nextCursor?: string | null };
      if (id !== requestId.current) return;
      setItems(d.items ?? []);
      setCursor(d.nextCursor ?? null);
    } catch {
      if (id === requestId.current) {
        setItems([]);
        setCursor(null);
        setLoadError(true);
      }
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    const id = requestId.current;
    setLoadingMore(true);
    setMoreError(false);
    try {
      const res = await fetch(query(cursor), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: AidRequestCard[]; nextCursor?: string | null };
      if (id !== requestId.current) return;
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...(d.items ?? []).filter((i) => !seen.has(i.id))];
      });
      setCursor(d.nextCursor ?? null);
    } catch {
      setMoreError(true);
    } finally {
      setLoadingMore(false);
    }
  };

  const pickTab = (next: AidTab) => {
    setTab(next);
    setKind("");
  };

  const tabs: { value: AidTab; label: string }[] = [
    { value: "RESCUE", label: t("cavalry.req.tabRescue", "Rescue") },
    { value: "FIRST_RESPONDERS", label: t("cavalry.req.tabResponders", "First Responders") },
    ...(signedIn
      ? [
          { value: "mine" as const, label: t("cavalry.req.tabMine", "Mine") },
          { value: "volunteering" as const, label: t("cavalry.req.tabVolunteering", "Volunteering") },
        ]
      : []),
  ];

  const filtered = !!(kind || urgency || countryId || q || status !== "active" || near);
  const newHref = `/cavalry/requests/new?section=${tab === "FIRST_RESPONDERS" ? "FIRST_RESPONDERS" : "RESCUE"}`;

  return (
    <>
      <nav className="mb-3 text-[13px]">
        <Link href="/cavalry" className="text-[color:var(--color-brand)] hover:underline">
          {t("cavalry.req.backToHub", "← Cavalry")}
        </Link>
      </nav>

      <PageHeading
        title={t("cavalry.req.listTitle", "Help requests and incidents")}
        intro={
          tab === "FIRST_RESPONDERS"
            ? t(
                "cavalry.req.introResponders",
                "Incidents reported by members. Anyone can report one; only verified first responders can respond.",
              )
            : t(
                "cavalry.req.introRescue",
                "People and animals who need a hand. Any member can offer to help where volunteers are wanted.",
              )
        }
        actions={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/cavalry/requests/new?section=RESCUE"
              className={
                "inline-flex h-10 items-center rounded-full px-4 text-[13px] font-semibold transition-colors " +
                (tab === "FIRST_RESPONDERS"
                  ? "border border-[color:var(--color-border)] text-[color:var(--color-text)] hover:border-[color:var(--color-brand)]"
                  : "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)] hover:bg-[color:var(--color-brand-hover)]")
              }
            >
              {t("cavalry.req.askForHelp", "Ask for help")}
            </Link>
            <Link
              href="/cavalry/requests/new?section=FIRST_RESPONDERS"
              className={
                "inline-flex h-10 items-center rounded-full px-4 text-[13px] font-semibold transition-colors " +
                (tab === "FIRST_RESPONDERS"
                  ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)] hover:bg-[color:var(--color-brand-hover)]"
                  : "border border-[color:var(--color-border)] text-[color:var(--color-text)] hover:border-[color:var(--color-brand)]")
              }
            >
              {t("cavalry.req.reportIncident", "Report an incident")}
            </Link>
          </div>
        }
      />

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={t("cavalry.req.tabsLabel", "Which requests")}
        className="mb-3 flex gap-1 overflow-x-auto border-b border-[color:var(--color-border-soft)]"
      >
        {tabs.map((x) => (
          <button
            key={x.value}
            type="button"
            role="tab"
            aria-selected={tab === x.value}
            onClick={() => pickTab(x.value)}
            className={
              "-mb-px shrink-0 border-b-2 px-3.5 py-2.5 text-[13.5px] font-medium transition-colors " +
              (tab === x.value
                ? "border-[color:var(--color-brand)] text-[color:var(--color-text)]"
                : "border-transparent text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
            }
          >
            {x.label}
          </button>
        ))}
      </div>

      {/* Filters */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[180px] flex-1">
          <span className="sr-only">{t("cavalry.req.searchLabel", "Search requests")}</span>
          <svg
            width="15"
            height="15"
            viewBox="0 0 20 20"
            fill="none"
            aria-hidden
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--color-text-subtle)]"
          >
            <circle cx="9" cy="9" r="5.5" stroke="currentColor" strokeWidth="1.5" />
            <path d="M13 13l3.5 3.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={search}
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("cavalry.req.searchPlaceholder", "Search by title, text or city")}
            className="h-10 w-full rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] pl-9 pr-3.5 text-[13.5px] placeholder:text-[color:var(--color-text-subtle)] focus:border-[color:var(--color-brand)] focus:outline-none"
          />
        </label>

        {tab !== "mine" && (
          <div role="group" aria-label={t("cavalry.req.statusLabel", "Status")} className={PILL_GROUP}>
            <button type="button" aria-pressed={status === "active"} onClick={() => setStatus("active")} className={pillClass(status === "active")}>
              {t("cavalry.req.filterActive", "Active")}
            </button>
            <button type="button" aria-pressed={status === "completed"} onClick={() => setStatus("completed")} className={pillClass(status === "completed")}>
              {t("cavalry.req.filterCompleted", "Completed")}
            </button>
            <button type="button" aria-pressed={status === "closed"} onClick={() => setStatus("closed")} className={pillClass(status === "closed")}>
              {t("cavalry.req.filterClosed", "Closed")}
            </button>
          </div>
        )}

        <div role="group" aria-label={t("cavalry.req.sortLabel", "Sort")} className={PILL_GROUP}>
          <button type="button" aria-pressed={!near && sort === "urgent"} onClick={() => { setNear(null); setSort("urgent"); }} className={pillClass(!near && sort === "urgent")}>
            {t("cavalry.req.sortUrgent", "Most urgent")}
          </button>
          <button type="button" aria-pressed={!near && sort === "new"} onClick={() => { setNear(null); setSort("new"); }} className={pillClass(!near && sort === "new")}>
            {t("cavalry.req.sortNew", "Newest")}
          </button>
          <button
            type="button"
            aria-pressed={!!near}
            disabled={locating}
            onClick={toggleNear}
            title={t("cavalry.req.nearHint", "Nearest first, within 100 km. Your position is only used for this list and isn't saved.")}
            className={pillClass(!!near)}
          >
            {locating ? t("cavalry.req.locating", "Finding you…") : t("cavalry.req.nearMe", "Near me")}
          </button>
        </div>
        {locateFailed && !near && (
          <p role="status" className="w-full text-[12.5px] text-[color:var(--color-text-muted)]">
            {t("cavalry.req.nearFailed", "Couldn't get your location. Allow it in your browser, or pick a country instead.")}
          </p>
        )}

        {kinds.length > 0 && (
          <select
            aria-label={t("cavalry.req.kindLabel", "Kind")}
            value={kind}
            onChange={(e) => setKind(e.target.value)}
            className={SELECT}
          >
            <option value="">{t("cavalry.req.anyKind", "Any kind")}</option>
            {kinds.map((k) => {
              const l = aidKindLabel(t, k);
              return (
                <option key={k} value={k}>
                  {l.emoji} {l.label}
                </option>
              );
            })}
          </select>
        )}

        <select
          aria-label={t("cavalry.req.urgencyLabel", "Urgency")}
          value={urgency}
          onChange={(e) => setUrgency(e.target.value)}
          className={SELECT}
        >
          <option value="">{t("cavalry.req.anyUrgency", "Any urgency")}</option>
          {AID_URGENCIES.map((u) => (
            <option key={u} value={u}>
              {urgencyLabel(t, u)}
            </option>
          ))}
        </select>

        {countries.length > 0 && (
          <select
            aria-label={t("cavalry.req.countryLabel", "Country")}
            value={countryId}
            onChange={(e) => setCountryId(e.target.value)}
            className={SELECT}
          >
            <option value="">{t("cavalry.req.anyCountry", "Any country")}</option>
            {countries.map((c) => (
              <option key={c.id} value={c.id}>
                {c.emojiFlag ? `${c.emojiFlag} ` : ""}
                {c.name}
              </option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={`${AID_CARD} animate-pulse p-4`}>
              <div className="mb-3 h-4 w-32 rounded bg-[color:var(--color-surface-muted)]" />
              <div className="mb-1.5 h-3.5 w-full rounded bg-[color:var(--color-surface-muted)]" />
              <div className="h-3.5 w-2/3 rounded bg-[color:var(--color-surface-muted)]" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className={`${AID_CARD} py-14 text-center`}>
          {loadError ? (
            <>
              <p className="text-[15px] font-semibold">{t("cavalry.req.loadFailed", "Couldn't load the requests.")}</p>
              <button
                type="button"
                onClick={() => void load()}
                className="mt-2 text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
              >
                {t("cavalry.req.retry", "Try again")}
              </button>
            </>
          ) : tab === "mine" ? (
            <>
              <p className="text-[15px] font-semibold">{t("cavalry.req.emptyMine", "You haven't posted a request yet")}</p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13px] text-[color:var(--color-text-muted)]">
                {t("cavalry.req.emptyMineBlurb", "Your help requests and incident reports show here, including any waiting for a moderator.")}
              </p>
            </>
          ) : tab === "volunteering" ? (
            <>
              <p className="text-[15px] font-semibold">{t("cavalry.req.emptyVolunteering", "You haven't offered to help yet")}</p>
              <p className="mx-auto mt-1 max-w-[46ch] text-[13px] text-[color:var(--color-text-muted)]">
                {t("cavalry.req.emptyVolunteeringBlurb", "Requests you offer to help with, or respond to, show here.")}
              </p>
            </>
          ) : near ? (
            <p className="text-[15px] font-semibold">{t("cavalry.req.emptyNear", "Nothing within 100 km of you. Only requests that share an approximate location show here.")}</p>
          ) : filtered ? (
            <p className="text-[15px] font-semibold">{t("cavalry.req.emptyFiltered", "Nothing matches these filters.")}</p>
          ) : (
            <>
              <p className="text-[15px] font-semibold">
                {tab === "FIRST_RESPONDERS"
                  ? t("cavalry.req.emptyResponders", "No open incidents right now")
                  : t("cavalry.req.emptyRescue", "No open help requests right now")}
              </p>
              <Link
                href={newHref}
                className="mt-3 inline-flex h-10 items-center rounded-full bg-[color:var(--color-brand)] px-5 text-[13.5px] font-semibold text-[color:var(--color-on-brand)] transition-colors hover:bg-[color:var(--color-brand-hover)]"
              >
                {tab === "FIRST_RESPONDERS"
                  ? t("cavalry.req.reportIncident", "Report an incident")
                  : t("cavalry.req.askForHelp", "Ask for help")}
              </Link>
            </>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {items.map((item) => (
            <AidCard key={item.id} item={item} />
          ))}
        </div>
      )}

      {!loading && items.length > 0 && cursor && (
        <div className="flex flex-col items-center gap-1.5 pt-4">
          <button
            type="button"
            onClick={() => void loadMore()}
            disabled={loadingMore}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-5 text-[13.5px] font-medium transition-colors hover:border-[color:var(--color-brand)] hover:text-[color:var(--color-brand)] disabled:opacity-50"
          >
            {loadingMore ? t("cavalry.req.loading", "Loading…") : t("cavalry.req.loadMore", "Load more")}
          </button>
          {moreError && (
            <p role="alert" className="text-[12.5px] text-[color:var(--color-danger)]">
              {t("cavalry.req.loadMoreFailed", "Couldn't load more. Try again.")}
            </p>
          )}
        </div>
      )}
    </>
  );
}
