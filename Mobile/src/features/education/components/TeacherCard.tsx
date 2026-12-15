/**
 * A verified teacher in the directory: avatar, name with the verified mark,
 * headline, then where they are, what they teach, and their numbers.
 */
import { memo } from "react";
import { Pressable, View } from "react-native";
import { countryLabel } from "@/features/places";
import { useT } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Avatar, Icon, StatusPill, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { RatingLine } from "./Progress";

/** "🇵🇹 Portugal" or null. */
export function teacherCountry(c: Ed.Teacher["country"], locale: string): string | null {
  return c ? [c.emojiFlag, countryLabel(c, locale)].filter(Boolean).join(" ") : null;
}

export const TeacherCard = memo(function TeacherCard({ teacher, onPress }: { teacher: Ed.Teacher; onPress: () => void }) {
  const { colors, spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const country = teacherCountry(teacher.country, t.locale);
  const counts = [
    t.plural("mobile.edu.courseCount", teacher.publishedCourses, { one: "{count} course", other: "{count} courses" }),
    t.plural("mobile.edu.studentCount", teacher.studentCount, { one: "{count} student", other: "{count} students" }),
  ].join(" · ");

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t("mobile.edu.teacherA11y", "{name}, {headline}. Open", { name: teacher.name, headline: teacher.headline })}
      style={({ pressed }) => [card, { padding: spacing.lg - 2, gap: spacing.sm, transform: [{ scale: pressed ? 0.985 : 1 }] }]}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}>
        <Avatar uri={teacher.avatarUrl} name={teacher.name} size={48} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <AppText style={{ flexShrink: 1, fontSize: 16, lineHeight: 21, fontWeight: "700" }} numberOfLines={1}>
              {teacher.name}
            </AppText>
            <Icon name="verified" size={15} color={gold} />
          </View>
          {teacher.headline ? (
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }} numberOfLines={2}>
              {teacher.headline}
            </AppText>
          ) : null}
        </View>
      </View>
      {teacher.rating?.count || teacher.experienceYears !== null ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: spacing.md, rowGap: spacing.xs }}>
          <RatingLine rating={teacher.rating} hideEmpty />
          {teacher.experienceYears !== null && teacher.experienceYears !== undefined ? (
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {t.plural("mobile.edu.experienceYears", teacher.experienceYears, { one: "{count} year teaching", other: "{count} years teaching" })}
            </AppText>
          ) : null}
        </View>
      ) : null}
      {teacher.subjects ? (
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.xs + 2 }}>
          <Icon name="menu-book" size={15} color={colors.textMuted} />
          <AppText style={{ flex: 1, fontSize: 13.5, lineHeight: 18 }} numberOfLines={2}>
            {teacher.subjects}
          </AppText>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <AppText tone="muted" style={{ flexShrink: 1, fontSize: 13, lineHeight: 18 }}>
          {[country, counts].filter(Boolean).join(" · ")}
        </AppText>
        {teacher.worksWithChildren ? <StatusPill label={t("mobile.edu.worksWithChildren", "Verified to teach children")} emoji="🧒" color={statusColors.success} /> : null}
      </View>
    </Pressable>
  );
});
