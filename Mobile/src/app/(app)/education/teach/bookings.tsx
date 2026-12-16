/**
 * One-to-one requests (verified teachers): GET /api/user/education/bookings.
 *
 * "When you're free" (the weekly availability) at the top, then the
 * requests waiting for an answer (accept with an optional meeting link,
 * or decline with a reply), the classes booked and still to come (cancel),
 * and the recent past. Accepting adds a private class to the course for
 * that learner only. Times are in the device's zone.
 */
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { BookingItem, bookingRoutes, useBookingInbox } from "@/features/education";
import { isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, EmptyState, ErrorView, GroupHeading, ListRow, Page, SkeletonRow, useCardLook } from "@/ui";
import type { Education as Ed } from "@/types/api-types";

const goBack = () => (router.canGoBack() ? router.back() : router.replace("/education/teach" as Href));
const openDm = (b: Ed.Booking) => router.push({ pathname: "/messages/[userId]", params: { userId: b.contactId, name: b.learner.parentName ?? b.learner.name } });

export default function BookingInboxScreen() {
  const { spacing } = useTheme();
  const card = useCardLook();
  const t = useT();
  const q = useBookingInbox();
  const title = t("mobile.edu.book.inboxTitle", "One-to-one requests");

  if (!q.data) {
    const notTeacher = isApiError(q.error) && q.error.status === 403;
    return (
      <Page area="library" title={title} back onBack={goBack}>
        {notTeacher ? (
          <EmptyState
            emoji="🎓"
            title={t("mobile.edu.notTeacherTitle", "Only verified teachers can run courses")}
            message={t("mobile.edu.notTeacherMessage", "Apply as a teacher under Settings → Verification. Once the team approves you, you can create courses here.")}
            actionLabel={t("mobile.edu.back", "Go back")}
            onAction={goBack}
          />
        ) : q.isError ? (
          <ErrorView error={q.error} onRetry={() => void q.refetch()} />
        ) : (
          <View style={{ gap: spacing.sm }} accessible accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
            <SkeletonRow />
            <SkeletonRow />
            <SkeletonRow />
          </View>
        )}
      </Page>
    );
  }

  const { pending, upcoming, past } = q.data;
  const list = (items: Ed.Booking[]) => items.map((b) => <BookingItem key={b.id} b={b} teacherView onMessage={openDm} />);

  return (
    <Page area="library" title={title} back onBack={goBack} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <View style={{ ...card, paddingHorizontal: spacing.md + 2 }}>
        <ListRow
          icon="schedule"
          title={t("mobile.edu.book.availabilityRow", "When you're free")}
          subtitle={t("mobile.edu.book.availabilityRowHint", "Your weekly times for one-to-one classes")}
          onPress={bookingRoutes.availability}
        />
      </View>

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.book.waiting", "Waiting for your answer")} count={pending.length || undefined} />
        {pending.length ? (
          list(pending)
        ) : (
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
            {t("mobile.edu.book.noneWaiting", "No requests waiting. Students on your one-to-one courses ask for times from your availability.")}
          </AppText>
        )}
      </View>

      <View style={{ gap: spacing.md }}>
        <GroupHeading label={t("mobile.edu.book.booked", "Booked")} count={upcoming.length || undefined} />
        {upcoming.length ? (
          list(upcoming)
        ) : (
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
            {t("mobile.edu.book.noneBooked", "No one-to-one classes coming up.")}
          </AppText>
        )}
      </View>

      {past.length ? (
        <View style={{ gap: spacing.md }}>
          <GroupHeading label={t("mobile.edu.book.earlier", "Earlier")} />
          {list(past)}
        </View>
      ) : null}
    </Page>
  );
}
