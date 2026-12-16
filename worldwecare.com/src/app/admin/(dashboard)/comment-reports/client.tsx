"use client";

/** Every report that isn't about a feed post or a place. */

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Card, CardBody } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { CommentReportRow, ReportKind } from "@/lib/comment-reports";
import { cn } from "@/lib/utils";
import { useSearchParams } from "next/navigation";
import { useCan } from "@/components/admin/admin-access";

const KINDS: Record<ReportKind, string> = {
  MEMBER: "Member",
  DIRECT_MESSAGE: "Private message",
  CHAT_MESSAGE: "Chat message",
  ARTICLE_COMMENT: "Article comment",
  CLIP_COMMENT: "Library comment",
  GRATITUDE_COMMENT: "Gratitude comment",
  GRATITUDE_POST: "Gratitude post",
  EVENT: "Event",
  PETITION: "Petition",
  CAMPAIGN: "Campaign",
  TOWN_HERO: "Town hero",
  LIVE_STREAM: "Live stream",
  LIVE_COMMENT: "Live chat comment",
  CLASS_MESSAGE: "Class chat message",
  GROUP: "Group",
};

const STATUSES = ["OPEN", "RESOLVED", "DISMISSED"] as const;
type Status = (typeof STATUSES)[number];
const words = (s: string) => s.charAt(0) + s.slice(1).toLowerCase().replace(/_/g, " ");

interface Page {
  items: CommentReportRow[];
  total: number;
  totalPages: number;
  counts: Record<Status, number>;
}

/** What the Live, Rescue and First Responders teams may open here. */
const LIVE_KINDS: ReportKind[] = ["LIVE_STREAM", "LIVE_COMMENT"];

/** The heading for an admin who sees only their own team's kinds. */
function teamTitle(live: boolean, education: boolean, groups: boolean): string {
  const parts = [live && "broadcasts", education && "class chat", groups && "groups"].filter(Boolean) as string[];
  if (parts.length === 1 && live) return "Reported broadcasts";
  if (!parts.length) return "Reports";
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}` : parts[0];
  return `Reported ${list}`;
}

export function OtherReportsClient() {
  // Without the community team's permission, only their own team's kinds
  // (the server's reportKindsFor): broadcasts, class chat, groups.
  const everything = useCan("community.posts");
  const live = [useCan("live.moderate"), useCan("rescue.manage"), useCan("responders.manage")].some(Boolean);
  const education = useCan("education.manage");
  const groups = useCan("community.groups");
  const kinds = (Object.keys(KINDS) as ReportKind[]).filter(
    (k) => everything || (live && LIVE_KINDS.includes(k)) || (education && k === "CLASS_MESSAGE") || (groups && k === "GROUP"),
  );
  const wanted = useSearchParams().get("kind") ?? "";
  const [status, setStatus] = useState<Status>("OPEN");
  const [kind, setKind] = useState(kinds.includes(wanted as ReportKind) ? wanted : "");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ status, page: String(page), perPage: "25", ...(kind && { kind }) });
    const res = await fetch(`/api/admin/comment-reports?${params}`, { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return setError("Couldn't load the reports.");
    setError(null);
    setData((await res.json()) as Page);
  }, [status, kind, page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em]">{everything ? "Other reports" : teamTitle(live, education, groups)}</h1>
        {everything ? (
          <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">
            Members, messages, comments, events and the rest. Feed posts have{" "}
            <Link href="/admin/posts/reports" className="text-[color:var(--color-brand)] hover:underline">
              their own list
            </Link>
            .
          </p>
        ) : (
          <p className="mt-0.5 text-[13.5px] text-[color:var(--color-text-muted)]">
            {[
              live && "Live broadcasts and live chat that members reported. Removing a broadcast takes it off air.",
              education && "Class chat messages members reported. Hiding one takes it out of the class chat.",
              groups && "Groups members reported. Take a group down from Groups.",
            ]
              .filter(Boolean)
              .join(" ")}
          </p>
        )}
      </header>

      <div className="flex flex-wrap items-center gap-2">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => {
              setStatus(s);
              setPage(1);
            }}
            className={cn(
              "h-9 rounded-full border px-3.5 text-[12.5px] font-medium",
              status === s
                ? "border-transparent bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
                : "border-[color:var(--color-border)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]",
            )}
          >
            {words(s)} {data ? data.counts[s] : ""}
          </button>
        ))}
        <select
          aria-label="What was reported"
          value={kind}
          onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }}
          className="h-9 rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 text-[13px] sm:ml-auto"
        >
          <option value="">{everything ? "Everything" : "All you can see"}</option>
          {kinds.map((value) => (
            <option key={value} value={value}>
              {KINDS[value]}
            </option>
          ))}
        </select>
      </div>

      {error && <p className="text-[13px] text-[color:var(--color-danger)]">{error}</p>}
      {data?.items.length === 0 && (
        <Card>
          <CardBody className="py-14 text-center text-[14px] font-medium">
            {status === "OPEN" ? "You're all caught up." : "Nothing here."}
          </CardBody>
        </Card>
      )}
      <div className="space-y-2.5">{data?.items.map((r) => <Report key={r.id} report={r} onDone={load} />)}</div>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between text-[13px] text-[color:var(--color-text-muted)]">
          Page {page} of {data.totalPages}
          <span className="flex gap-2">
            <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <Button size="sm" variant="secondary" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)}>
              Next
            </Button>
          </span>
        </div>
      )}
    </div>
  );
}

function Report({ report: r, onDone }: { report: CommentReportRow; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string | null>(null);

  const act = async (action: "resolve" | "dismiss", removeComment = false) => {
    setBusy(removeComment ? "remove" : action);
    setError(null);
    const res = await fetch(`/api/admin/comment-reports/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, ...(removeComment && { removeComment }), ...(note.trim() && { resolution: note.trim() }) }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { error?: string } | undefined;
    setBusy(null);
    if (!res?.ok) return setError(d?.error ?? "That didn't work.");
    await onDone();
  };

  const t = r.target;
  const page =
    r.url ??
    (t?.articleSlug
      ? `/articles/${t.articleSlug}`
      : t?.clipId && t.themeSlug
        ? `/library/${t.themeSlug}/${t.clipId}`
        : t?.entryId
          ? `/gratitude/${t.entryId}`
          : null);
  const link = "text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline";

  return (
    <Card>
      <CardBody className="space-y-3 p-4 sm:p-5">
        <p className="flex flex-wrap items-center gap-2 text-[12px] text-[color:var(--color-text-subtle)]">
          <span
            className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-semibold",
              r.reason === "SELF_HARM"
                ? "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]"
                : "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]",
            )}
          >
            {words(r.reason)}
          </span>
          <span className="font-medium">{KINDS[r.kind]}</span>
          by {r.reporterName ?? "a member"} · {new Date(r.createdAt).toLocaleString()}
        </p>

        {r.comment ? (
          <div className="max-h-72 overflow-y-auto whitespace-pre-wrap break-words text-[14px] leading-relaxed">
            <p className="font-medium text-[color:var(--color-text-muted)]">
              {r.comment.authorId ? (
                <Link href={`/admin/users/${r.comment.authorId}`} className="hover:underline">
                  {r.comment.authorName}
                </Link>
              ) : (
                r.comment.authorName
              )}
              {r.comment.isAnonymous && " (anonymous)"}
              {t?.title && ` · ${t.title}`}
              {r.comment.status === "REMOVED" && " · removed"}
            </p>
            {r.comment.body}
            {r.comment.photos && r.comment.photos.length > 0 && (
              <span className="mt-2 flex flex-wrap gap-2">
                {r.comment.photos.map((url) => (
                  <a key={url} href={url} target="_blank" rel="noreferrer" title="Open the full photo">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={url} alt="Photo in the reported message" className="h-24 w-24 rounded-lg border border-[color:var(--color-border-soft)] object-cover" />
                  </a>
                ))}
              </span>
            )}
          </div>
        ) : (
          <p className="text-[13.5px] italic text-[color:var(--color-text-muted)]">It no longer exists.</p>
        )}
        {r.notes && (
          <p className="border-l-2 border-[color:var(--color-border)] pl-3 text-[12.5px] italic text-[color:var(--color-text-muted)]">
            Reporter: “{r.notes}”
          </p>
        )}
        {error && <p className="text-[13px] text-[color:var(--color-danger)]">{error}</p>}

        {r.status === "OPEN" ? (
          <>
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note for the team (optional)" maxLength={2000} />
            <div className="flex flex-wrap items-center gap-2">
              {page && (
                <Link href={page} target="_blank" className={link}>
                  See it
                </Link>
              )}
              {r.adminUrl && (
                <Link href={r.adminUrl} className={link}>
                  Manage
                </Link>
              )}
              <span className="flex-1" />
              <Button size="sm" variant="ghost" loading={busy === "dismiss"} disabled={!!busy} onClick={() => void act("dismiss")}>
                Dismiss
              </Button>
              <Button size="sm" variant="secondary" loading={busy === "resolve"} disabled={!!busy} onClick={() => void act("resolve")}>
                Resolve
              </Button>
              {r.canRemove && (
                <Button size="sm" variant="danger" loading={busy === "remove"} disabled={!!busy} onClick={() => void act("resolve", true)}>
                  {r.kind === "MEMBER" ? "Clear profile" : r.kind === "CLASS_MESSAGE" ? "Hide message" : "Remove"}
                </Button>
              )}
            </div>
          </>
        ) : (
          <p className="text-[12px] text-[color:var(--color-text-subtle)]">
            {[words(r.status), r.resolvedByName, r.resolvedAt && new Date(r.resolvedAt).toLocaleString(), r.resolution].filter(Boolean).join(" · ")}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
