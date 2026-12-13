/**
 * A new request: POST /api/user/support/tickets.
 *
 *  1. What it is: help, a complaint, a payment problem or an appeal.
 *  2. Help / complaint / payment problem: a topic. A payment problem may name one
 *     of your payments (given or received; optional).
 *     Appeal: the decision to look at again, from GET /api/user/support/appealable.
 *     A decision that already has an open appeal can't be picked.
 *  3. Subject (5–160) and message (10–5000).
 *
 * `?kind=&targetType=&targetId=` preselect, e.g. `?kind=DISPUTE&targetType=DONATION&targetId=<donation>`
 * or `?kind=APPEAL&targetType=POST&targetId=<post>`.
 */
import { useState, type ReactNode } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams, usePreventRemove, type Href } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { donationStatusMeta, donationsApi, money, moneyKeys, shortDate } from "@/features/money";
import { SUPPORT_CATEGORIES, SUPPORT_KINDS, SUPPORT_LIMITS, useAppealable, useCreateTicket } from "@/features/support";
import { errorMessage } from "@/lib/api";
import { getT, useT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { alpha, useTheme } from "@/theme";
import { AppText, Button, Chip, Emoji, EmptyState, ErrorView, GroupHeading, Icon, LoadingView, Page, SelectField, TextField, toast, useCardLook, type SelectOption } from "@/ui";
import type { Support as S } from "@/types/api-types";

const leave = () => (router.canGoBack() ? router.back() : router.replace("/support" as Href));

const KIND_VALUES: readonly string[] = SUPPORT_KINDS.map((k) => k.value);
const decisionKey = (d: { targetType: string; targetId: string }) => `${d.targetType}:${d.targetId}`;

/** A choice card: icon or emoji, title, a line of explanation; gold outline when chosen. */
function ChoiceCard({
  selected,
  disabled,
  onPress,
  leading,
  title,
  children,
  accessibilityLabel,
}: {
  selected: boolean;
  disabled?: boolean;
  onPress: () => void;
  leading: ReactNode;
  title: string;
  children?: ReactNode;
  accessibilityLabel?: string;
}) {
  const { spacing, gold, colors } = useTheme();
  const card = useCardLook();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="radio"
      accessibilityState={{ checked: selected, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        card,
        {
          flexDirection: "row",
          alignItems: "flex-start",
          gap: spacing.md,
          paddingVertical: spacing.md,
          paddingHorizontal: spacing.lg - 2,
          opacity: disabled ? 0.55 : pressed ? 0.85 : 1,
        },
        selected ? { borderColor: gold, borderWidth: 1.5, backgroundColor: alpha(gold, "14") } : null,
      ]}
    >
      <View style={{ paddingTop: 2 }}>{leading}</View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText style={{ fontSize: 15.5, lineHeight: 21, fontWeight: "700" }}>{title}</AppText>
        {children}
      </View>
      <Icon name={selected ? "radio-button-checked" : "radio-button-unchecked"} size={20} color={selected ? gold : colors.textMuted} />
    </Pressable>
  );
}

export default function NewSupportTicketScreen() {
  const { colors, spacing, gold } = useTheme();
  const t = useT();
  const params = useLocalSearchParams<{ kind?: string; targetType?: string; targetId?: string }>();
  const startKind = params.kind && KIND_VALUES.includes(params.kind) ? (params.kind as S.Kind) : "";

  const [kind, setKindState] = useState<S.Kind | "">(startKind);
  const [category, setCategory] = useState<S.Category | "">(startKind === "DISPUTE" ? "PAYMENT" : "");
  const [donationId, setDonationId] = useState(startKind === "DISPUTE" && params.targetId && (!params.targetType || params.targetType === "DONATION") ? params.targetId : "");
  const [decision, setDecision] = useState(startKind === "APPEAL" && params.targetType && params.targetId ? `${params.targetType}:${params.targetId}` : "");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const appeal = kind === "APPEAL";
  const dispute = kind === "DISPUTE";
  const decisions = useAppealable(appeal);
  const history = useQuery({ queryKey: moneyKeys.history, queryFn: donationsApi.history, enabled: dispute });
  const create = useCreateTicket();

  const chosenDecision = decisions.data?.find((d) => decisionKey(d) === decision && !d.appealOpen);
  const tSubject = subject.trim();
  const tBody = body.trim();
  const dirty = !!(subject || body || (kind && kind !== startKind));

  const setKind = (k: S.Kind) => {
    setKindState(k);
    setServerError(null);
    if (k === "DISPUTE" && !category) setCategory("PAYMENT");
  };

  const blocker = !kind
    ? t("mobile.support.needKind", "Choose what this is about.")
    : appeal && !chosenDecision
      ? t("mobile.support.needDecision", "Choose the decision you'd like us to look at again.")
      : !appeal && !category
        ? t("mobile.support.needCategory", "Choose a topic.")
        : tSubject.length < SUPPORT_LIMITS.subjectMin
          ? t("mobile.support.needSubject", "Give it a short subject (at least {min} characters).", { min: t.number(SUPPORT_LIMITS.subjectMin) })
          : tBody.length < SUPPORT_LIMITS.bodyMin
            ? t("mobile.support.needBody", "Tell us a bit more (at least {min} characters).", { min: t.number(SUPPORT_LIMITS.bodyMin) })
            : null;

  // Swipe-back, the Android back button and the header close all ask first.
  const disablePrevention = usePreventRemove(dirty && !done, ({ repeat }) => {
    void confirmAction({
      title: t("mobile.support.discardTitle", "Discard this request?"),
      message: t("mobile.support.discardMessage", "What you've written will be lost."),
      confirmText: t("mobile.support.discard", "Discard"),
      destructive: true,
    }).then((ok) => {
      if (ok) repeat();
    });
  });

  const submit = () => {
    if (blocker || create.isPending || !kind) return;
    setServerError(null);
    const input: S.TicketInput = appeal
      ? { kind, subject: tSubject, body: tBody, targetType: chosenDecision!.targetType, targetId: chosenDecision!.targetId }
      : { kind, category: category as S.Category, subject: tSubject, body: tBody, ...(dispute && donationId ? { targetId: donationId } : {}) };
    create.mutate(input, {
      onSuccess: (r) => {
        setDone(true);
        disablePrevention();
        toast(getT()("mobile.support.sent", "Sent. We'll answer here and let you know when we do."), "success");
        router.replace({ pathname: "/support/[id]", params: { id: r.ticket.id } } as Href);
      },
      onError: (err) => setServerError(errorMessage(err)),
    });
  };

  /* ── payment picker (payment problems) ── */
  const payments: SelectOption<string>[] = history.data
    ? [
        ...history.data.given.map((d) => ({ d, side: "given" as const })),
        ...history.data.received.map((d) => ({ d, side: "received" as const })),
      ]
        .sort((a, b) => b.d.createdAt.localeCompare(a.d.createdAt))
        .slice(0, 100)
        .map(({ d, side }) => ({
          value: d.id,
          label:
            side === "given"
              ? t("mobile.support.paymentGiven", "{amount} to {name}", { amount: money(d.grossCents, d.currency), name: d.causeTitle ?? d.recipientName ?? "World We Care" })
              : t("mobile.support.paymentReceived", "{amount} from {name}", {
                  amount: money(d.netCents, d.currency),
                  name: d.isAnonymous || !d.donorName ? t("mobile.support.anonymousDonor", "an anonymous donor") : d.donorName,
                }),
          hint: [shortDate(d.createdAt), t.msg(donationStatusMeta(d.status).label)].join(" · "),
        }))
    : [];
  // A payment from the link that isn't in the list (older than the history) still goes with the request.
  if (donationId && history.data && !payments.some((p) => p.value === donationId)) {
    payments.unshift({ value: donationId, label: t("mobile.support.paymentLinked", "The payment you came from"), hint: null });
  }

  return (
    <Page area="profile" title={t("mobile.support.newTitle", "New request")} back close onBack={leave}>
      <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19, marginTop: -spacing.xs }}>
        {t("mobile.support.newIntro", "A real person on our team reads every request. We'll answer here and send you a notification.")}
      </AppText>

      <View style={{ gap: spacing.sm + 2 }}>
        <GroupHeading label={t("mobile.support.pickKind", "What is this about?")} />
        <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.support.pickKind", "What is this about?")} style={{ gap: spacing.sm }}>
          {SUPPORT_KINDS.map((k) => (
            <ChoiceCard
              key={k.value}
              selected={kind === k.value}
              onPress={() => setKind(k.value)}
              leading={
                <Emoji size={20} color={gold}>
                  {k.emoji}
                </Emoji>
              }
              title={t.msg(k.label)}
            >
              <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
                {t.msg(k.hint)}
              </AppText>
            </ChoiceCard>
          ))}
        </View>
      </View>

      {kind && !appeal ? (
        <View style={{ gap: spacing.sm + 2 }}>
          <GroupHeading label={t("mobile.support.pickCategory", "Topic")} />
          <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.support.pickCategory", "Topic")} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {SUPPORT_CATEGORIES.map((c) => (
              <Chip key={c.value} label={t.msg(c.label)} emoji={c.emoji} active={category === c.value} onPress={() => setCategory(c.value)} />
            ))}
          </View>
          {category === "SAFETY" ? (
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {t("mobile.support.safetyHint", "If anyone is in danger right now, call your local emergency number first.")}
            </AppText>
          ) : null}
        </View>
      ) : null}

      {dispute ? (
        <View style={{ gap: spacing.sm + 2 }}>
          <GroupHeading label={t("mobile.support.pickPayment", "Which payment? · optional")} />
          {history.isError ? (
            <AppText tone="muted" style={{ fontSize: 13, lineHeight: 18 }}>
              {t("mobile.support.paymentsFailed", "We couldn't load your payments. You can still send this; tell us the date and amount in your message.")}
            </AppText>
          ) : (
            <SelectField<string>
              label={t("mobile.support.paymentLabel", "Payment")}
              value={donationId}
              options={payments}
              onChange={setDonationId}
              onClear={() => setDonationId("")}
              clearLabel={t("mobile.support.paymentNone", "Not about one payment")}
              placeholder={history.isPending ? t("mobile.support.paymentsLoading", "Loading your payments…") : t("mobile.support.paymentPlaceholder", "Choose a payment")}
              searchable={payments.length > 8}
              disabled={history.isPending}
              hint={
                history.data && !payments.length
                  ? t("mobile.support.paymentsEmpty", "You haven't given or received any payments yet.")
                  : t("mobile.support.paymentHint", "Naming the payment helps us find it quickly.")
              }
            />
          )}
        </View>
      ) : null}

      {appeal ? (
        <View style={{ gap: spacing.sm + 2 }}>
          <GroupHeading label={t("mobile.support.pickDecision", "Which decision?")} />
          {decisions.isPending ? (
            <LoadingView />
          ) : decisions.isError ? (
            <ErrorView error={decisions.error} onRetry={() => void decisions.refetch()} />
          ) : !decisions.data.length ? (
            <EmptyState
              emoji="⚖️"
              title={t("mobile.support.noDecisionsTitle", "Nothing to appeal")}
              message={t("mobile.support.noDecisionsMessage", "There are no moderation decisions on your account that can be appealed. If something else went wrong, ask for help instead.")}
              actionLabel={t("mobile.support.askInstead", "Ask for help")}
              onAction={() => setKind("SUPPORT")}
            />
          ) : (
            <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.support.pickDecision", "Which decision?")} style={{ gap: spacing.sm }}>
              {decisions.data.map((d) => {
                const key = decisionKey(d);
                return (
                  <ChoiceCard
                    key={key}
                    selected={decision === key && !d.appealOpen}
                    disabled={d.appealOpen}
                    onPress={() => setDecision(key)}
                    leading={<Icon name="gpp-maybe" size={20} color={gold} />}
                    title={d.label}
                    accessibilityLabel={[d.label, d.appealOpen ? t("mobile.support.appealOpen", "You already have an appeal open about this. Reply to that one.") : null].filter(Boolean).join(". ")}
                  >
                    {d.reason ? (
                      <AppText tone="muted" style={{ fontSize: 13.5, lineHeight: 19 }}>
                        {t("mobile.support.decisionReason", "Reason given: {reason}", { reason: d.reason })}
                      </AppText>
                    ) : null}
                    {d.decidedAt ? (
                      <AppText tone="muted" style={{ fontSize: 12.5, lineHeight: 17 }}>
                        {t("mobile.support.decidedOn", "Decided {date}", { date: t.date(d.decidedAt, { day: "numeric", month: "long", year: "numeric" }) })}
                      </AppText>
                    ) : null}
                    {d.appealOpen ? (
                      <AppText style={{ fontSize: 13, lineHeight: 18, color: colors.danger }}>
                        {t("mobile.support.appealOpen", "You already have an appeal open about this. Reply to that one.")}
                      </AppText>
                    ) : null}
                  </ChoiceCard>
                );
              })}
            </View>
          )}
        </View>
      ) : null}

      {kind ? (
        <>
          <TextField
            label={t("mobile.support.subjectLabel", "Subject")}
            value={subject}
            onChangeText={(v) => setSubject(v.slice(0, SUPPORT_LIMITS.subjectMax))}
            placeholder={
              appeal
                ? t("mobile.support.subjectPlaceholderAppeal", "e.g. Please look at my removed post again")
                : dispute
                  ? t("mobile.support.subjectPlaceholderDispute", "e.g. I was charged twice")
                  : t("mobile.support.subjectPlaceholder", "e.g. I can't change my email")
            }
            maxLength={SUPPORT_LIMITS.subjectMax}
            returnKeyType="next"
          />
          <TextField
            label={t("mobile.support.bodyLabel", "Message")}
            value={body}
            onChangeText={(v) => setBody(v.slice(0, SUPPORT_LIMITS.bodyMax))}
            multiline
            placeholder={
              appeal
                ? t("mobile.support.bodyPlaceholderAppeal", "Why should we look again? Anything the moderator may have missed helps.")
                : t("mobile.support.bodyPlaceholder", "What happened, when, and what you'd like us to do. Never share a password or full card number.")
            }
            hint={`${t.number(body.length)} / ${t.number(SUPPORT_LIMITS.bodyMax)}`}
            style={{ minHeight: 140 }}
          />
        </>
      ) : null}

      <Button
        title={appeal ? t("mobile.support.sendAppeal", "Send appeal") : t("mobile.support.send", "Send request")}
        icon="send"
        loading={create.isPending}
        loadingTitle={t("mobile.support.sending", "Sending…")}
        disabled={!!blocker}
        onPress={submit}
      />
      <AppText
        align="center"
        style={{ fontSize: 13, lineHeight: 18, marginTop: -spacing.sm, color: serverError ? colors.danger : colors.textMuted }}
        accessibilityLiveRegion="polite"
      >
        {serverError ?? (blocker && dirty ? blocker : null) ?? t("mobile.support.footHint", "You can add to the conversation at any time after sending.")}
      </AppText>
    </Page>
  );
}
