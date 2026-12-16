"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "./confirm-dialog";
import { cn } from "@/lib/utils";
import { Img } from "@/components/ui/img";
import { ReactionButton } from "./reaction-button";
import type { ReactionType } from "@/lib/reactions";
import { useT } from "./locale-context";
import { ReportLink } from "./report-modal";
import { timeAgo } from "@/lib/time-ago";
import { TranslationToggle, useTranslatedContent } from "./translated-content";
import { serverText } from "@/lib/i18n-core";

const COMMENT_MAX = 2000;

export interface ThreadComment {
  id: string;
  authorId: string | null;
  authorName: string;
  authorAvatar: string | null;
  body: string;
  isAnonymous: boolean;
  likeCount: number;
  liked: boolean;
  myReaction: ReactionType | null;
  isOwn: boolean;
  createdAt: string;
  isEdited?: boolean;
  /** Set on a reply: the top-level comment it sits under. */
  parentId?: string | null;
  replyCount?: number;
  /** Visible replies, oldest first (top-level comments in the list only). */
  replies?: ThreadComment[];
}

/** Replies shown under a comment before "Show N more". */
const REPLIES_SHOWN = 2;

/** Apply `fn` to every comment in the thread, replies included. */
function mapThread(items: ThreadComment[], fn: (c: ThreadComment) => ThreadComment): ThreadComment[] {
  return items.map((c) => {
    const next = fn(c);
    return next.replies ? { ...next, replies: next.replies.map(fn) } : next;
  });
}

interface CommentsResponse {
  items: ThreadComment[];
  nextCursor: string | null;
}

/**
 * Inline comment thread mounted under a post card (and in the
 * lightbox / detail page). Owns its own load + pagination + composer
 * state so a card only pays the cost when the viewer opens it.
 */
export function CommentThread({
  postId,
  viewer,
  onCreated,
  onDeleted,
  autoFocus = false,
}: {
  postId: string;
  viewer: { id: string; displayName: string; avatarUrl: string | null };
  /** Called after a successful post so the card can bump its count. */
  onCreated?: () => void;
  /** Called after a successful delete so the card can drop its count. */
  onDeleted?: () => void;
  autoFocus?: boolean;
}) {
  const t = useT();
  const [items, setItems] = useState<ThreadComment[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [body, setBody] = useState("");
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  const remaining = COMMENT_MAX - body.length;
  const canSubmit = body.trim().length > 0 && remaining >= 0 && !submitting;

  const load = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/user/posts/${postId}/comments?limit=20`);
    const d = (await res.json().catch(() => null)) as CommentsResponse | null;
    if (d) {
      setItems(d.items);
      setCursor(d.nextCursor);
    }
    setLoading(false);
  }, [postId]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    const res = await fetch(
      `/api/user/posts/${postId}/comments?limit=20&cursor=${encodeURIComponent(cursor)}`,
    );
    const d = (await res.json().catch(() => null)) as CommentsResponse | null;
    if (d) {
      setItems((prev) => [...prev, ...d.items]);
      setCursor(d.nextCursor);
    }
    setLoadingMore(false);
  };

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    const res = await fetch(`/api/user/posts/${postId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body, isAnonymous }),
    });
    const d = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      comment?: ThreadComment;
      error?: string;
    };
    setSubmitting(false);
    if (!res.ok || !d.comment) {
      setError(serverText(t, d?.error) || t("comments.postFailedDot", "Couldn't post your comment."));
      return;
    }
    setItems((prev) => [d.comment!, ...prev]);
    setBody("");
    setIsAnonymous(false);
    onCreated?.();
  };

  /**
   * Three outcomes; only two move the count. Reverting is a snapshot
   * because with three outcomes there is no inverse to re-apply.
   */
  const react = async (id: string, type: ReactionType) => {
    if (!viewer) return;
    const before = items;
    setItems((prev) =>
      mapThread(prev, (c) => {
        if (c.id !== id) return c;
        const removing = c.myReaction === type;
        return {
          ...c,
          myReaction: removing ? null : type,
          liked: !removing,
          likeCount: removing
            ? Math.max(0, c.likeCount - 1)
            : c.myReaction
              ? c.likeCount
              : c.likeCount + 1,
        };
      }),
    );
    const res = await fetch(`/api/user/posts/comments/${id}/like`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
    }).catch(() => null);
    if (!res?.ok) {
      setItems(before);
      return;
    }
    const d = (await res.json().catch(() => ({}))) as {
      liked?: boolean;
      likeCount?: number;
      myReaction?: ReactionType | null;
    };
    setItems((prev) =>
      mapThread(prev, (c) =>
        c.id === id
          ? {
              ...c,
              ...(typeof d.liked === "boolean" ? { liked: d.liked } : {}),
              ...(typeof d.likeCount === "number" ? { likeCount: d.likeCount } : {}),
              ...(d.myReaction !== undefined ? { myReaction: d.myReaction } : {}),
            }
          : c,
      ),
    );
  };

  const deleteOne = async (id: string) => {
    const before = items;
    // A top-level comment takes its replies with it.
    const top = items.find((c) => c.id === id);
    const gone = top ? 1 + (top.replies?.length ?? 0) : 1;
    setItems((prev) =>
      prev
        .filter((c) => c.id !== id)
        .map((c) =>
          c.replies?.some((r) => r.id === id)
            ? { ...c, replies: c.replies.filter((r) => r.id !== id), replyCount: Math.max(0, (c.replyCount ?? 1) - 1) }
            : c,
        ),
    );
    setError(null);
    const res = await fetch(`/api/user/posts/comments/${id}`, { method: "DELETE" });
    if (!res.ok) {
      setItems(before);
      setError(t("comments.deleteFailed", "Couldn't delete the comment. Try again."));
      return;
    }
    for (let i = 0; i < gone; i++) onDeleted?.();
  };

  /** Save an edit of your own comment or reply. Returns an error message, or null. */
  const saveEdit = async (id: string, next: string): Promise<string | null> => {
    const res = await fetch(`/api/user/posts/comments/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: next }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { comment?: ThreadComment; error?: string } | undefined;
    if (!res?.ok || !d?.comment) {
      return serverText(t, d?.error) || t("comments.editFailed", "Couldn't save your edit. Try again.");
    }
    const fresh = d.comment;
    // The edit response has no replies; keep the ones on screen.
    setItems((prev) => mapThread(prev, (c) => (c.id === id ? { ...c, body: fresh.body, isEdited: true } : c)));
    return null;
  };

  /** Post a reply under `topId` (the server files a reply to a reply under its top-level comment). */
  const sendReply = async (topId: string, replyToId: string, text: string, anon: boolean): Promise<string | null> => {
    const res = await fetch(`/api/user/posts/${postId}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body: text, isAnonymous: anon, parentId: replyToId }),
    }).catch(() => null);
    const d = (await res?.json().catch(() => ({}))) as { comment?: ThreadComment; error?: string } | undefined;
    if (!res?.ok || !d?.comment) {
      return serverText(t, d?.error) || t("comments.replyFailed", "Couldn't post your reply.");
    }
    const reply = d.comment;
    setItems((prev) =>
      prev.map((c) =>
        c.id === topId
          ? { ...c, replies: [...(c.replies ?? []), reply], replyCount: (c.replyCount ?? 0) + 1 }
          : c,
      ),
    );
    onCreated?.();
    return null;
  };

  return (
    <div className="mt-3 border-t border-[color:var(--color-border-soft)] pt-3">
      {/* Composer */}
      <div className="flex items-start gap-2.5">
        <Avatar
          name={isAnonymous ? "?" : viewer.displayName}
          url={isAnonymous ? null : viewer.avatarUrl}
          size={32}
        />
        <div className="flex-1 min-w-0">
          <textarea aria-label={t("comments.replyLabel", "Your reply")}
            autoFocus={autoFocus}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            placeholder={t("comments.replyPlaceholder", "Write a kind reply…")}
            rows={2}
            maxLength={COMMENT_MAX + 200}
            className="w-full resize-none rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[13.5px] leading-relaxed placeholder:text-[color:var(--color-text-subtle)] focus:outline-none focus:border-[color:var(--color-brand)] focus:ring-4 focus:ring-[color:var(--color-brand-soft)]"
          />
          <div className="mt-1.5 flex items-center justify-between gap-2 flex-wrap">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <span className="relative inline-flex items-center">
                <input
                  type="checkbox"
                  checked={isAnonymous}
                  onChange={(e) => setIsAnonymous(e.target.checked)}
                  className="sr-only peer"
                />
                <span className="h-4.5 w-8 rounded-full bg-[color:var(--color-border-strong)] peer-checked:bg-[color:var(--color-brand)] transition-colors" />
                <span className="absolute left-0.5 top-0.5 h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform peer-checked:translate-x-3.5" />
              </span>
              <span className="text-[12px] text-[color:var(--color-text-muted)]">
                {t("comments.anonymously", "Anonymously")}
              </span>
            </label>
            <div className="flex items-center gap-2 ml-auto">
              {remaining < 200 && (
                <span
                  className={cn(
                    "text-[11px] tabular-nums",
                    remaining < 0
                      ? "text-[color:var(--color-danger)] font-medium"
                      : "text-[color:var(--color-text-subtle)]",
                  )}
                >
                  {remaining}
                </span>
              )}
              <Button size="sm" loading={submitting} disabled={!canSubmit} onClick={submit}>
                {t("comments.reply", "Reply")}
              </Button>
            </div>
          </div>
          {error && (
            <p className="mt-1 text-[12px] text-[color:var(--color-danger)]">{error}</p>
          )}
        </div>
      </div>

      {/* Thread */}
      <div className="mt-3 space-y-3">
        {loading ? (
          <p className="text-[12.5px] text-[color:var(--color-text-subtle)] py-2">
            {t("comments.loadingReplies", "Loading replies…")}
          </p>
        ) : items.length === 0 ? (
          <p className="text-[12.5px] text-[color:var(--color-text-subtle)] py-1">
            {t("comments.noneYet", "No replies yet \u2014 be the first to respond.")}
          </p>
        ) : (
          items.map((c) => (
            <CommentWithReplies
              key={c.id}
              comment={c}
              viewer={viewer}
              onReact={(id, type) => void react(id, type)}
              onDelete={(id) => setPendingDeleteId(id)}
              onEdit={saveEdit}
              onReply={sendReply}
            />
          ))
        )}
        {cursor && !loading && (
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="text-[12.5px] font-medium text-[color:var(--color-brand)] hover:underline disabled:opacity-50"
          >
            {loadingMore ? t("common.loading", "Loading…") : t("comments.showMore", "Show more replies")}
          </button>
        )}
      </div>

      {pendingDeleteId && (
        <ConfirmDialog
          title={t("comments.deleteTitle", "Delete comment?")}
          message={
            items.find((c) => c.id === pendingDeleteId)?.replies?.length
              ? t("comments.deleteBodyWithReplies", "This permanently removes your comment and the replies under it. This can't be undone.")
              : t("comments.deleteBody", "This permanently removes your reply. This can't be undone.")
          }
          confirmLabel={t("common.delete", "Delete")}
          onConfirm={() => {
            const id = pendingDeleteId;
            setPendingDeleteId(null);
            void deleteOne(id);
          }}
          onCancel={() => setPendingDeleteId(null)}
        />
      )}
    </div>
  );
}

/** A top-level comment, its replies (first two, then "Show N more") and the reply box. */
function CommentWithReplies({
  comment,
  viewer,
  onReact,
  onDelete,
  onEdit,
  onReply,
}: {
  comment: ThreadComment;
  viewer: { id: string; displayName: string; avatarUrl: string | null };
  onReact: (id: string, type: ReactionType) => void;
  onDelete: (id: string) => void;
  onEdit: (id: string, body: string) => Promise<string | null>;
  onReply: (topId: string, replyToId: string, body: string, anon: boolean) => Promise<string | null>;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  const [replyTo, setReplyTo] = useState<ThreadComment | null>(null);
  const replies = comment.replies ?? [];
  const hidden = expanded ? 0 : Math.max(0, replies.length - REPLIES_SHOWN);
  const shown = hidden ? replies.slice(0, REPLIES_SHOWN) : replies;
  const nameOf = (c: ThreadComment) => (c.isAnonymous ? t("post.anonymous", "Anonymous member") : c.authorName);

  const row = (c: ThreadComment, small: boolean) => (
    <CommentRow
      key={c.id}
      comment={c}
      canAct
      small={small}
      onReact={(type) => onReact(c.id, type)}
      onDelete={c.isOwn ? () => onDelete(c.id) : undefined}
      onEdit={c.isOwn ? (b) => onEdit(c.id, b) : undefined}
      onReply={() => {
        setReplyTo(c);
        setExpanded(true);
      }}
    />
  );

  return (
    <div>
      {row(comment, false)}
      {(replies.length > 0 || replyTo) && (
        <div className="mt-2 ml-[42px] space-y-2.5 border-l-2 border-[color:var(--color-border-soft)] pl-3">
          {shown.map((r) => row(r, true))}
          {hidden > 0 && (
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="text-[12px] font-medium text-[color:var(--color-brand)] hover:underline"
            >
              {hidden === 1
                ? t("comments.showOneMoreReply", "Show 1 more reply")
                : t("comments.showMoreRepliesN", "Show {n} more replies", { n: hidden })}
            </button>
          )}
          {replyTo && (
            <ReplyBox
              viewer={viewer}
              toName={nameOf(replyTo)}
              onCancel={() => setReplyTo(null)}
              onSend={async (text, anon) => {
                const err = await onReply(comment.id, replyTo.id, text, anon);
                if (!err) setReplyTo(null);
                return err;
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

/** The small composer that opens under a comment when you press Reply. */
function ReplyBox({
  viewer,
  toName,
  onSend,
  onCancel,
}: {
  viewer: { displayName: string; avatarUrl: string | null };
  toName: string;
  onSend: (text: string, anon: boolean) => Promise<string | null>;
  onCancel: () => void;
}) {
  const t = useT();
  const [text, setText] = useState("");
  const [anon, setAnon] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const tooLong = text.length > COMMENT_MAX;
  const can = text.trim().length > 0 && !tooLong && !busy;
  const go = async () => {
    if (!can) return;
    setBusy(true);
    setErr(null);
    const e = await onSend(text.trim(), anon);
    setBusy(false);
    if (e) setErr(e);
    else setText("");
  };
  return (
    <div className="flex items-start gap-2">
      <Avatar name={anon ? "?" : viewer.displayName} url={anon ? null : viewer.avatarUrl} size={26} />
      <div className="min-w-0 flex-1">
        <textarea
          aria-label={t("comments.replyToLabel", "Reply to {name}", { name: toName })}
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") onCancel();
          }}
          placeholder={t("comments.replyToPlaceholder", "Reply to {name}…", { name: toName })}
          rows={2}
          maxLength={COMMENT_MAX + 200}
          className="w-full resize-none rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3 py-2 text-[13px] leading-relaxed placeholder:text-[color:var(--color-text-subtle)] focus:outline-none focus:border-[color:var(--color-brand)] focus:ring-4 focus:ring-[color:var(--color-brand-soft)]"
        />
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-1.5 cursor-pointer select-none text-[12px] text-[color:var(--color-text-muted)]">
            <input type="checkbox" checked={anon} onChange={(e) => setAnon(e.target.checked)} className="accent-[color:var(--color-brand)]" />
            {t("comments.anonymously", "Anonymously")}
          </label>
          <div className="ml-auto flex items-center gap-2">
            {tooLong && (
              <span className="text-[11px] tabular-nums font-medium text-[color:var(--color-danger)]">{COMMENT_MAX - text.length}</span>
            )}
            <button
              type="button"
              onClick={onCancel}
              className="h-8 px-3 rounded-full text-[12.5px] font-medium text-[color:var(--color-text-muted)] hover:bg-[color:var(--color-surface-muted)]"
            >
              {t("common.cancel", "Cancel")}
            </button>
            <Button size="sm" loading={busy} disabled={!can} onClick={go}>
              {t("comments.reply", "Reply")}
            </Button>
          </div>
        </div>
        {err && <p className="mt-1 text-[12px] text-[color:var(--color-danger)]">{err}</p>}
      </div>
    </div>
  );
}

function CommentRow({
  comment,
  canAct,
  small = false,
  onReact,
  onDelete,
  onEdit,
  onReply,
}: {
  comment: ThreadComment;
  canAct: boolean;
  small?: boolean;
  onReact: (type: ReactionType) => void;
  onDelete?: () => void;
  /** Save an edit; resolves to an error message or null. */
  onEdit?: (body: string) => Promise<string | null>;
  onReply?: () => void;
}) {
  const t = useT();
  const bodyT = useTranslatedContent("comment", comment.id, "body", comment.body);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [saving, setSaving] = useState(false);
  const [editErr, setEditErr] = useState<string | null>(null);
  const saveEdit = async () => {
    if (!onEdit || saving) return;
    const next = draft.trim();
    if (!next || next.length > COMMENT_MAX) return;
    setSaving(true);
    setEditErr(null);
    const err = await onEdit(next);
    setSaving(false);
    if (err) setEditErr(err);
    else setEditing(false);
  };
  return (
    <div className="flex items-start gap-2.5">
      <Avatar
        name={comment.isAnonymous ? "?" : comment.authorName}
        url={comment.isAnonymous ? null : comment.authorAvatar}
        size={small ? 26 : 32}
      />
      <div className="min-w-0 flex-1">
        <div className="rounded-[12px] bg-[color:var(--color-surface-muted)] px-3 py-2">
          <div className="flex items-center gap-2">
            <p className="text-[12.5px] font-semibold tracking-[-0.01em] truncate">
              {comment.isAnonymous ? t("post.anonymous", "Anonymous member") : comment.authorName}
            </p>
            {comment.isOwn && (
              <span className="text-[9.5px] uppercase tracking-[0.08em] font-semibold px-1.5 py-0.5 rounded-full bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)]">
                {t("post.you", "You")}
              </span>
            )}
          </div>
          {editing ? (
            <div className="mt-1">
              <textarea
                aria-label={t("comments.editLabel", "Edit your comment")}
                autoFocus
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={2}
                maxLength={COMMENT_MAX + 200}
                className="w-full resize-none rounded-[10px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-2.5 py-1.5 text-[13.5px] leading-relaxed focus:outline-none focus:border-[color:var(--color-brand)]"
              />
              <div className="mt-1 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditing(false);
                    setDraft(comment.body);
                    setEditErr(null);
                  }}
                  className="text-[12px] font-medium text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]"
                >
                  {t("common.cancel", "Cancel")}
                </button>
                <Button size="sm" loading={saving} disabled={!draft.trim() || draft.trim().length > COMMENT_MAX} onClick={saveEdit}>
                  {t("common.save", "Save")}
                </Button>
              </div>
              {editErr && <p className="mt-1 text-[12px] text-[color:var(--color-danger)]">{editErr}</p>}
            </div>
          ) : (
            <p className={cn("mt-0.5 leading-relaxed whitespace-pre-wrap break-words", small ? "text-[13px]" : "text-[13.5px]")}>
              {bodyT.text}
            </p>
          )}
        </div>
        <div className="mt-1 ml-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-[11px] text-[color:var(--color-text-subtle)]">
            {timeAgo(t, comment.createdAt)}
            {comment.isEdited ? ` \u00b7 ${t("comments.edited", "edited")}` : ""}
          </span>
          <TranslationToggle
            state={bodyT}
            className="text-[11px] font-medium text-[color:var(--color-text-subtle)] underline underline-offset-2 hover:text-[color:var(--color-text-muted)]"
          />
          <ReactionButton
            mine={comment.myReaction}
            count={comment.likeCount}
            onPick={onReact}
            disabled={!canAct}
            size="sm"
          />
          {canAct && onReply && (
            <button
              type="button"
              onClick={onReply}
              className="text-[11px] font-medium text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-brand)]"
            >
              {t("comments.reply", "Reply")}
            </button>
          )}
          {onEdit && !editing && (
            <button
              type="button"
              onClick={() => {
                setDraft(comment.body);
                setEditing(true);
              }}
              className="text-[11px] font-medium text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-text-muted)]"
            >
              {t("common.edit", "Edit")}
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="text-[11px] font-medium text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)]"
            >
              {t("common.delete", "Delete")}
            </button>
          )}
          {canAct && !comment.isOwn && (
            <ReportLink
              what="comment"
              endpoint={`/api/user/posts/comments/${comment.id}/report`}
              author={comment.isAnonymous ? t("post.anonymous", "Anonymous member") : comment.authorName}
              text={comment.body}
              className="text-[11px] font-medium text-[color:var(--color-text-subtle)] hover:text-[color:var(--color-danger)]"
            />
          )}
        </div>
      </div>
    </div>
  );
}

function Avatar({ name, url, size = 36 }: { name: string; url: string | null; size?: number }) {
  const initials = useMemo(
    () =>
      name
        .split(/\s+/)
        .map((s) => s[0])
        .filter(Boolean)
        .slice(0, 2)
        .join("")
        .toUpperCase(),
    [name],
  );
  const dim = { width: size, height: size };
  if (url) {
    return (
      <Img
        src={url}
        alt=""
        style={dim}
        className="shrink-0 rounded-full object-cover bg-[color:var(--color-surface-muted)]"
        variant="thumb"
      />
    );
  }
  return (
    <div
      style={dim}
      className="shrink-0 rounded-full bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)] flex items-center justify-center text-[12px] font-semibold"
    >
      {initials || "?"}
    </div>
  );
}

