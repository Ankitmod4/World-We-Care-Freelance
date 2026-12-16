/**
 * One-to-one booking pieces (worldwecare.com/src/lib/course-booking.ts):
 *
 *  - useBookingFields + BookingFields: "One-to-one: students book times
 *    with you" and the class length, in the course form.
 *  - BookingCourseCard: on a bookable course page (and the manage page).
 *    Enrolled learners get "Book a one-to-one class" (their requests
 *    waiting in the subtitle); the teacher gets the inbox and availability;
 *    anyone else is told how it works.
 *  - TeachBookingRows: the two rows on Your teaching.
 *  - BookingItem: one request with its actions, for the inbox and the
 *    learner's booking screen. Times are in the device's zone.
 */
import { useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { statusColors, useTheme } from "@/theme";
import { AppText, Button, Chip, GroupHeading, ListRow, StatusPill, promptText, toast, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { SwitchCard } from "@/features/money/components/CauseKit";
import { bookingRoutes, useBookingAction, useBookingInbox, useCourseBookings } from "../booking";
import { classWhen, durationLabel } from "../format";

export const BOOKING_LENGTHS = [30, 45, 60, 90, 120];

/* ── the course form ───────────────────────────────────────── */

export interface BookingFieldsState {
  bookable: boolean;
  setBookable: (v: boolean) => void;
  minutes: number;
  setMinutes: (v: number) => void;
  /** The form changed these from the saved course. */
  dirty: boolean;
  /** For a new course: spread into the create body. */
  body: { bookable: boolean; bookingMinutes: number | null };
  /** For an edit: only what changed. */
  patch: Partial<Ed.CourseInput>;
}

export function useBookingFields(editing?: Ed.CourseDetail): BookingFieldsState {
  const [bookable, setBookable] = useState(editing?.bookable ?? false);
  const [minutes, setMinutes] = useState(editing?.bookingMinutes ?? 60);
  const bookingMinutes = bookable ? minutes : null;
  const changedOn = !!editing && bookable !== editing.bookable;
  const changedLength = !!editing && bookable && minutes !== editing.bookingMinutes;
  return {
    bookable,
    setBookable,
    minutes,
    setMinutes,
    dirty: changedOn || changedLength,
    body: { bookable, bookingMinutes },
    patch: changedOn || changedLength ? { bookable, bookingMinutes } : {},
  };
}

export function BookingFields({ state }: { state: BookingFieldsState }) {
  const { spacing } = useTheme();
  const t = useT();
  return (
    <View style={{ gap: spacing.sm + 2 }}>
      <GroupHeading label={t("mobile.edu.book.formHeading", "One-to-one bookings")} />
      <SwitchCard
        label={t("mobile.edu.book.formToggle", "One-to-one: students book times with you")}
        hint={
          state.bookable
            ? t("mobile.edu.book.formOn", "Enrolled students pick a time from your weekly availability, and you accept or decline. No dated classes needed to send it for review.")
            : t("mobile.edu.book.formOff", "Classes happen at the times you schedule.")
        }
        value={state.bookable}
        onValueChange={state.setBookable}
      />
      {state.bookable ? (
        <>
          <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
            {t("mobile.edu.book.formLength", "Length of a class")}
          </AppText>
          <View accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {BOOKING_LENGTHS.map((m) => (
              <Chip key={m} label={durationLabel(t, m)} active={state.minutes === m} onPress={() => state.setMinutes(m)} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

/* ── course page and manage page ───────────────────────────── */

export function BookingCourseCard({ item }: { item: Ed.CourseDetail }) {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const enrolled = item.me.learners.some((l) => l.enrolled);
  const q = useCourseBookings(item.id, !!item.bookable && enrolled && !item.me.isTeacher);
  if (!item.bookable) return null;
  const length = durationLabel(t, item.bookingMinutes ?? 60);

  if (item.me.isTeacher) {
    return (
      <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
        <ListRow
          icon="event-available"
          title={t("mobile.edu.book.teacherRow", "One-to-one requests")}
          subtitle={t("mobile.edu.book.teacherRowHint", "Students book {length} classes from your availability", { length })}
          onPress={bookingRoutes.inbox}
          divider
        />
        <ListRow
          icon="schedule"
          title={t("mobile.edu.book.availabilityRow", "When you're free")}
          subtitle={t("mobile.edu.book.availabilityRowHint", "Your weekly times for one-to-one classes")}
          onPress={bookingRoutes.availability}
        />
      </View>
    );
  }

  if (!enrolled) {
    return (
      <View style={{ ...card, padding: spacing.lg - 2, gap: 4 }}>
        <AppText accessibilityRole="header" style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>
          {t("mobile.edu.book.title", "One-to-one classes")}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
          {t("mobile.edu.book.notEnrolled", "Once enrolled, you pick times for {length} one-to-one classes from when the teacher is free.", { length })}
        </AppText>
      </View>
    );
  }

  const waiting = q.data?.requests.filter((r) => r.status === "PENDING" && !r.expired).length ?? 0;
  const booked = q.data?.requests.filter((r) => r.status === "ACCEPTED" && r.canCancel).length ?? 0;
  const subtitle = !q.data
    ? t("mobile.edu.book.rowHint", "Pick a time for a {length} class", { length })
    : [
        booked ? t.plural("mobile.edu.book.rowBooked", booked, { one: "{count} booked", other: "{count} booked" }) : null,
        waiting ? t.plural("mobile.edu.book.rowWaiting", waiting, { one: "{count} waiting for the teacher", other: "{count} waiting for the teacher" }) : null,
      ]
        .filter(Boolean)
        .join(" · ") || t("mobile.edu.book.rowHint", "Pick a time for a {length} class", { length });

  return (
    <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
      <ListRow icon="event" title={t("mobile.edu.book.rowTitle", "Book a one-to-one class")} subtitle={subtitle} onPress={() => bookingRoutes.book(item.slug)} />
    </View>
  );
}

/** Your teaching: requests (with how many are waiting) and availability. */
export function TeachBookingRows() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useBookingInbox();
  const n = q.data?.pending.length ?? 0;
  return (
    <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
      <ListRow
        icon="event-available"
        title={t("mobile.edu.book.teacherRow", "One-to-one requests")}
        subtitle={
          n
            ? t.plural("mobile.edu.book.waitingCount", n, { one: "{count} waiting for your answer", other: "{count} waiting for your answer" })
            : t("mobile.edu.book.inboxHint", "Times students ask for on your one-to-one courses")
        }
        trailing={n ? <StatusPill label={t.number(n)} color={statusColors.gold} /> : undefined}
        onPress={bookingRoutes.inbox}
        divider
      />
      <ListRow
        icon="schedule"
        title={t("mobile.edu.book.availabilityRow", "When you're free")}
        subtitle={t("mobile.edu.book.availabilityRowHint", "Your weekly times for one-to-one classes")}
        onPress={bookingRoutes.availability}
      />
    </View>
  );
}

/* ── one request ───────────────────────────────────────────── */

export function bookingStatusPill(t: TFunction, b: Ed.Booking): { label: string; color: string } {
  if (b.expired) return { label: t("mobile.edu.book.expired", "No answer"), color: statusColors.neutral };
  switch (b.status) {
    case "PENDING":
      return { label: t("mobile.edu.book.pending", "Waiting"), color: statusColors.warning };
    case "ACCEPTED":
      return { label: t("mobile.edu.book.accepted", "Booked"), color: statusColors.success };
    case "DECLINED":
      return { label: t("mobile.edu.book.declined", "Declined"), color: statusColors.danger };
    default:
      return { label: t("mobile.edu.book.cancelled", "Cancelled"), color: statusColors.neutral };
  }
}

function learnerLabel(t: TFunction, b: Ed.Booking): string {
  return b.learner.isChild && b.learner.parentName
    ? t("mobile.edu.book.childOf", "{name} ({parent}'s child)", { name: b.learner.name, parent: b.learner.parentName })
    : b.learner.name;
}

export function BookingItem({
  b,
  teacherView,
  showLearner,
  onMessage,
}: {
  b: Ed.Booking;
  teacherView: boolean;
  showLearner?: boolean;
  /** Teacher: message the learner (or a child's parent). */
  onMessage?: (b: Ed.Booking) => void;
}) {
  const { spacing, colors, radius, scheme } = useTheme();
  const card = useCardLook();
  const t = useT();
  const act = useBookingAction();
  const pill = bookingStatusPill(t, b);

  const run = (body: Ed.BookingAction, done: string) =>
    act.mutate(
      { id: b.id, body },
      {
        onSuccess: () => toast(done, "success"),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );

  const accept = async () => {
    const link = await promptText({
      title: t("mobile.edu.book.acceptTitle", "Accept and book the class?"),
      message: t("mobile.edu.book.acceptMessage", "Add a meeting link if you have one (https://…). You can change it later from the class."),
      placeholder: "https://",
      confirmText: t("mobile.edu.book.accept", "Accept"),
      maxLength: 500,
    });
    if (link === null) return;
    const url = link.trim();
    if (url && !/^https:\/\/\S+$/i.test(url)) {
      toast(t("mobile.edu.book.linkBad", "The meeting link must start with https://."), "error");
      return;
    }
    run({ action: "accept", meetingUrl: url || null }, t("mobile.edu.book.acceptedToast", "Booked. The student has been told."));
  };
  const decline = async () => {
    const reply = await promptText({
      title: t("mobile.edu.book.declineTitle", "Decline this request?"),
      message: t("mobile.edu.book.declineMessage", "Add a reply if you like, e.g. a better time."),
      placeholder: t("mobile.edu.book.replyPlaceholder", "Optional reply"),
      confirmText: t("mobile.edu.book.decline", "Decline"),
      destructive: true,
      multiline: true,
      maxLength: 500,
    });
    if (reply === null) return;
    run({ action: "decline", ...(reply.trim() ? { reply: reply.trim() } : {}) }, t("mobile.edu.book.declinedToast", "Declined. The student has been told."));
  };
  const cancel = async () => {
    const reason = await promptText({
      title: b.status === "ACCEPTED" ? t("mobile.edu.book.cancelTitle", "Cancel this class?") : t("mobile.edu.book.withdrawTitle", "Withdraw this request?"),
      message: t("mobile.edu.book.cancelMessage", "The other side is told. Add a reason if you like."),
      placeholder: t("mobile.edu.book.reasonPlaceholder", "Optional reason"),
      confirmText: b.status === "ACCEPTED" ? t("mobile.edu.book.cancelClass", "Cancel class") : t("mobile.edu.book.withdraw", "Withdraw"),
      destructive: true,
      multiline: true,
      maxLength: 500,
    });
    if (reason === null) return;
    run({ action: "cancel", ...(reason.trim() ? { reason: reason.trim() } : {}) }, t("mobile.edu.book.cancelledToast", "Cancelled. The other side has been told."));
  };

  const sub = teacherView ? `${learnerLabel(t, b)} · ${b.course.title}` : showLearner ? t("mobile.edu.book.forName", "For {name}", { name: b.learner.name }) : null;
  const quote = { padding: spacing.sm + 2, borderRadius: radius.md, backgroundColor: scheme === "dark" ? "rgba(255,255,255,0.05)" : colors.surfaceAlt };

  return (
    <View style={[card, { padding: spacing.md + 2, gap: spacing.sm }]}>
      <View style={{ flexDirection: "row", alignItems: "flex-start", gap: spacing.sm }}>
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <AppText style={{ fontSize: 15, lineHeight: 20, fontWeight: "700", fontVariant: ["tabular-nums"] }}>{classWhen(t, b.startsAt, b.endsAt)}</AppText>
          {sub ? (
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {sub}
            </AppText>
          ) : null}
        </View>
        <StatusPill label={pill.label} color={pill.color} />
      </View>
      {b.note ? (
        <View style={quote}>
          <AppText style={{ fontSize: 13.5, lineHeight: 19 }}>{b.note}</AppText>
        </View>
      ) : null}
      {b.reply && (b.status === "DECLINED" || b.status === "CANCELLED") ? (
        <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
          {t("mobile.edu.book.reason", "Reason: {text}", { text: b.reply })}
        </AppText>
      ) : null}
      {b.canDecide || b.canCancel || (teacherView && onMessage) ? (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {b.canDecide ? <Button title={t("mobile.edu.book.accept", "Accept")} icon="check" size="sm" loading={act.isPending} onPress={() => void accept()} /> : null}
          {b.canDecide ? <Button title={t("mobile.edu.book.decline", "Decline")} variant="secondary" size="sm" disabled={act.isPending} onPress={() => void decline()} /> : null}
          {b.canCancel && !b.canDecide ? (
            <Button
              title={b.status === "ACCEPTED" ? t("mobile.edu.book.cancelClass", "Cancel class") : t("mobile.edu.book.withdraw", "Withdraw")}
              variant="secondary"
              size="sm"
              loading={act.isPending}
              onPress={() => void cancel()}
            />
          ) : null}
          {teacherView && onMessage ? (
            <Button
              title={b.learner.isChild ? t("mobile.edu.book.messageParent", "Message the parent") : t("mobile.edu.book.message", "Message")}
              icon="chat-bubble-outline"
              variant="ghost"
              size="sm"
              onPress={() => onMessage(b)}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
