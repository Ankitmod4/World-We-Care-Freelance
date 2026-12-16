/**
 * Small shared pieces for Education parts 7–10:
 *   • Stars / StarPicker / RatingLine: learners' 1–5 star ratings (read-only
 *     row, a tappable picker, and "4.5 · 12 reviews" for cards and headers);
 *   • ProgressBlock: one learner's progress in a course (how far through,
 *     classes attended out of those held, work done, average mark, status).
 */
import { Pressable, View } from "react-native";
import { msg, useT, type Msg } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Icon, ProgressBar, StatusPill } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

/** Five stars, filled up to `value` to the nearest half star (a half is a filled star clipped over an outline). */
export function Stars({ value, size = 15, color }: { value: number; size?: number; color?: string }) {
  const { gold } = useTheme();
  const c = color ?? gold;
  const halves = Math.round(value * 2);
  return (
    <View style={{ flexDirection: "row", gap: 1 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {[1, 2, 3, 4, 5].map((n) => {
        const fill = Math.max(0, Math.min(2, halves - (n - 1) * 2)); // 0, 1 (half) or 2 (full)
        if (fill !== 1) return <Icon key={n} name={fill === 2 ? "star" : "star-outline"} size={size} color={c} />;
        return (
          <View key={n} style={{ width: size, height: size }}>
            <Icon name="star-outline" size={size} color={c} />
            <View style={{ position: "absolute", left: 0, top: 0, width: size / 2, height: size, overflow: "hidden" }}>
              <Icon name="star" size={size} color={c} />
            </View>
          </View>
        );
      })}
    </View>
  );
}

/** Tap a star to rate 1–5. */
export function StarPicker({ value, onChange, disabled }: { value: number; onChange: (n: number) => void; disabled?: boolean }) {
  const { gold, colors } = useTheme();
  const t = useT();
  return (
    <View style={{ flexDirection: "row", gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={t("mobile.edu.reviews.ratingLabel", "Your rating")}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Pressable
          key={n}
          onPress={() => onChange(n)}
          disabled={disabled}
          hitSlop={4}
          accessibilityRole="radio"
          accessibilityState={{ checked: value === n, disabled }}
          accessibilityLabel={t.plural("mobile.edu.reviews.starsA11y", n, { one: "{count} star", other: "{count} stars" })}
          style={({ pressed }) => ({ padding: 2, opacity: pressed ? 0.6 : 1 })}
        >
          <Icon name={n <= value ? "star" : "star-outline"} size={32} color={n <= value ? gold : colors.textMuted} />
        </Pressable>
      ))}
    </View>
  );
}

/** "★ 4.5 · 12 reviews", or "No reviews yet" (or nothing, with `hideEmpty`). */
export function RatingLine({ rating, size = 13, hideEmpty }: { rating: Ed.Rating | null | undefined; size?: number; hideEmpty?: boolean }) {
  const { gold } = useTheme();
  const t = useT();
  if (!rating || !rating.count || rating.average === null) {
    if (hideEmpty) return null;
    return (
      <AppText tone="muted" style={{ fontSize: size, lineHeight: size + 5 }}>
        {t("mobile.edu.reviews.none", "No reviews yet")}
      </AppText>
    );
  }
  const reviews = t.plural("mobile.edu.reviews.count", rating.count, { one: "{count} review", other: "{count} reviews" });
  return (
    <View
      accessible
      accessibilityLabel={t("mobile.edu.reviews.ratingA11y", "Rated {average} out of 5 from {reviews}", { average: t.number(rating.average), reviews })}
      style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 1 }}
    >
      <Icon name="star" size={size + 2} color={gold} />
      <AppText style={{ fontSize: size, lineHeight: size + 5, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{t.number(rating.average)}</AppText>
      <AppText tone="muted" style={{ fontSize: size, lineHeight: size + 5, flexShrink: 1 }} numberOfLines={1}>
        · {reviews}
      </AppText>
    </View>
  );
}

export const COMPLETION: Record<Ed.CompletionStatus, { label: Msg; color: string }> = {
  NOT_STARTED: { label: msg("mobile.edu.progress.notStarted", "Not started"), color: statusColors.neutral },
  IN_PROGRESS: { label: msg("mobile.edu.progress.inProgress", "In progress"), color: statusColors.gold },
  COMPLETED: { label: msg("mobile.edu.progress.completed", "Completed"), color: statusColors.success },
  ENDED: { label: msg("mobile.edu.progress.ended", "Ended, not completed"), color: statusColors.warning },
};

/** A place on a course: still on it, left, or taken off by the teacher. */
export const ENROLLMENT_STATUS: Record<Ed.EnrollmentStatus, { label: Msg; color: string }> = {
  ACTIVE: { label: msg("mobile.edu.progress.enrolled", "Enrolled"), color: statusColors.success },
  CANCELLED: { label: msg("mobile.edu.progress.left", "Left"), color: statusColors.neutral },
  REMOVED: { label: msg("mobile.edu.progress.removed", "Removed"), color: statusColors.danger },
};

/** One learner's progress: status, a bar (how far through), then the counts. `name` titles it (a child). */
export function ProgressBlock({ progress: p, name }: { progress: Ed.Progress; name?: string | null }) {
  const { spacing } = useTheme();
  const t = useT();
  const status = COMPLETION[p.status];
  const facts = [
    p.classesHeld
      ? t.plural("mobile.edu.progress.attendedOf", p.classesHeld, { one: "Attended {attended} of {count} class", other: "Attended {attended} of {count} classes" }, { attended: t.number(p.attended) })
      : p.classesTotal || !p.lessonsTotal
        ? t.plural("mobile.edu.progress.classesAhead", p.classesTotal, { one: "{count} class ahead", other: "{count} classes ahead" })
        : null,
    p.lessonsTotal ? t("mobile.edu.progress.lessons", "{done} of {total} lessons done", { done: t.number(p.lessonsDone), total: t.number(p.lessonsTotal) }) : null,
    p.assignmentsTotal ? t("mobile.edu.progress.work", "{done} of {total} assignments done", { done: t.number(p.assignmentsDone), total: t.number(p.assignmentsTotal) }) : null,
    p.averageScore !== null ? t("mobile.edu.progress.average", "Average mark {score}%", { score: t.number(p.averageScore) }) : null,
  ].filter(Boolean);
  return (
    <View style={{ gap: spacing.xs + 2 }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.sm }}>
        {name ? (
          <AppText style={{ fontSize: 13.5, lineHeight: 18, fontWeight: "600", flexShrink: 1 }} numberOfLines={1}>
            {name}
          </AppText>
        ) : null}
        <StatusPill label={t.msg(status.label)} color={status.color} />
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17, marginLeft: "auto", fontVariant: ["tabular-nums"] }}>
          {t("mobile.edu.progress.percent", "{percent}% through", { percent: t.number(p.percent) })}
        </AppText>
      </View>
      <ProgressBar
        value={p.percent / 100}
        accessibilityLabel={t("mobile.edu.progress.barA11y", "{percent}% through the course", { percent: t.number(p.percent) })}
      />
      {facts.length ? (
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {facts.join(" · ")}
        </AppText>
      ) : null}
    </View>
  );
}
