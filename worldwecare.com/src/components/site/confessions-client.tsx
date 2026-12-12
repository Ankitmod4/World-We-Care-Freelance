"use client";

/**
 * /confessions — the Confession Wall.
 *
 * The gratitude wall's layout (gratitude-client.tsx) with the
 * confession rules from lib/confessions.ts:
 *  • ANONYMOUS BY DEFAULT. The toggle says "Post with my name", off,
 *    so being named is the thing you choose rather than the thing you
 *    have to remember to undo.
 *  • A category is required once there are some (the server agrees).
 *  • A confession can be held for a moderator — a flagged word, or
 *    every one while approval is switched on. The composer says so
 *    after posting instead of pretending it is live.
 *  • A member a moderator has kept off the wall reads it but gets a
 *    calm notice in place of the composer.
 *
 * The feed has search, three sorts, "My confessions" and the category
 * strip, all sent to GET /api/user/confessions.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import type { ConfessionItem } from "@/lib/confessions";
import type { ReactionType } from "@/lib/reactions";
import { serverText } from "@/lib/i18n-core";
import { SiteShell, type ShellViewer } from "./site-shell";
import { ConfirmDialog } from "./confirm-dialog";
import { Button } from "@/components/ui/button";
import { PhotoAttach } from "./photo-attach";
import { VideoUpload, VideoAttachButton, type UploadedVideo } from "@/components/ui/video-upload";
import { RichTextToolbar } from "./rich-text-toolbar";
import { WALL } from "./entry-card";
import { CategoryPicker } from "./category-controls";
import { PageHeading } from "./page-heading";
import { SupportCard } from "./support-card";
import { CategoryTabs, type TabCategory } from "./category-tabs";
import { useCategoryParam } from "./use-category-param";
import { useT } from "./locale-context";
import {
  CONFESSION_BODY_MAX,
  ConfessionCard,
  EditConfessionDialog,
  editedNotice,
  heldReasonText,
  useToast,
} from "./confession-parts";

type Sort = "new" | "top" | "discussed";

interface Wall {
  canPost: boolean;
  requireApproval: boolean;
}

export function ConfessionsClient({
  viewer,
  categories,
  wall: initialWall,
}: {
  viewer: ShellViewer;
  /** Read on the server so the strip's counts are in the first paint. */
  categories: TabCategory[];
  /** Read on the server too, so a blocked member never sees a composer flash. */
  wall: Wall;
}) {
  const t = useT();
  const [toast, notify] = useToast();
  const [wall, setWall] = useState<Wall>(initialWall);

  /* ── the feed ── */
  const [filter, setFilter] = useCategoryParam();
  const [sort, setSort] = useState<Sort>("new");
  const [mine, setMine] = useState(false);
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [items, setItems] = useState<ConfessionItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loadError, setLoadError] = useState(false);
  // Only the newest request may write to the list: typing in the search
  // box fires several, and they can come back in any order.
  const requestId = useRef(0);

  // Wait for a pause in typing before searching.
  useEffect(() => {
    const id = setTimeout(() => setQ(search.trim()), 300);
    return () => clearTimeout(id);
  }, [search]);

  const query = useCallback(
    (next?: string | null) => {
      const params = new URLSearchParams();
      if (filter) params.set("category", filter);
      if (q) params.set("q", q);
      if (sort !== "new") params.set("sort", sort);
      if (mine) params.set("mine", "1");
      if (next) params.set("cursor", next);
      const qs = params.toString();
      return `/api/user/confessions${qs ? `?${qs}` : ""}`;
    },
    [filter, q, sort, mine],
  );

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setLoadError(false);
    try {
      const res = await fetch(query(), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: ConfessionItem[]; nextCursor?: string | null; wall?: Wall };
      if (id !== requestId.current) return;
      setItems(d.items ?? []);
      setCursor(d.nextCursor ?? null);
      if (d.wall) setWall(d.wall);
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
    try {
      const res = await fetch(query(cursor), { cache: "no-store" });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { items?: ConfessionItem[]; nextCursor?: string | null };
      if (id !== requestId.current) return;
      // "Top" and "Most discussed" page by position, so a card can come
      // round twice while counts move. Keep the first copy.
      setItems((prev) => {
        const seen = new Set(prev.map((i) => i.id));
        return [...prev, ...(d.items ?? []).filter((i) => !seen.has(i.id))];
      });
      setCursor(d.nextCursor ?? null);
    } catch {
      notify(t("confess.loadMoreFailed", "Couldn't load more. Try again."));
    } finally {
      setLoadingMore(false);
    }
  };

  /* ── the composer ── */
  const [body, setBody] = useState("");
  const [withName, setWithName] = useState(false);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [video, setVideo] = useState<UploadedVideo | null>(null);
  const [videoOpen, setVideoOpen] = useState(false);
  const [postCategory, setPostCategory] = useState<string | null>(null);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The last one posted, while it waits for a moderator. */
  const [held, setHeld] = useState<ConfessionItem | null>(null);
  const composerRef = useRef<HTMLTextAreaElement>(null);
  const needsCategory = categories.length > 0 && !postCategory;

  const post = async () => {
    if (!body.trim() || posting || needsCategory) return;
    setPosting(true);
    setError(null);
    setHeld(null);
    try {
      const res = await fetch("/api/user/confessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: body.trim(),
          isAnonymous: !withName,
          imageUrl,
          // The id, not the URL — see resolveAttachedVideo.
          videoAssetId: video?.id ?? null,
          categoryId: postCategory,
        }),
      });
      const d = (await res.json().catch(() => ({}))) as { item?: ConfessionItem; error?: string };
      if (!res.ok || !d.item) {
        setError(serverText(t, d?.error) || t("confess.postFailed", "Couldn't post your confession."));
        return;
      }
      const item = d.item;
      setItems((prev) => [item, ...prev.filter((i) => i.id !== item.id)]);
      if (item.status === "PENDING") setHeld(item);
      else notify(t("confess.posted", "Posted to the wall."));
      setBody("");
      setWithName(false);
      setImageUrl(null);
      setVideo(null);
      setVideoOpen(false);
      setPostCategory(null);
    } catch {
      setError(t("confess.wentWrong", "Something went wrong. Try again."));
    } finally {
      setPosting(false);
    }
  };

  /* ── acting on a card ── */
  const react = async (item: ConfessionItem, type: ReactionType) => {
    const before = item;
    const removing = item.myReaction === type;
    setItems((prev) =>
      prev.map((i) =>
        i.id === item.id
          ? {
              ...i,
              myReaction: removing ? null : type,
              supportCount: removing ? Math.max(0, i.supportCount - 1) : i.myReaction ? i.supportCount : i.supportCount + 1,
            }
          : i,
      ),
    );
    try {
      const res = await fetch(`/api/user/confessions/${item.id}/react`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type }),
      });
      if (!res.ok) throw new Error();
      const d = (await res.json()) as { supportCount: number; myReaction: ReactionType | null };
      setItems((prev) =>
        prev.map((i) => (i.id === item.id ? { ...i, supportCount: d.supportCount, myReaction: d.myReaction } : i)),
      );
    } catch {
      setItems((prev) => prev.map((i) => (i.id === item.id ? before : i)));
    }
  };

  const [editTarget, setEditTarget] = useState<ConfessionItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ConfessionItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/user/confessions/${deleteTarget.id}`, { method: "DELETE" });
      if (res.ok) {
        const gone = deleteTarget.id;
        setItems((prev) => prev.filter((i) => i.id !== gone));
        setHeld((h) => (h?.id === gone ? null : h));
        notify(t("confess.deleted", "Your confession was deleted."));
      } else {
        notify(t("confess.deleteFailed", "Couldn't delete it. Try again."));
      }
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
    }
  };

  const filtered = !!(filter || q || mine);
  const sorts: { value: Sort; label: string }[] = [
    { value: "new", label: t("confess.sortNew", "New") },
    { value: "top", label: t("confess.sortTop", "Top") },
    { value: "discussed", label: t("confess.sortDiscussed", "Most discussed") },
  ];

  return (
    <SiteShell viewer={viewer}>
      <PageHeading
        title={t("confess.title", "Confession wall")}
        intro={t(
          "confess.intro",
          "Say the thing you've been carrying. You're anonymous here unless you choose to add your name.",
        )}
      />

      {/* The crisis card is in the right rail; this covers the widths
          and the collapsed state where there is no rail. This is the
          page it matters most on, so it is the full card. */}
      <div className="rail-fallback mb-4 xl:hidden">
        <SupportCard />
      </div>

      <div className="mb-4 overflow-hidden rounded-[20px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] shadow-[var(--shadow-card)]">
        {wall.canPost ? (
          <div className="px-5 py-4 sm:px-7">
            <textarea
              aria-label={t("confess.composerLabel", "Write a confession")}
              ref={composerRef}
              value={body}
              onChange={(e) => setBody(e.target.value.slice(0, CONFESSION_BODY_MAX))}
              rows={4}
              placeholder={t("confess.placeholder", "What have you been keeping to yourself?")}
              className="w-full resize-none rounded-[14px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-3.5 py-3 text-[14.5px] leading-relaxed text-[color:var(--color-text)] transition-all placeholder:text-[color:var(--color-text-subtle)] focus:border-[color:var(--color-brand)] focus:outline-none focus:ring-2 focus:ring-[color:var(--color-brand)]/25"
            />
            <RichTextToolbar textareaRef={composerRef} value={body} onChange={setBody} className="mt-1.5" />
            {error && (
              <p role="alert" className="mt-1.5 text-[12.5px] text-[color:var(--color-danger)]">
                {error}
              </p>
            )}
            {imageUrl && (
              <div className="mt-2.5">
                <PhotoAttach value={imageUrl} onChange={setImageUrl} />
              </div>
            )}
            {/* Kept mounted while the upload converts: see gratitude-client. */}
            {videoOpen && (
              <div className="mt-2.5">
                <VideoUpload
                  value={video}
                  onChange={(next) => {
                    setVideo(next);
                    if (!next) setVideoOpen(false);
                  }}
                  label={t("confess.video", "Video")}
                  hint={t("confess.videoHint", "Converted to MP4 with a thumbnail so it plays on every device, including iPhones.")}
                  disabled={posting}
                />
              </div>
            )}

            <div className="mt-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {/* A photo or a video, never both — the server refuses the pair. */}
                {!imageUrl && !videoOpen && <VideoAttachButton onClick={() => setVideoOpen(true)} disabled={posting} />}
                {!imageUrl && !videoOpen && <PhotoAttach value={imageUrl} onChange={setImageUrl} disabled={posting} />}
                <CategoryPicker
                  categories={categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, emoji: c.emoji ?? null }))}
                  value={postCategory}
                  onChange={setPostCategory}
                  disabled={posting}
                  required
                />
              </div>

              {needsCategory && body.trim() && (
                <p className="text-[12px] text-[color:var(--color-text-muted)]">
                  {t("confess.pickCategory", "Pick a category so people can find this.")}
                </p>
              )}
              {videoOpen && !video && (
                <p className="text-[12px] text-[color:var(--color-text-muted)]">
                  {t("confess.videoWaiting", "Wait for the video to finish, or close it to post without one.")}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                <label className="inline-flex cursor-pointer select-none items-center gap-2">
                  <button
                    type="button"
                    role="switch"
                    onClick={() => setWithName((v) => !v)}
                    aria-checked={withName}
                    aria-label={t("confess.withName", "Post with my name")}
                    className={
                      "relative h-5 w-9 rounded-full transition-colors " +
                      (withName ? "bg-[color:var(--color-brand)]" : "bg-[color:var(--color-surface-muted)]")
                    }
                  >
                    <span
                      className={
                        "absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition-transform " +
                        (withName ? "translate-x-4" : "")
                      }
                    />
                  </button>
                  <span className="text-[12.5px] text-[color:var(--color-text-muted)]">
                    {t("confess.withName", "Post with my name")}
                  </span>
                  <span className="text-[11.5px] text-[color:var(--color-text-subtle)]">
                    {withName
                      ? t("confess.postingAs", "Posting as {name}", { name: viewer.displayName })
                      : t("confess.postingAnon", "Posting anonymously")}
                  </span>
                </label>
                <div className="ml-auto flex items-center gap-3">
                  <span className="text-[11.5px] tabular-nums text-[color:var(--color-text-subtle)]">
                    {body.length}/{CONFESSION_BODY_MAX}
                  </span>
                  <Button
                    size="sm"
                    loading={posting}
                    disabled={!body.trim() || needsCategory || (videoOpen && !video)}
                    onClick={post}
                  >
                    {t("confess.post", "Post")}
                  </Button>
                </div>
              </div>

              {/* Robert's question 2.3: people are fair game only when
                  they are public institutions. */}
              <p className="flex items-start gap-1.5 border-t border-[color:var(--color-border-soft)] pt-2.5 text-[12px] leading-snug text-[color:var(--color-text-muted)]">
                <svg width="14" height="14" viewBox="0 0 20 20" fill="none" aria-hidden className="mt-px shrink-0">
                  <circle cx="10" cy="10" r="7.5" stroke="currentColor" strokeWidth="1.4" />
                  <path d="M10 9v4.5M10 6.5v.01" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                </svg>
                <span>
                  {t(
                    "confess.rule",
                    "Please don't name private individuals or share anyone's personal details. Talking about public institutions is fine.",
                  )}
                  {wall.requireApproval && (
                    <> {t("confess.approvalNote", "A moderator checks every confession before it appears on the wall.")}</>
                  )}
                </span>
              </p>

              {held && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-[12px] bg-[color:var(--color-warning-soft)] px-3.5 py-2.5 text-[12.5px] text-[color:var(--color-warning-ink)]"
                >
                  <span className="min-w-0 flex-1">
                    <span className="font-semibold">
                      {t("confess.heldTitle", "Thanks. Your confession is waiting for a quick check.")}
                    </span>{" "}
                    {heldReasonText(t, held.heldReason)} {t("confess.onlyYou", "Only you can see it for now.")}
                  </span>
                  <button
                    type="button"
                    onClick={() => setHeld(null)}
                    aria-label={t("confess.dismiss", "Dismiss")}
                    className="-mr-1 -mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-black/5"
                  >
                    <svg width="12" height="12" viewBox="0 0 16 16" fill="none" aria-hidden>
                      <path d="M4 4l8 8M12 4L4 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                    </svg>
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="px-5 py-5 sm:px-7">
            <p className="text-[14px] font-semibold text-[color:var(--color-text)]">
              {t("confess.blockedTitle", "You can't post on the wall right now")}
            </p>
            <p className="mt-1 text-[13px] leading-relaxed text-[color:var(--color-text-muted)]">
              {t(
                "confess.blockedBody",
                "A moderator has paused posting and commenting on the Confession Wall for your account. You can still read it. If you think this is a mistake, contact support.",
              )}
            </p>
          </div>
        )}
      </div>

      {/* Search, sort and "mine" */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="relative min-w-[180px] flex-1">
          <span className="sr-only">{t("confess.searchLabel", "Search confessions")}</span>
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
            placeholder={t("confess.searchPlaceholder", "Search confessions")}
            className="h-10 w-full rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] pl-9 pr-3.5 text-[13.5px] placeholder:text-[color:var(--color-text-subtle)] focus:border-[color:var(--color-brand)] focus:outline-none"
          />
        </label>
        <div
          role="group"
          aria-label={t("confess.sortLabel", "Sort confessions")}
          className="inline-flex h-10 items-center rounded-full border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-1"
        >
          {sorts.map((s) => (
            <button
              key={s.value}
              type="button"
              aria-pressed={sort === s.value}
              onClick={() => setSort(s.value)}
              className={
                "h-8 rounded-full px-3 text-[12.5px] font-medium transition-colors " +
                (sort === s.value
                  ? "bg-[color:var(--color-brand)] text-[color:var(--color-on-brand)]"
                  : "text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
              }
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          aria-pressed={mine}
          onClick={() => setMine((v) => !v)}
          className={
            "h-10 rounded-full border px-3.5 text-[12.5px] font-medium transition-colors " +
            (mine
              ? "border-[color:var(--color-brand)] bg-[color:var(--color-brand-tint)] text-[color:var(--color-brand-ink)]"
              : "border-[color:var(--color-border)] bg-[color:var(--color-surface)] text-[color:var(--color-text-muted)] hover:text-[color:var(--color-text)]")
          }
        >
          {t("confess.mine", "My confessions")}
        </button>
      </div>

      <CategoryTabs
        categories={categories}
        value={filter}
        onChange={setFilter}
        label={t("confess.categories", "Confession categories")}
      />

      {loading ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="animate-pulse rounded-[16px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] p-4"
            >
              <div className="mb-3 h-4 w-32 rounded bg-[color:var(--color-surface-muted)]" />
              <div className="mb-1.5 h-3.5 w-full rounded bg-[color:var(--color-surface-muted)]" />
              <div className="h-3.5 w-2/3 rounded bg-[color:var(--color-surface-muted)]" />
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-[16px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] py-14 text-center">
          <div className="mb-2 text-[26px]" aria-hidden>
            🕊️
          </div>
          {loadError ? (
            <>
              <p className="text-[15px] font-semibold text-[color:var(--color-text)]">
                {t("confess.loadFailed", "Couldn't load the wall.")}
              </p>
              <button
                type="button"
                onClick={() => void load()}
                className="mt-2 text-[13px] font-medium text-[color:var(--color-brand)] hover:underline"
              >
                {t("confess.retry", "Try again")}
              </button>
            </>
          ) : mine ? (
            <>
              <p className="text-[15px] font-semibold text-[color:var(--color-text)]">
                {t("confess.emptyMine", "You haven't posted a confession yet")}
              </p>
              <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
                {t("confess.emptyMineBlurb", "Whatever you post shows here, including any waiting for a check.")}
              </p>
            </>
          ) : filtered ? (
            <p className="text-[15px] font-semibold text-[color:var(--color-text)]">
              {t("confess.emptyFiltered", "No confessions match.")}
            </p>
          ) : (
            <>
              <p className="text-[15px] font-semibold text-[color:var(--color-text)]">
                {t("confess.empty", "Nothing on the wall yet")}
              </p>
              <p className="mt-1 text-[13px] text-[color:var(--color-text-muted)]">
                {t("confess.emptyBlurb", "Say the first thing. Someone else may be carrying the same.")}
              </p>
            </>
          )}
        </div>
      ) : (
        <div className={WALL}>
          {items.map((item, i) => (
            <ConfessionCard
              key={item.id}
              item={item}
              index={i}
              onReact={(type) => void react(item, type)}
              onEdit={() => setEditTarget(item)}
              onDelete={() => setDeleteTarget(item)}
              onNotice={notify}
            />
          ))}
        </div>
      )}

      {/* Outside the wall, or it lands at the foot of one column. */}
      {!loading && items.length > 0 && cursor && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="min-h-11 rounded-[12px] border border-[color:var(--color-border)] bg-[color:var(--color-surface)] px-5 text-[13.5px] font-medium text-[color:var(--color-text-muted)] hover:bg-[color:var(--color-surface-hover)] hover:text-[color:var(--color-text)] disabled:opacity-50"
          >
            {loadingMore ? t("confess.loading", "Loading…") : t("confess.showMore", "Show more")}
          </button>
        </div>
      )}
      {!loading && !cursor && items.length > 5 && (
        <p className="py-4 text-center text-[12px] text-[color:var(--color-text-subtle)]">
          {t("confess.allCaughtUp", "You're all caught up.")}
        </p>
      )}

      {editTarget && (
        <EditConfessionDialog
          item={editTarget}
          categories={categories.map((c) => ({ id: c.id, name: c.name, slug: c.slug, emoji: c.emoji ?? null }))}
          onClose={() => setEditTarget(null)}
          onSaved={(next) => {
            setItems((prev) => prev.map((i) => (i.id === next.id ? next : i)));
            setHeld((h) => (h?.id === next.id ? (next.status === "PENDING" ? next : null) : h));
            setEditTarget(null);
            notify(editedNotice(t, next));
          }}
        />
      )}

      {deleteTarget && (
        <ConfirmDialog
          title={t("confess.deleteTitle", "Delete this confession?")}
          message={t("confess.deleteBody", "It will be removed for good, with its comments.")}
          confirmLabel={t("confess.delete", "Delete")}
          cancelLabel={t("confess.cancel", "Cancel")}
          loading={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {toast}
    </SiteShell>
  );
}
