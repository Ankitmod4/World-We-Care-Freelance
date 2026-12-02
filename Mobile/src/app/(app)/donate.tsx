/**
 * Donate flow (places-money.md → Donations → Start checkout).
 * Params: kind (charity | campaign | event | live | member), id, name, slug.
 * Form → POST /api/user/donations/checkout → Stripe Checkout in the in-app
 * browser → result (thanks / confirming / cancelled) from
 * GET /api/user/donations/session/[sessionId].
 */
import { useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { useSession } from "@/features/auth";
import {
  backHref,
  checkoutTarget,
  KIND_META,
  money,
  moneyShort,
  parseAmountToCents,
  parseTarget,
  pollSession,
  refreshMoney,
  runCheckout,
  sessionIdFromCheckoutUrl,
  useDonationsConfig,
  useStartCheckout,
  type CheckoutOutcome,
  type DonateTarget,
} from "@/features/money";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { alpha, useArea, useStatusColors, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, Emoji, EmptyState, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, StickyBar, TextField } from "@/ui";

const PRESETS = [500, 1000, 2500, 5000];
const MESSAGE_MAX = 500;

function RecipientCard({ target }: { target: DonateTarget }) {
  const a = useArea("money");
  const { spacing, radius } = useTheme();
  const t = useT();
  const meta = KIND_META[target.kind];
  const kindLabel = t.msg(meta.label);
  const note = t.msg(meta.note);
  const name = target.kind === "charity" ? "World We Care" : target.name ?? kindLabel;
  return (
    <Card color={a.color} tinted padding={spacing.lg}>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }}
        accessible
        accessibilityLabel={t("mobile.money.donatingToA11y", "Donating to {name}. {note}", { name, note })}
      >
        <View style={{ width: 52, height: 52, borderRadius: radius.pill, backgroundColor: alpha(a.color, "26"), alignItems: "center", justifyContent: "center" }}>
          <Emoji size="lg">{meta.emoji}</Emoji>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
            {target.kind === "charity" ? t("mobile.money.donatingTo", "Donating to") : t("mobile.money.kindDonatingTo", "{kind} · donating to", { kind: kindLabel })}
          </AppText>
          <AppText variant="cardTitle" numberOfLines={2}>
            {name}
          </AppText>
          <AppText variant="caption" tone="muted">
            {note}
          </AppText>
        </View>
      </View>
    </Card>
  );
}

function AmountTile({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const a = useArea("money");
  const { colors, radius } = useTheme();
  const t = useT();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={t("mobile.money.giveA11y", "Give {amount}", { amount: label })}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: "22%",
        minWidth: 72,
        minHeight: 52,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: radius.lg,
        borderWidth: 1.5,
        borderColor: selected ? a.strong : alpha(a.color, "55"),
        backgroundColor: selected ? a.strong : alpha(a.color, "12"),
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <AppText style={{ fontSize: 18, lineHeight: 23, fontWeight: "700", color: selected ? colors.onHero : a.text }}>{label}</AppText>
    </Pressable>
  );
}

/* ── result screens ───────────────────────────────────────── */

function ResultView({ outcome, target, onRetry, onCheckAgain, checking, onOpen }: { outcome: CheckoutOutcome; target: DonateTarget; onRetry: () => void; onCheckAgain: () => void; checking: boolean; onOpen: (url: string) => void }) {
  const a = useArea("money");
  const { spacing } = useTheme();
  const status = useStatusColors();
  const t = useT();
  const name = target.kind === "charity" ? "World We Care" : target.name;
  const back = backHref(target, outcome.kind === "thanks" ? outcome.returnTo : null);
  const toGiving = () => router.replace("/money");
  const done = () => (back ? router.replace(back.href) : router.canGoBack() ? router.back() : router.replace("/"));

  let body: { emoji: string; title: string; message: string; color: string };
  switch (outcome.kind) {
    case "thanks": {
      const amount = money(outcome.donation.amountCents, outcome.donation.currency);
      const to = outcome.donation.recipientName ?? name;
      body = {
        emoji: "💚",
        title: t("mobile.money.thanksTitle", "Thank you!"),
        message: to
          ? t("mobile.money.thanksMessageTo", "Your {amount} gift to {name} has gone through. A receipt is on its way to your email.", { amount, name: to })
          : t("mobile.money.thanksMessage", "Your {amount} gift has gone through. A receipt is on its way to your email.", { amount }),
        color: a.color,
      };
      break;
    }
    case "processing":
      body = {
        emoji: "⏳",
        title: t("mobile.money.processingTitle", "Your donation is being confirmed"),
        message: outcome.donation
          ? t(
              "mobile.money.processingMessageAmount",
              "{amount} — Stripe has your payment and we're waiting for the final confirmation. It usually takes a few seconds and will then show in your giving.",
              { amount: money(outcome.donation.amountCents, outcome.donation.currency) },
            )
          : t(
              "mobile.money.processingMessage",
              "Stripe has your payment and we're waiting for the final confirmation. It usually takes a few seconds and will then show in your giving.",
            ),
        color: status.fill.warning,
      };
      break;
    case "cancelled":
      body = {
        emoji: "🌱",
        title: t("mobile.money.cancelledTitle", "No donation was made"),
        message: t("mobile.money.cancelledMessage", "You cancelled before paying, so nothing was charged. You can try again whenever you like."),
        color: status.fill.neutral,
      };
      break;
    case "closed":
      body = {
        emoji: "🪟",
        title: t("mobile.money.closedTitle", "Payment window closed"),
        message: t("mobile.money.closedMessage", "We didn't see a finished payment. If you did complete it, it will appear in your giving in a moment — otherwise nothing was charged."),
        color: status.fill.neutral,
      };
      break;
    case "blocked":
      body = {
        emoji: "🔒",
        title: t("mobile.money.blockedTitle", "Ready for secure payment"),
        message: t("mobile.money.blockedMessage", "Your browser blocked the payment window. Tap below to open Stripe's secure page."),
        color: a.color,
      };
      break;
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <EmptyState emoji={body.emoji} title={body.title} message={body.message} color={body.color} />
      <View style={{ gap: spacing.sm }}>
        {outcome.kind === "blocked" ? (
          <GradientButton title={t("mobile.money.openSecurePayment", "Open secure payment")} icon="lock" gradient={[a.strong, a.deep]} onPress={() => onOpen(outcome.url)} />
        ) : null}
        {outcome.kind === "processing" || outcome.kind === "closed" ? (
          <Button
            title={t("mobile.money.checkAgain", "Check again")}
            icon="refresh"
            variant="secondary"
            color={a.color}
            textColor={a.text}
            loading={checking}
            loadingTitle={t("mobile.money.checking", "Checking…")}
            onPress={onCheckAgain}
          />
        ) : null}
        {outcome.kind === "cancelled" || outcome.kind === "closed" ? (
          <GradientButton title={t("mobile.money.tryAgain", "Try again")} icon="replay" gradient={[a.strong, a.deep]} onPress={onRetry} />
        ) : null}
        {outcome.kind === "thanks" || outcome.kind === "processing" ? (
          <GradientButton title={t("mobile.money.seeYourGiving", "See your giving")} icon="volunteer-activism" gradient={[a.strong, a.deep]} onPress={toGiving} />
        ) : null}
        <Button title={back ? t.msg(back.label) : t("mobile.money.done", "Done")} variant="ghost" color={a.text} textColor={a.text} onPress={done} />
      </View>
    </View>
  );
}

/* ── screen ───────────────────────────────────────────────── */

export default function DonateScreen() {
  const params = useLocalSearchParams<{ kind?: string; id?: string; name?: string; slug?: string }>();
  const target = useMemo(() => parseTarget(params), [params.kind, params.id, params.name, params.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const a = useArea("money");
  const { spacing } = useTheme();
  const statusTone = useStatusColors();
  const t = useT();
  const qc = useQueryClient();
  const signedIn = useSession((s) => s.status === "signedIn");
  const cfg = useDonationsConfig();
  const checkout = useStartCheckout();
  const { config } = cfg;

  const presets = PRESETS.filter((p) => p >= config.minCents && p <= config.maxCents);
  const [preset, setPreset] = useState<number | null>(PRESETS[2] ?? null);
  const [custom, setCustom] = useState("");
  const [useCustom, setUseCustom] = useState(false);
  const [message, setMessage] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [email, setEmail] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [paying, setPaying] = useState(false);
  const [outcome, setOutcome] = useState<CheckoutOutcome | null>(null);
  const [checkoutUrl, setCheckoutUrl] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  /** 429: the server's Retry-After (seconds) — the button waits it out. */
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (cooldownUntil === null) return;
    const id = setInterval(() => {
      const n = Date.now();
      setNow(n);
      if (n >= cooldownUntil) {
        setCooldownUntil(null);
        setServerError(null);
      }
    }, 1000);
    return () => clearInterval(id);
  }, [cooldownUntil]);
  const waitSecs = cooldownUntil !== null ? Math.max(0, Math.ceil((cooldownUntil - now) / 1000)) : 0;

  const activePreset = !useCustom && preset !== null && presets.includes(preset) ? preset : null;
  const amountCents = useCustom ? parseAmountToCents(custom) : activePreset;
  const amountError = (() => {
    if (useCustom && custom.trim() && amountCents === null) return t("mobile.money.donateAmountFormat", "Use digits with up to 2 decimals, like 12.50.");
    if (amountCents === null) return t("mobile.money.pickAmount", "Pick or enter an amount.");
    if (amountCents < config.minCents) return t("mobile.money.donateMin", "The smallest donation is {amount}.", { amount: money(config.minCents, config.currency) });
    if (amountCents > config.maxCents) return t("mobile.money.donateMax", "The largest single donation is {amount}.", { amount: money(config.maxCents, config.currency) });
    return null;
  })();
  const emailError = !signedIn && email.trim() && !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(email.trim()) ? t("mobile.money.emailInvalid", "That email doesn't look right.") : null;
  const blocker = amountError ?? emailError;
  const recipientName = target.kind === "charity" ? "World We Care" : target.name ?? t.msg(KIND_META[target.kind].label);

  const finish = (o: CheckoutOutcome) => {
    setOutcome(o);
    refreshMoney(qc);
  };

  const openStripe = async (url: string) => {
    setPaying(true);
    try {
      finish(await runCheckout(url));
    } finally {
      setPaying(false);
    }
  };

  const submit = () => {
    if (blocker || amountCents === null || paying || waitSecs > 0) return;
    setServerError(null);
    checkout.mutate(
      {
        amountCents: Math.trunc(amountCents),
        ...checkoutTarget(target),
        message: message.trim() ? message.trim().slice(0, MESSAGE_MAX) : undefined,
        isAnonymous: anonymous || undefined,
        donorEmail: !signedIn && email.trim() ? email.trim().slice(0, 320) : undefined,
      },
      {
        onSuccess: (r) => {
          setCheckoutUrl(r.url);
          void openStripe(r.url);
        },
        onError: (err) => {
          if (isApiError(err) && err.status === 429) {
            const ra = err.body?.retryAfter;
            const secs = typeof ra === "number" && ra > 0 ? Math.min(Math.ceil(ra), 3600) : 60;
            const start = Date.now();
            setNow(start);
            setCooldownUntil(start + secs * 1000);
            setServerError(t("mobile.money.tooManyAttempts", "That's a lot of donation attempts. Give it a few minutes."));
          }
          else if (isApiError(err) && err.status >= 500) setServerError(t("mobile.money.checkoutFailed", "We couldn't start that donation. Please try again shortly."));
          else setServerError(errorMessage(err));
        },
      },
    );
  };

  const checkAgain = async () => {
    const sid = checkoutUrl ? sessionIdFromCheckoutUrl(checkoutUrl) : null;
    if (!sid) return;
    setChecking(true);
    try {
      const s = await pollSession(sid, 3, 1500);
      refreshMoney(qc);
      if (!s) return;
      if (s.donation.status === "SUCCEEDED" || s.donation.status === "REFUNDED" || s.donation.status === "DISPUTED") setOutcome({ kind: "thanks", donation: s.donation, returnTo: s.returnTo });
      else if (s.donation.status === "FAILED") setOutcome({ kind: "cancelled" });
    } finally {
      setChecking(false);
    }
  };

  if (cfg.isPending) return <LoadingView />;

  if (cfg.isError) {
    return (
      <Page area="money" title={t("mobile.money.donateTitle", "Donate 💚")} back>
        <ErrorView error={cfg.error} onRetry={() => void cfg.refetch()} />
      </Page>
    );
  }

  if (!config.enabled) {
    return (
      <Page area="money" title={t("mobile.money.donateTitle", "Donate 💚")} back refreshing={cfg.isRefetching} onRefresh={() => void cfg.refetch()}>
        <RecipientCard target={target} />
        <EmptyState
          emoji="🌱"
          title={t("mobile.money.donationsOff", "Donations aren't switched on yet")}
          message={t(
            "mobile.money.donationsOffMessage",
            "Giving through the app opens once our team has connected secure card payments. Thank you for wanting to help — please check back soon.",
          )}
          color={a.color}
          actionLabel={t("mobile.money.goBack", "Go back")}
          onAction={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        />
      </Page>
    );
  }

  if (outcome) {
    return (
      <Page area="money" title={outcome.kind === "thanks" ? t("mobile.money.thankYouTitle", "Thank you 💚") : t("mobile.money.yourDonationTitle", "Your donation 💚")} back={false}>
        <ResultView
          outcome={outcome}
          target={target}
          checking={checking}
          onCheckAgain={() => void checkAgain()}
          onOpen={(url) => void openStripe(url)}
          onRetry={() => {
            setOutcome(null);
            setCheckoutUrl(null);
          }}
        />
      </Page>
    );
  }

  const busy = checkout.isPending || paying;
  const cooldownText =
    waitSecs > 0
      ? waitSecs >= 60
        ? t.plural("mobile.money.tryAgainInMinutes", Math.ceil(waitSecs / 60), { one: "You can try again in {count} minute.", other: "You can try again in {count} minutes." })
        : t.plural("mobile.money.tryAgainInSeconds", waitSecs, { one: "You can try again in {count} second.", other: "You can try again in {count} seconds." })
      : null;
  const status = (serverError && cooldownText ? `${serverError} ${cooldownText}` : serverError) ?? (blocker || (amountCents !== null ? t("mobile.money.youreGiving", "You're giving {amount} 💚", { amount: money(amountCents, config.currency) }) : undefined));

  return (
    <Page
      area="money"
      title={t("mobile.money.donateTitle", "Donate 💚")}
      subtitle={t("mobile.money.donateSubtitle", "Every gift helps someone feel cared for.")}
      back
      footer={
        <StickyBar status={status} statusTone={serverError ? "danger" : blocker ? "muted" : "success"}>
          <GradientButton
            title={t("mobile.money.continueToPayment", "Continue to secure payment")}
            icon="lock"
            loading={busy}
            loadingTitle={paying ? t("mobile.money.waitingForPayment", "Waiting for payment…") : t("mobile.money.starting", "Starting…")}
            disabled={!!blocker || waitSecs > 0}
            gradient={[a.strong, a.deep]}
            onPress={submit}
            accessibilityHint={t("mobile.money.continueToPaymentHint", "Opens Stripe's secure payment page")}
          />
        </StickyBar>
      }
    >
      <RecipientCard target={target} />

      <FormSection
        step={1}
        title={t("mobile.money.howMuch", "How much? 💸")}
        hint={t("mobile.money.amountRange", "Between {min} and {max}.", { min: money(config.minCents, config.currency), max: money(config.maxCents, config.currency) })}
        color={a.strong}
      >
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }} accessibilityRole="radiogroup">
          {presets.map((p) => (
            <AmountTile
              key={p}
              label={moneyShort(p, config.currency)}
              selected={!useCustom && activePreset === p}
              onPress={() => {
                setPreset(p);
                setUseCustom(false);
                setServerError(null);
              }}
            />
          ))}
          <AmountTile
            label={t("mobile.money.otherAmount", "Other")}
            selected={useCustom}
            onPress={() => {
              setUseCustom(true);
              setServerError(null);
            }}
          />
        </View>
        {useCustom ? (
          <TextField
            label={t("mobile.money.yourAmountLabel", "Your amount ({currency})", { currency: config.currency.toUpperCase() })}
            value={custom}
            onChangeText={(v) => {
              setCustom(v.replace(/[^\d.,]/g, ""));
              setServerError(null);
            }}
            keyboardType="decimal-pad"
            placeholder="20.00"
            autoFocus
            maxLength={12}
            error={custom.trim() ? amountError ?? undefined : undefined}
            leading={config.currency.toLowerCase() === "usd" ? <AppText tone="muted">$</AppText> : undefined}
          />
        ) : null}
      </FormSection>

      <FormSection step={2} title={t("mobile.money.addNote", "Add a note 💌")} hint={t("mobile.money.addNoteHint", "Optional — the recipient sees it with your gift.")} color={a.strong}>
        <TextField
          label={t("mobile.money.message", "Message")}
          value={message}
          onChangeText={setMessage}
          multiline
          maxLength={MESSAGE_MAX}
          placeholder={t("mobile.money.messagePlaceholder", "Keep up the wonderful work!")}
          hint={t("mobile.money.charCount", "{used}/{max}", { used: t.number(message.length), max: t.number(MESSAGE_MAX) })}
          style={{ minHeight: 88, textAlignVertical: "top" }}
        />
        <Checkbox
          checked={anonymous}
          onChange={setAnonymous}
          label={
            <View>
              <AppText>{t("mobile.money.giveAnonymously", "Give anonymously")}</AppText>
              <AppText variant="caption" tone="muted">
                {t("mobile.money.giveAnonymouslyHint", "Your name is hidden from the recipient. You'll still see it in your own giving.")}
              </AppText>
            </View>
          }
          accessibilityLabel={t("mobile.money.giveAnonymouslyA11y", "Give anonymously. Your name is hidden from the recipient")}
        />
        {!signedIn ? (
          <TextField
            label={t("mobile.money.yourEmail", "Your email")}
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            maxLength={320}
            placeholder="you@example.com"
            hint={t("mobile.money.yourEmailHint", "Recommended — it's where your receipt goes.")}
            error={emailError ?? undefined}
          />
        ) : null}
      </FormSection>

      <Card color={a.second} tinted padding={spacing.lg}>
        <AppText variant="cardTitle">{t("mobile.money.summary", "Summary 🧾")}</AppText>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <AppText tone="muted">{t("mobile.money.summaryTo", "To")}</AppText>
          <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1, textAlign: "right" }}>
            {recipientName}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <AppText tone="muted">{t("mobile.money.summaryAmount", "Amount")}</AppText>
          <AppText variant="label" style={{ color: a.text, fontVariant: ["tabular-nums"] }}>
            {amountCents !== null && !amountError ? money(amountCents, config.currency) : "—"}
          </AppText>
        </View>
        {anonymous ? (
          <AppText variant="caption" tone="muted">
            {t("mobile.money.givenAnonymously", "🙈 Given anonymously")}
          </AppText>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, marginTop: spacing.xs }}>
          <Icon name="lock" size={16} color={statusTone.text.success} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            {t("mobile.money.stripeNote", "Secure payment by Stripe. Your card details never touch this app.")}
          </AppText>
        </View>
      </Card>
    </Page>
  );
}
