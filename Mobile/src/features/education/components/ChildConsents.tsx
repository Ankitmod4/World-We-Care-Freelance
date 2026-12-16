/**
 * A child's consents, for their parent (inside the child's plan and
 * report): for each course, when the parent agreed to the child joining
 * and which classes they agreed to be recorded.
 *   GET  /api/user/education/consents → ConsentsResponse
 *   POST /api/user/education/consents/[enrollmentId] { action } → ConsentsResponse
 * "Withdraw consent" takes the child off the course (the teacher is told).
 * "Stop agreeing to recordings" clears the consent on classes not yet over,
 * so the parent is asked again before the child takes part.
 */
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { useTheme } from "@/theme";
import { AppText, Button, SkeletonRow, toast } from "@/ui";
import type { Education as Ed } from "@/types/api-types";
import { useConsentAction, useConsents } from "../learner-api";
import { classDay } from "../format";

export function ChildConsents({ childId, childName }: { childId: string; childName: string }) {
  const { colors, spacing, scheme } = useTheme();
  const t = useT();
  const q = useConsents();
  const mine = (q.data?.consents ?? []).filter((c) => c.child.id === childId);
  const line = scheme === "dark" ? "rgba(255,255,255,0.07)" : colors.border;

  return (
    <View style={{ gap: spacing.sm }}>
      <AppText accessibilityRole="header" style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "700", marginTop: spacing.xs }}>
        {t("mobile.edu.consent.title", "Your consents")}
      </AppText>
      {q.data ? (
        mine.length ? (
          <View>
            {mine.map((c, i) => (
              <Place key={c.enrollmentId} c={c} childName={childName} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: line }} />
            ))}
          </View>
        ) : (
          <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
            {t("mobile.edu.consent.none", "{name} isn't on a course, so there's no consent to show.", { name: childName })}
          </AppText>
        )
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
        <View accessible accessibilityLabel={t("mobile.ui.loading", "Loading…")}>
          <SkeletonRow />
        </View>
      )}
    </View>
  );
}

function Place({ c, childName, style }: { c: Ed.ChildConsent; childName: string; style: object }) {
  const { spacing } = useTheme();
  const t = useT();
  const act = useConsentAction();
  const open = c.recordings.filter((r) => !r.ended);
  const busy = act.isPending;

  const stopRecordings = () =>
    act.mutate(
      { enrollmentId: c.enrollmentId, action: "stopRecordings" },
      {
        onSuccess: () => toast(t("mobile.edu.consent.recordingsStopped", "Done. You'll be asked again before {name} joins a recorded class.", { name: childName }), "success"),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );

  const withdraw = async () => {
    const ok = await confirmAction({
      title: t("mobile.edu.consent.withdrawTitle", "Withdraw your consent for {name}?", { name: childName }),
      message: t(
        "mobile.edu.consent.withdrawBody",
        "{name} will be taken off \"{course}\" straight away and the teacher will be told. Their past work stays in your history. You can enrol them again later, which asks for your consent again. A paid place isn't refunded automatically.",
        { name: childName, course: c.course.title },
      ),
      confirmText: t("mobile.edu.consent.withdrawConfirm", "Withdraw and take off the course"),
      destructive: true,
    });
    if (!ok) return;
    act.mutate(
      { enrollmentId: c.enrollmentId, action: "withdraw" },
      {
        onSuccess: () => toast(t("mobile.edu.consent.withdrawn", "Consent withdrawn. {name} is off the course.", { name: childName }), "success"),
        onError: (err) => toast(errorMessage(err), "error"),
      },
    );
  };

  return (
    <View style={[{ gap: spacing.xs + 2, paddingVertical: spacing.sm + 2 }, style]}>
      <AppText style={{ fontSize: 14.5, lineHeight: 19, fontWeight: "600" }} numberOfLines={2}>
        {c.course.title}
      </AppText>
      <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
        {c.consentAt
          ? t("mobile.edu.consent.joinedOn", "You agreed to {name} joining on {when}.", { name: childName, when: classDay(t, c.consentAt) })
          : t("mobile.edu.consent.joinedEnrolled", "You enrolled {name} on {when}.", { name: childName, when: classDay(t, c.enrolledAt) })}
      </AppText>
      {c.recordings.length ? (
        <View style={{ gap: 2 }}>
          {c.recordings.map((r) => (
            <AppText key={r.sessionId} tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
              {[
                r.title,
                t("mobile.edu.consent.agreedOn", "recording agreed {when}", { when: classDay(t, r.agreedAt) }),
                r.ended ? t("mobile.edu.consent.classOver", "class over") : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </AppText>
          ))}
        </View>
      ) : (
        <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
          {c.upcomingRecorded
            ? t.plural("mobile.edu.consent.askedLater", c.upcomingRecorded, {
                one: "{count} recorded class coming up. You'll be asked to agree when {name} joins it.",
                other: "{count} recorded classes coming up. You'll be asked to agree when {name} joins each one.",
              }, { name: childName })
            : t("mobile.edu.consent.noRecordings", "You haven't agreed to any recordings.")}
        </AppText>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: 2 }}>
        {open.length ? (
          <Button title={t("mobile.edu.consent.stopRecordings", "Stop agreeing to recordings")} icon="videocam-off" variant="secondary" size="xs" disabled={busy} onPress={stopRecordings} />
        ) : null}
        <Button title={t("mobile.edu.consent.withdraw", "Withdraw consent")} icon="block" variant="secondary" size="xs" disabled={busy} onPress={() => void withdraw()} />
      </View>
    </View>
  );
}
