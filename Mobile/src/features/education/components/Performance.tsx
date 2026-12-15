/**
 * How a course is doing (its teacher): GET /api/user/education/courses/[id]/performance.
 * Students, classes held, average attendance and rating as figures; then
 * the students in detail, each class's turnout and chat, each assignment's
 * hand-ins and average mark, and the money (after refunds, before the
 * payout fee). Loaded when opened.
 */
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, SkeletonRow, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useCoursePerformance } from "../api";
import { coursePrice, dayLabel } from "../format";

const FIRST_CLASSES = 5;

/** An amount of money, "$0" included (coursePrice says "Free" for 0). */
function amount(t: TFunction, cents: number, currency: string): string {
  if (cents > 0) return coursePrice(t, cents, currency);
  try {
    return new Intl.NumberFormat(t.locale, { style: "currency", currency: (currency || "usd").toUpperCase(), maximumFractionDigits: 0 }).format(0);
  } catch {
    return `0 ${(currency || "usd").toUpperCase()}`;
  }
}

export function PerformanceCard({ courseId, paid }: { courseId: string; paid: boolean }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const [open, setOpen] = useState(false);
  const q = useCoursePerformance(courseId, open);

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md }]}>
      <View style={{ gap: 2 }}>
        <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
          {t("mobile.edu.perf.title", "How it's going")}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
          {t("mobile.edu.perf.intro", "Students, attendance, work handed in, rating and money.")}
        </AppText>
      </View>
      <View style={{ flexDirection: "row" }}>
        <Button
          title={open ? t("mobile.edu.perf.hide", "Hide") : t("mobile.edu.perf.show", "See performance")}
          icon={open ? "expand-less" : "poll"}
          variant="secondary"
          size="sm"
          onPress={() => setOpen((x) => !x)}
        />
      </View>
      {!open ? null : q.data ? (
        <Body p={q.data} paid={paid} />
      ) : q.isError ? (
        <View style={{ gap: spacing.sm }}>
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {errorMessage(q.error)}
          </AppText>
          <View style={{ flexDirection: "row" }}>
            <Button title={t("mobile.edu.work.retry", "Try again")} variant="secondary" size="xs" onPress={() => void q.refetch()} />
          </View>
        </View>
      ) : (
        <View style={{ gap: spacing.sm }} accessible accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
          <SkeletonRow />
          <SkeletonRow />
        </View>
      )}
    </View>
  );
}

/** One figure: a big value and a label under it. Tiles wrap two (or more) to a row. */
function Figure({ value, label }: { value: string; label: string }) {
  const { colors, spacing, radius, scheme } = useTheme();
  return (
    <View
      accessible
      accessibilityLabel={`${value}, ${label}`}
      style={{
        flexGrow: 1,
        flexBasis: 120,
        gap: 2,
        padding: spacing.md,
        borderRadius: radius.md,
        backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.05)" : colors.surfaceAlt,
      }}
    >
      <AppText style={{ fontSize: 20, lineHeight: 26, fontWeight: "700", fontVariant: ["tabular-nums"] }} numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </AppText>
      <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
        {label}
      </AppText>
    </View>
  );
}

function SubHeading({ label }: { label: string }) {
  const { spacing } = useTheme();
  return (
    <AppText accessibilityRole="header" style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", marginTop: spacing.xs }}>
      {label}
    </AppText>
  );
}

function Body({ p, paid }: { p: Ed.PerformanceResponse; paid: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const [allClasses, setAllClasses] = useState(false);
  const line = scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border;
  const held = p.classes.list.filter((c) => c.held);
  const classes = allClasses ? held : held.slice(0, FIRST_CLASSES);
  const s = p.students;
  const money = (cents: number) => amount(t, cents, p.currency);
  const e = p.earnings;
  const showMoney = paid || e.fees.count > 0 || e.donations.count > 0 || e.refunded.count > 0;

  const studentFacts = [
    t.plural("mobile.edu.perf.ever", s.everEnrolled, { one: "{count} enrolled so far", other: "{count} enrolled so far" }),
    s.children ? t.plural("mobile.edu.perf.children", s.children, { one: "{count} child", other: "{count} children" }) : null,
    s.paid ? t.plural("mobile.edu.perf.paid", s.paid, { one: "{count} paid place", other: "{count} paid places" }) : null,
    s.left ? t.plural("mobile.edu.perf.left", s.left, { one: "{count} left", other: "{count} left" }) : null,
    s.removed ? t.plural("mobile.edu.perf.removed", s.removed, { one: "{count} removed", other: "{count} removed" }) : null,
  ].filter(Boolean);

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
        <Figure value={t.number(s.active)} label={t("mobile.edu.perf.students", "Students now")} />
        <Figure value={t("mobile.edu.perf.ofN", "{n} of {total}", { n: t.number(p.classes.held), total: t.number(p.classes.total) })} label={t("mobile.edu.perf.held", "Classes held")} />
        <Figure
          value={p.classes.averageAttendance === null ? "–" : t("mobile.edu.perf.pct", "{n}%", { n: t.number(p.classes.averageAttendance) })}
          label={t("mobile.edu.perf.attendance", "Average attendance")}
        />
        <Figure
          value={p.rating.average === null || !p.rating.count ? "–" : t.number(p.rating.average, { maximumFractionDigits: 1 })}
          label={p.rating.count ? t.plural("mobile.edu.perf.rating", p.rating.count, { one: "Rating, {count} review", other: "Rating, {count} reviews" }) : t("mobile.edu.perf.noRating", "No reviews yet")}
        />
      </View>
      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
        {studentFacts.join(" · ")}
      </AppText>

      {held.length ? (
        <>
          <SubHeading label={t("mobile.edu.perf.classes", "Classes held")} />
          <View>
            {classes.map((c, i) => (
              <View key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: spacing.sm + 1, borderTopWidth: i ? 1 : 0, borderTopColor: line }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                    {c.title}
                  </AppText>
                  <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                    {[
                      dayLabel(t, c.startsAt),
                      c.messages ? t.plural("mobile.edu.perf.messages", c.messages, { one: "{count} chat message", other: "{count} chat messages" }) : null,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </AppText>
                </View>
                <AppText style={{ fontSize: 13.5, lineHeight: 18, fontWeight: "600", fontVariant: ["tabular-nums"] }}>
                  {t.plural("mobile.edu.perf.joined", c.attended, { one: "{count} joined", other: "{count} joined" })}
                </AppText>
              </View>
            ))}
          </View>
          {held.length > FIRST_CLASSES ? (
            <View style={{ flexDirection: "row" }}>
              <Button
                title={allClasses ? t("mobile.edu.work.showLess", "Show less") : t("mobile.edu.report.showAll", "Show all {count}", { count: t.number(held.length) })}
                variant="ghost"
                size="xs"
                onPress={() => setAllClasses((x) => !x)}
              />
            </View>
          ) : null}
        </>
      ) : null}

      {p.assignments.length ? (
        <>
          <SubHeading label={t("mobile.edu.work.title", "Assignments")} />
          <View>
            {p.assignments.map((a, i) => (
              <View key={a.id} style={{ gap: 2, paddingVertical: spacing.sm + 1, borderTopWidth: i ? 1 : 0, borderTopColor: line }}>
                <AppText style={{ fontSize: 14, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
                  {a.title}
                </AppText>
                <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                  {[
                    a.kind === "QUIZ" ? t("mobile.edu.work.kindQuiz", "Quiz") : t("mobile.edu.work.kindAssignment", "Assignment"),
                    a.kind === "QUIZ"
                      ? t.plural("mobile.edu.perf.answered", a.submitted, { one: "{count} answered", other: "{count} answered" })
                      : t("mobile.edu.perf.handedIn", "{submitted} handed in, {reviewed} marked", { submitted: t.number(a.submitted), reviewed: t.number(a.reviewed) }),
                    a.averageScore !== null ? t("mobile.edu.progress.average", "Average mark {score}%", { score: t.number(a.averageScore) }) : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </AppText>
              </View>
            ))}
          </View>
        </>
      ) : null}

      {showMoney ? (
        <>
          <SubHeading label={t("mobile.edu.perf.money", "Money")} />
          <View>
            <MoneyRow label={t.plural("mobile.edu.perf.fees", e.fees.count, { one: "Course fees ({count} place)", other: "Course fees ({count} places)" })} value={money(e.fees.cents)} first />
            <MoneyRow label={t.plural("mobile.edu.perf.donations", e.donations.count, { one: "Donations ({count})", other: "Donations ({count})" })} value={money(e.donations.cents)} />
            {e.refunded.count ? (
              <MoneyRow label={t.plural("mobile.edu.perf.refunded", e.refunded.count, { one: "Refunded ({count})", other: "Refunded ({count})" })} value={money(e.refunded.cents)} muted />
            ) : null}
          </View>
          <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
            {t("mobile.edu.perf.moneyNote", "After refunds, before the payout fee.")}
          </AppText>
        </>
      ) : null}
    </View>
  );
}

function MoneyRow({ label, value, first, muted }: { label: string; value: string; first?: boolean; muted?: boolean }) {
  const { colors, spacing, scheme } = useTheme();
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: spacing.md,
        paddingVertical: spacing.sm + 1,
        borderTopWidth: first ? 0 : 1,
        borderTopColor: scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border,
      }}
    >
      <AppText tone={muted ? "muted" : undefined} style={{ flex: 1, fontSize: 14, lineHeight: 19 }}>
        {label}
      </AppText>
      <AppText tone={muted ? "muted" : undefined} style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", fontVariant: ["tabular-nums"] }}>
        {value}
      </AppText>
    </View>
  );
}
