/**
 * A course's reviews (Education part 7), on the course page:
 *   GET    /api/user/education/courses/[id]/reviews?cursor= → ReviewsResponse
 *   POST   …/reviews { rating, body? } (write or change yours) · DELETE …/reviews
 *   POST   …/reviews/[reviewId]/reply { reply } (the teacher)
 *
 * Top to bottom: the average with a five-to-one star breakdown, your own
 * review (or "Rate this course" once you've had a class: the server says
 * when through `reviewBlockedReason`), then the reviews with the teacher's
 * replies and "Show more". The teacher can reply to each one.
 */
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { timeAgo } from "@/lib/utils/time-ago";
import { useTheme } from "@/theme";
import { AppText, Avatar, Button, GroupHeading, ProgressBar, Skeleton, TextField, promptText, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useDeleteReview, useReplyReview, useReviews, useSaveReview } from "../api";
import { StarPicker, Stars } from "./Progress";

const BODY_MAX = 2000;
const REPLY_MAX = 1500;

export function CourseReviews({ courseId, slug }: { courseId: string; slug: string }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useReviews(slug || courseId);
  const first = q.first;

  if (!first) {
    return (
      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.reviews.heading", "Reviews")} />
        {q.isError ? (
          <AppText variant="caption" tone="muted">
            {errorMessage(q.error)}
          </AppText>
        ) : (
          <Skeleton height={96} rounded={16} />
        )}
      </View>
    );
  }

  const others = q.items.filter((r) => !r.mine);
  return (
    <View style={{ gap: spacing.md }}>
      <GroupHeading label={t("mobile.edu.reviews.heading", "Reviews")} count={first.summary.count || undefined} />
      <Summary summary={first.summary} />
      {!first.isTeacher ? <MyReview slug={slug || courseId} data={first} /> : null}
      {others.length ? (
        <View style={[card, { paddingHorizontal: spacing.md + 2 }]}>
          {others.map((r, i) => (
            <ReviewRow key={r.id} review={r} slug={slug || courseId} isTeacher={first.isTeacher} divider={i < others.length - 1} />
          ))}
        </View>
      ) : !first.summary.count ? (
        <AppText variant="caption" tone="muted">
          {first.isTeacher
            ? t("mobile.edu.reviews.emptyTeacher", "No reviews yet. Students can rate the course once a class has taken place.")
            : t("mobile.edu.reviews.empty", "No reviews yet.")}
        </AppText>
      ) : null}
      {q.hasNextPage ? (
        <Button
          title={t("mobile.edu.reviews.more", "Show more reviews")}
          variant="secondary"
          size="sm"
          loading={q.isFetchingNextPage}
          onPress={() => void q.fetchNextPage()}
          style={{ alignSelf: "flex-start" }}
        />
      ) : null}
    </View>
  );
}

/** "4.5" with stars and the count, and a bar per star level. */
function Summary({ summary }: { summary: Ed.ReviewsResponse["summary"] }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  if (!summary.count || summary.average === null) return null;
  const most = Math.max(1, ...summary.breakdown);
  return (
    <View style={[card, { padding: spacing.lg - 2, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.lg }]}>
      <View style={{ alignItems: "center", gap: 2, minWidth: 96 }}>
        <AppText style={{ fontSize: 34, lineHeight: 40, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{t.number(summary.average)}</AppText>
        <Stars value={summary.average} size={16} />
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {t.plural("mobile.edu.reviews.count", summary.count, { one: "{count} review", other: "{count} reviews" })}
        </AppText>
      </View>
      <View style={{ flex: 1, minWidth: 160, gap: 5 }}>
        {[5, 4, 3, 2, 1].map((n) => {
          const c = summary.breakdown[n - 1] ?? 0;
          return (
            <View key={n} style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <AppText tone="muted" style={{ width: 14, fontSize: 12.5, lineHeight: 16, fontVariant: ["tabular-nums"] }}>
                {t.number(n)}
              </AppText>
              <View style={{ flex: 1 }}>
                <ProgressBar
                  value={c / most}
                  height={6}
                  accessibilityLabel={t("mobile.edu.reviews.breakdownA11y", "{stars} stars: {count}", { stars: t.number(n), count: t.number(c) })}
                />
              </View>
              <AppText tone="muted" style={{ width: 28, textAlign: "right", fontSize: 12.5, lineHeight: 16, fontVariant: ["tabular-nums"] }}>
                {t.number(c)}
              </AppText>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Your review: rate, change or remove it, or why you can't yet. */
function MyReview({ slug, data }: { slug: string; data: Ed.ReviewsResponse }) {
  const { colors, spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const save = useSaveReview(slug);
  const del = useDeleteReview(slug);
  const mine = data.mine;
  const [editing, setEditing] = useState(false);
  const [rating, setRating] = useState(mine?.rating ?? 0);
  const [body, setBody] = useState(mine?.body ?? "");
  const [error, setError] = useState<string | null>(null);

  if (data.reviewBlockedReason && !mine) {
    return (
      <AppText variant="caption" tone="muted">
        {data.reviewBlockedReason}
      </AppText>
    );
  }

  const open = !mine || editing;
  const submit = () => {
    if (!rating || save.isPending) return;
    setError(null);
    save.mutate(
      { rating, body: body.trim() || null },
      {
        onSuccess: () => {
          setEditing(false);
          toast(mine ? t("mobile.edu.reviews.updated", "Review updated.") : t("mobile.edu.reviews.thanks", "Thank you for your review."), "success");
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };
  const remove = async () => {
    const ok = await confirmAction({
      title: t("mobile.edu.reviews.deleteTitle", "Remove your review?"),
      message: t("mobile.edu.reviews.deleteMessage", "Your rating and words are removed. You can review the course again later."),
      confirmText: t("mobile.edu.reviews.delete", "Remove"),
      destructive: true,
    });
    if (!ok) return;
    del.mutate(undefined, {
      onSuccess: () => {
        setRating(0);
        setBody("");
        toast(t("mobile.edu.reviews.deleted", "Review removed."), "success");
      },
      onError: (err) => toast(errorMessage(err), "error"),
    });
  };

  if (!open && mine) {
    return (
      <View style={[card, { padding: spacing.lg - 2, gap: spacing.sm }]}>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>{t("mobile.edu.reviews.yours", "Your review")}</AppText>
        <Stars value={mine.rating} size={18} />
        {mine.body ? (
          <AppText selectable style={{ fontSize: 14.5, lineHeight: 21 }}>
            {mine.body}
          </AppText>
        ) : null}
        {mine.reply ? <Reply text={mine.reply} /> : null}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button
            title={t("mobile.edu.reviews.edit", "Change")}
            icon="edit"
            variant="secondary"
            size="xs"
            onPress={() => {
              setRating(mine.rating);
              setBody(mine.body ?? "");
              setEditing(true);
            }}
          />
          <Button title={t("mobile.edu.reviews.delete", "Remove")} icon="delete-outline" variant="secondary" size="xs" loading={del.isPending} onPress={() => void remove()} />
        </View>
      </View>
    );
  }

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <View style={{ gap: 2 }}>
        <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700" }}>
          {mine ? t("mobile.edu.reviews.editTitle", "Change your review") : t("mobile.edu.reviews.rateTitle", "Rate this course")}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.reviews.rateHint", "Your name shows with your review. The teacher can reply.")}
        </AppText>
      </View>
      <StarPicker value={rating} onChange={setRating} disabled={save.isPending} />
      {rating ? (
        <TextField
          label={t("mobile.edu.reviews.bodyLabel", "What was it like? (optional)")}
          value={body}
          onChangeText={(v) => setBody(v.slice(0, BODY_MAX))}
          multiline
          hint={`${t.number(body.length)} / ${t.number(BODY_MAX)}`}
          style={{ minHeight: 90 }}
        />
      ) : null}
      {error ? (
        <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.danger }} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : null}
      {rating ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          <Button title={mine ? t("mobile.edu.reviews.save", "Save review") : t("mobile.edu.reviews.post", "Post review")} icon="check" size="sm" loading={save.isPending} onPress={submit} />
          {mine ? <Button title={t("mobile.edu.cancel", "Cancel")} variant="secondary" size="sm" disabled={save.isPending} onPress={() => setEditing(false)} /> : null}
        </View>
      ) : null}
    </View>
  );
}

/** The teacher's reply, set in under the review. */
function Reply({ text }: { text: string }) {
  const { colors, spacing, radius, scheme, gold } = useTheme();
  const t = useT();
  return (
    <View
      style={{
        gap: 2,
        padding: spacing.sm + 2,
        borderRadius: radius.md,
        borderLeftWidth: 3,
        borderLeftColor: gold,
        backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.04)" : colors.surfaceAlt,
      }}
    >
      <AppText style={{ fontSize: 12.5, lineHeight: 17, fontWeight: "700" }}>{t("mobile.edu.reviews.teacherReply", "Reply from the teacher")}</AppText>
      <AppText selectable style={{ fontSize: 14, lineHeight: 20 }}>
        {text}
      </AppText>
    </View>
  );
}

function ReviewRow({ review: r, slug, isTeacher, divider }: { review: Ed.Review; slug: string; isTeacher: boolean; divider: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const reply = useReplyReview(slug);

  const answer = async () => {
    const text = await promptText({
      title: r.reply ? t("mobile.edu.reviews.editReplyTitle", "Change your reply") : t("mobile.edu.reviews.replyTitle", "Reply to {name}", { name: r.author.name }),
      message: t("mobile.edu.reviews.replyMessage", "Your reply shows under the review for everyone. Leave it empty to remove it."),
      initial: r.reply ?? "",
      multiline: true,
      maxLength: REPLY_MAX,
      confirmText: t("mobile.edu.reviews.replySave", "Save reply"),
    });
    if (text === null) return;
    reply.mutate(
      { reviewId: r.id, reply: text.trim() },
      {
        onSuccess: () => toast(text.trim() ? t("mobile.edu.reviews.replied", "Reply saved.") : t("mobile.edu.reviews.replyRemoved", "Reply removed."), "success"),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  return (
    <View
      style={{
        gap: spacing.xs + 2,
        paddingVertical: spacing.md - 2,
        borderBottomWidth: divider ? 1 : 0,
        borderBottomColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm + 2 }}>
        <Avatar uri={r.author.avatarUrl} name={r.author.name} size={34} />
        <View style={{ flex: 1, gap: 2 }}>
          <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={1}>
            {r.author.name}
          </AppText>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
            <View accessible accessibilityLabel={t.plural("mobile.edu.reviews.starsA11y", r.rating, { one: "{count} star", other: "{count} stars" })}>
              <Stars value={r.rating} size={13} />
            </View>
            <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 16 }}>
              {timeAgo(r.createdAt)}
            </AppText>
          </View>
        </View>
      </View>
      {r.body ? (
        <AppText selectable style={{ fontSize: 14.5, lineHeight: 21 }}>
          {r.body}
        </AppText>
      ) : null}
      {r.reply ? <Reply text={r.reply} /> : null}
      {isTeacher ? (
        <Button
          title={r.reply ? t("mobile.edu.reviews.editReply", "Change reply") : t("mobile.edu.reviews.reply", "Reply")}
          icon="reply"
          variant="ghost"
          size="xs"
          loading={reply.isPending}
          onPress={() => void answer()}
          style={{ alignSelf: "flex-start" }}
        />
      ) : null}
    </View>
  );
}
