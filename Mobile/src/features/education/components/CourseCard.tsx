/**
 * One course in a list (catalogue, My learning, a teacher's page, My courses).
 * Category on top with the level (and the status on your own courses), then
 * the title, summary and cover, and teacher · next class · classes · students.
 * The price ("Free" or e.g. "$25") sits with the pills.
 */
import { memo, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { Cover } from "@/features/content";
import { useT } from "@/lib/i18n";
import { statusColors, useArea, useTheme } from "@/theme";
import { AppText, Emoji, Icon, StatusPill, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { classDay, coursePrice } from "../format";
import { AUDIENCE, COURSE_STATUS, LEVEL } from "../labels";
import { RatingLine } from "./Progress";

export interface CourseCardProps {
  item: Ed.CourseCard;
  onPress: () => void;
  /** Show the status pill (the teacher's own list). Otherwise it only shows when the course isn't published. */
  showStatus?: boolean;
  /** Leave out the teacher's name (on the teacher's own page). */
  hideTeacher?: boolean;
  /** Who in the family is on the course (My learning), e.g. "You, Mia". */
  learners?: string;
  /** How much learning material the course has (My learning); shown when above 0. */
  materialCount?: number;
  /** Extra content at the bottom of the card (My learning: each learner's progress). */
  footer?: ReactNode;
}

export const CourseCard = memo(function CourseCard({ item, onPress, showStatus, hideTeacher, learners, materialCount, footer }: CourseCardProps) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const a = useArea("library");
  const t = useT();
  const status = COURSE_STATUS[item.status];
  const audience = AUDIENCE[item.audience];
  const statusShown = showStatus || item.status !== "PUBLISHED";

  const students = item.maxStudents
    ? t("mobile.edu.studentsOf", "{count}/{max} students", { count: t.number(item.enrollmentCount), max: t.number(item.maxStudents) })
    : t.plural("mobile.edu.studentCount", item.enrollmentCount, { one: "{count} student", other: "{count} students" });
  const classes = t.plural("mobile.edu.classCount", item.sessionCount, { one: "{count} class", other: "{count} classes" });
  const next = item.nextSessionAt ? t("mobile.edu.nextClass", "Next: {when}", { when: classDay(t, item.nextSessionAt) }) : null;
  const meta = [hideTeacher ? null : item.teacher.name, next, classes, students].filter(Boolean).join(" · ");
  const forWhom = learners ? t("mobile.edu.family.learningFor", "For {names}", { names: learners }) : null;
  const materials = materialCount
    ? t.plural("mobile.edu.materials.cardCount", materialCount, { one: "{count} piece of learning material", other: "{count} pieces of learning material" })
    : null;
  const paid = item.priceCents > 0;
  const price = coursePrice(t, item.priceCents, item.currency);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.edu.cardA11y", "{title}, by {teacher}. {meta}. Open", { title: item.title, teacher: item.teacher.name, meta: [price, item.rating?.count && item.rating.average !== null ? t("mobile.edu.reviews.ratedShort", "rated {average} out of 5", { average: t.number(item.rating.average) }) : null, forWhom, materials, meta].filter(Boolean).join(". ") })}
      style={({ pressed }) => [card, { padding: spacing.lg - 2, gap: spacing.sm, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.sm + 2, rowGap: spacing.xs }}>
        {item.category ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
            {item.category.emoji ? (
              <Emoji size={16} color={gold}>
                {item.category.emoji}
              </Emoji>
            ) : null}
            <AppText numberOfLines={1} style={{ flexShrink: 1, color: gold, fontSize: 12, lineHeight: 16, fontWeight: "600", letterSpacing: 2, textTransform: "uppercase" }}>
              {item.category.name}
            </AppText>
          </View>
        ) : null}
        <StatusPill label={price} color={paid ? statusColors.gold : statusColors.success} />
        <StatusPill label={t.msg(LEVEL[item.level])} color={statusColors.neutral} />
        {item.isOneToOne ? <StatusPill label={t("mobile.edu.oneToOne", "One-to-one")} color={statusColors.gold} /> : null}
        {item.audience !== "ADULTS" ? <StatusPill label={t.msg(audience.label)} emoji={audience.emoji} color={statusColors.gold} /> : null}
        {statusShown ? <StatusPill label={t.msg(status.label)} color={status.color} /> : null}
        {item.enrolled ? <StatusPill label={t("mobile.edu.enrolledPill", "Enrolled")} color={statusColors.success} /> : null}
        {item.isFull && !item.enrolled ? <StatusPill label={t("mobile.edu.fullPill", "Full")} color={statusColors.warning} /> : null}
      </View>

      <View style={{ flexDirection: "row", gap: spacing.md }}>
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText style={{ fontSize: 16, lineHeight: 21, fontWeight: "700" }} numberOfLines={3}>
            {item.title}
          </AppText>
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }} numberOfLines={3}>
            {item.summary}
          </AppText>
        </View>
        <Cover uri={item.coverUrl} emoji={item.category?.emoji || "📚"} palette={a} size={76} thumb fallback={item.id} />
      </View>

      <RatingLine rating={item.rating} hideEmpty />

      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }} numberOfLines={2}>
        {meta}
      </AppText>

      {forWhom ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs + 2 }}>
          <Icon name="group" size={15} color={colors.textMuted} />
          <AppText style={{ flex: 1, fontSize: 13, lineHeight: 18, fontWeight: "600" }} numberOfLines={2}>
            {forWhom}
          </AppText>
        </View>
      ) : null}

      {materials ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs + 2 }}>
          <Icon name="folder-open" size={15} color={colors.textMuted} />
          <AppText tone="muted" style={{ flex: 1, fontSize: 13, lineHeight: 18 }} numberOfLines={1}>
            {materials}
          </AppText>
        </View>
      ) : null}
      {footer}
    </Pressable>
  );
});
