"use client";

/**
 * /confessions/[id] — one confession, in full, with its thread.
 *
 * The wall clamps each tile; this is where the whole text is. It is
 * also where a notification about a confession lands, so your own one
 * that is waiting, turned down or taken down shows here too, with what
 * happened to it, and no thread (a thread is only for a live one).
 */

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ConfessionItem } from "@/lib/confessions";
import type { ReactionType } from "@/lib/reactions";
import { RichText } from "@/lib/rich-text";
import { timeAgo } from "@/lib/time-ago";
import { Img } from "@/components/ui/img";
import { VideoPlayer } from "@/components/ui/video-player";
import { SiteShell, type ShellViewer } from "./site-shell";
import { SupportCard } from "./support-card";
import { ReactionButton } from "./reaction-button";
import { ThreadedComments } from "./threaded-comments";
import { EntryImage } from "./photo-attach";
import { ConfirmDialog } from "./confirm-dialog";
import type { PublicCategory } from "./category-controls";
import { useT } from "./locale-context";
import {
  ConfessionMenu,
  EditConfessionDialog,
  StatusPill,
  authorLabel,
  confessionStatus,
  editedNotice,
  useToast,
} from "./confession-parts";

export function ConfessionDetailClient({
  viewer,
  item: initial,
  categories,
  canPost,
}: {
  viewer: ShellViewer;
  item: ConfessionItem;
  /** For the edit dialog's picker. */
  categories: PublicCategory[];
  /** False when a moderator has kept this member off the wall. */
  canPost: boolean;
}) {
  const t = useT();
  const router = useRouter();
  const [toast, notify] = useToast();
  const [item, setItem] = useState<ConfessionItem>(initial);
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const status = confessionStatus(t, item);
  const live = item.status === "APPROVED";

  const react = async (type: ReactionType) => {
    const before = item;
    const removing = item.myReaction === type;
    setItem((i) => ({
      ...i,
      myReaction: removing ? null : type,
      supportCount: removing ? Math.max(0, i.supportCount - 1) : i.myReaction ? i.supportCount : i.supportCount + 1,
    }));
    const res = await fetch(`/api/user/confessions/${item.id}/react`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type }),
    }).catch(() => null);
    if (!res?.ok) {
      setItem(before);
      return;
    }
    const d = (await res.json()) as { supportCount: number; myReaction: ReactionType | null };
    setItem((i) => ({ ...i, supportCount: d.supportCount, myReaction: d.myReaction }));
  };

  const doDelete = async () => {
    setDeleting(true);
    const res = await fetch(`/api/user/confessions/${item.id}`, { method: "DELETE" }).catch(() => null);
    setDeleting(false);
    setConfirmDelete(false);
    if (!res?.ok) {
      notify(t("confess.deleteFailed", "Couldn't delete it. Try again."));
      return;
    }
    router.push("/confessions");
  };

  const name = authorLabel(t, item);

  return (
    <SiteShell viewer={viewer}>
      <nav className="mb-3 text-[13px]">
        <Link href="/confessions" className="text-[color:var(--color-brand)] hover:underline">
          {t("confess.back", "← Confession wall")}
        </Link>
      </nav>

      {status && (
        <div
          role="status"
          className={
            "mb-3 rounded-[14px] px-4 py-3 text-[13px] " +
            (status.tone === "warning"
              ? "bg-[color:var(--color-warning-soft)] text-[color:var(--color-warning-ink)]"
              : "bg-[color:var(--color-danger-soft)] text-[color:var(--color-danger-ink)]")
          }
        >
          <p className="font-semibold">{status.label}</p>
          <p className="mt-0.5 leading-relaxed">{status.detail}</p>
          {item.isOwn && (item.status === "REMOVED" || item.status === "REJECTED") && (
            <Link
              href={`/support/new?kind=APPEAL&targetType=CONFESSION&targetId=${encodeURIComponent(item.id)}`}
              className="mt-1.5 inline-block font-semibold underline underline-offset-2"
            >
              {t("support.appealLink", "Appeal this decision")}
            </Link>
          )}
        </div>
      )}

      <article className="rounded-[16px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
        <div className="flex items-center gap-2.5">
          {item.authorAvatar ? (
            <Img src={item.authorAvatar} alt="" variant="thumb" className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <span
              className={
                "flex h-10 w-10 items-center justify-center rounded-full text-[13px] font-semibold " +
                (item.isAnonymous
                  ? "bg-[color:var(--color-text)] text-[color:var(--color-surface)]"
                  : "bg-[color:var(--color-brand-soft)] text-[color:var(--color-brand-ink)]")
              }
            >
              {item.isAnonymous ? "··" : item.authorName.slice(0, 2).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            {/* Anonymous has no author id at all, so no profile link. */}
            {item.authorId ? (
              <Link href={`/u/${item.authorId}`} className="block truncate text-[14px] font-semibold hover:text-[color:var(--color-brand)]">
                {name}
              </Link>
            ) : (
              <p className="truncate text-[14px] font-semibold">{name}</p>
            )}
            <p className="text-[12px] text-[color:var(--color-text-subtle)]">
              {timeAgo(t, item.createdAt)}
              {item.editedAt && <> · {t("confess.editedMark", "edited")}</>}
            </p>
          </div>
          {item.category && (
            <Link
              href={`/confessions?category=${encodeURIComponent(item.category.slug)}`}
              className="ml-auto shrink-0 rounded-full bg-[color:var(--color-brand-tint)] px-2.5 py-1 text-[11.5px] font-medium text-[color:var(--color-brand-ink)] hover:underline"
            >
              {item.category.emoji ? `${item.category.emoji} ` : ""}
              {item.category.name}
            </Link>
          )}
        </div>

        <RichText text={item.body} className="mt-3 text-[15px] italic leading-relaxed" />
        {item.imageUrl && <EntryImage src={item.imageUrl} whole />}
        {item.video && (
          <div className="mt-3">
            <VideoPlayer
              src={item.video.url}
              poster={item.video.posterUrl}
              width={item.video.width}
              height={item.video.height}
              maxHeight="70vh"
            />
          </div>
        )}

        <div className="mt-3 flex items-center gap-1 border-t border-[color:var(--color-border-soft)] pt-3">
          {live ? (
            <>
              <ReactionButton mine={item.myReaction} count={item.supportCount} onPick={(type) => void react(type)} />
              <span className="text-[12.5px] text-[color:var(--color-text-subtle)]">
                {item.commentCount === 0
                  ? t("confess.noComments", "No comments yet")
                  : item.commentCount === 1
                    ? t("confess.oneComment", "1 comment")
                    : t("confess.nComments", "{n} comments", { n: item.commentCount })}
              </span>
            </>
          ) : (
            status && <StatusPill label={status.label} tone={status.tone} />
          )}
          <ConfessionMenu
            item={item}
            placement="bottom"
            onEdit={item.isOwn ? () => setEditing(true) : undefined}
            onDelete={item.isOwn ? () => setConfirmDelete(true) : undefined}
            onNotice={notify}
          />
        </div>
      </article>

      {live && (
        <div className="mt-4 rounded-[16px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-5 shadow-[var(--shadow-card)]">
          <ThreadedComments
            resetKey={item.id}
            listUrl={`/api/user/confessions/${item.id}/comments`}
            commentUrlFor={(id) => `/api/user/confessions/comments/${id}`}
            reactPath="react"
            anonLabel={t("confess.commentAnon", "Comment anonymously")}
            defaultAnonymous={item.isOwn && item.isAnonymous}
            canWrite={canPost}
            cannotWriteNote={t("confess.cannotComment", "You can't comment on the Confession Wall right now. You can still read and react.")}
            viewer={viewer}
            signInHref={`/login?next=/confessions/${item.id}`}
            onCountChange={(n) => setItem((i) => ({ ...i, commentCount: n }))}
          />
        </div>
      )}

      <div className="rail-fallback mt-4 xl:hidden">
        <SupportCard />
      </div>

      {editing && (
        <EditConfessionDialog
          item={item}
          categories={categories}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            setItem(next);
            setEditing(false);
            notify(editedNotice(t, next));
          }}
        />
      )}

      {confirmDelete && (
        <ConfirmDialog
          title={t("confess.deleteTitle", "Delete this confession?")}
          message={t("confess.deleteBody", "It will be removed for good, with its comments.")}
          confirmLabel={t("confess.delete", "Delete")}
          cancelLabel={t("confess.cancel", "Cancel")}
          loading={deleting}
          onConfirm={() => void doDelete()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}

      {toast}
    </SiteShell>
  );
}
