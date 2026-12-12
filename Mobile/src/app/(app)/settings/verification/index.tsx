/**
 * Verification: one card per kind (first responder, teacher, rescue
 * organisation) with where the member stands and a button to apply,
 * continue or view. Contract: GET /api/user/verifications.
 */
import { View } from "react-native";
import { router, type Href } from "expo-router";
import { KIND_SLUG, NoteBox, VERIFICATION_KINDS, VerificationStatusPill, useVerifications, verifyLabels } from "@/features/verification";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, ErrorView, LoadingView, Page, useCardLook } from "@/ui";
import type { Verification as V } from "@/types/api-types";

const { common, kinds, statuses } = verifyLabels;

/** The team's note is worth showing while it still explains the status. */
const NOTE_TONE: Partial<Record<V.Status, "warning" | "danger">> = { NEEDS_INFO: "warning", REJECTED: "danger", SUSPENDED: "danger" };

function KindCard({ summary }: { summary: V.Summary }) {
  const { spacing, gold } = useTheme();
  const card = useCardLook();
  const t = useT();
  const words = kinds[summary.kind];
  const status = summary.status;
  const editable = status === null || status === "DRAFT" || status === "NEEDS_INFO" || status === "REJECTED";
  const action = status === null ? common.start : editable ? common.continue : common.view;
  const noteTone = status ? NOTE_TONE[status] : undefined;
  const open = () => router.push(`/settings/verification/${KIND_SLUG[summary.kind]}` as Href);

  return (
    <View style={[card, { padding: spacing.lg - 2, gap: spacing.md - 2 }]}>
      <View style={{ gap: spacing.xs }}>
        <AppText style={{ color: gold, fontSize: 11, lineHeight: 14, fontWeight: "700", letterSpacing: 1.8, textTransform: "uppercase" }}>{t.msg(words.short)}</AppText>
        <AppText variant="cardTitle" accessibilityRole="header">
          {t.msg(words.title)}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
          {t.msg(words.blurb)}
        </AppText>
      </View>
      {summary.decisionNote ? (
        <NoteBox tone={noteTone ?? "neutral"} icon="chat-bubble-outline" title={t.msg(common.messageFromTeam)}>
          {summary.decisionNote}
        </NoteBox>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <VerificationStatusPill status={status} />
        <View style={{ flex: 1 }} />
        <Button
          title={t.msg(action)}
          variant={status === null || editable ? "primary" : "secondary"}
          size="sm"
          icon={status === null ? "verified-user" : undefined}
          onPress={open}
          accessibilityLabel={`${t.msg(action)}: ${t.msg(words.title)}`}
          accessibilityHint={t.msg(statuses[status ?? "NONE"].hint)}
        />
      </View>
    </View>
  );
}

export default function VerificationScreen() {
  const { spacing } = useTheme();
  const t = useT();
  const q = useVerifications();
  const items = q.data?.items ?? [];
  // Always the three kinds, in their order, even if the server leaves one out.
  const summaries: V.Summary[] = VERIFICATION_KINDS.map((k) => items.find((s) => s.kind === k) ?? { kind: k, status: null, updatedAt: null, decisionNote: null });

  return (
    <Page area="profile" back title={t.msg(common.title)} refreshing={q.isRefetching} onRefresh={() => void q.refetch()}>
      <AppText tone="muted" style={{ marginTop: -spacing.xs, fontSize: 14.5, lineHeight: 21 }}>
        {t.msg(common.intro)}
      </AppText>
      {q.isPending ? (
        <LoadingView />
      ) : q.isError && !q.data ? (
        <ErrorView error={q.error} onRetry={() => void q.refetch()} />
      ) : (
        summaries.map((s) => <KindCard key={s.kind} summary={s} />)
      )}
    </Page>
  );
}
