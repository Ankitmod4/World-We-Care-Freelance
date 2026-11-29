/**
 * Donate flow (places-money.md → Donations → Start checkout).
 * Params: kind (charity | campaign | event | live | member), id, name, slug.
 * Form → POST /api/user/donations/checkout → Stripe Checkout in the in-app
 * browser → result (thanks / confirming / cancelled) from
 * GET /api/user/donations/session/[sessionId].
 */
import { useMemo, useState } from "react";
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
import { alpha, statusColors, useArea, useTheme } from "@/theme";
import { AppText, Button, Card, Checkbox, EmptyState, ErrorView, FormSection, GradientButton, Icon, LoadingView, Page, StickyBar, TextField } from "@/ui";

const PRESETS = [500, 1000, 2500, 5000];
const MESSAGE_MAX = 500;

function RecipientCard({ target }: { target: DonateTarget }) {
  const a = useArea("money");
  const { spacing, radius } = useTheme();
  const meta = KIND_META[target.kind];
  const name = target.kind === "charity" ? "World We Care" : target.name ?? meta.label;
  return (
    <Card color={a.color} tinted padding={spacing.lg}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md }} accessible accessibilityLabel={`Donating to ${name}. ${meta.note}`}>
        <View style={{ width: 52, height: 52, borderRadius: radius.pill, backgroundColor: alpha(a.color, "26"), alignItems: "center", justifyContent: "center" }}>
          <AppText style={{ fontSize: 26, lineHeight: 32 }}>{meta.emoji}</AppText>
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="micro" style={{ color: a.text, textTransform: "uppercase" }}>
            {target.kind === "charity" ? "Donating to" : `${meta.label} · donating to`}
          </AppText>
          <AppText variant="cardTitle" numberOfLines={2}>
            {name}
          </AppText>
          <AppText variant="caption" tone="muted">
            {meta.note}
          </AppText>
        </View>
      </View>
    </Card>
  );
}

function AmountTile({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const a = useArea("money");
  const { colors, radius } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={`Give ${label}`}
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
  const name = target.kind === "charity" ? "World We Care" : target.name;
  const back = backHref(target, outcome.kind === "thanks" ? outcome.returnTo : null);
  const toGiving = () => router.replace("/money");
  const done = () => (back ? router.replace(back.href) : router.canGoBack() ? router.back() : router.replace("/"));

  let body: { emoji: string; title: string; message: string; color: string };
  switch (outcome.kind) {
    case "thanks":
      body = {
        emoji: "💚",
        title: "Thank you!",
        message: `Your ${money(outcome.donation.amountCents, outcome.donation.currency)} gift${outcome.donation.recipientName ?? name ? ` to ${outcome.donation.recipientName ?? name}` : ""} has gone through. A receipt is on its way to your email.`,
        color: a.color,
      };
      break;
    case "processing":
      body = {
        emoji: "⏳",
        title: "Your donation is being confirmed",
        message: `${outcome.donation ? `${money(outcome.donation.amountCents, outcome.donation.currency)} — ` : ""}Stripe has your payment and we're waiting for the final confirmation. It usually takes a few seconds and will then show in your giving.`,
        color: statusColors.warning,
      };
      break;
    case "cancelled":
      body = { emoji: "🌱", title: "No donation was made", message: "You cancelled before paying, so nothing was charged. You can try again whenever you like.", color: statusColors.neutral };
      break;
    case "closed":
      body = {
        emoji: "🪟",
        title: "Payment window closed",
        message: "We didn't see a finished payment. If you did complete it, it will appear in your giving in a moment — otherwise nothing was charged.",
        color: statusColors.neutral,
      };
      break;
    case "blocked":
      body = { emoji: "🔒", title: "Ready for secure payment", message: "Your browser blocked the payment window. Tap below to open Stripe's secure page.", color: a.color };
      break;
  }

  return (
    <View style={{ gap: spacing.lg }}>
      <EmptyState emoji={body.emoji} title={body.title} message={body.message} color={body.color} />
      <View style={{ gap: spacing.sm }}>
        {outcome.kind === "blocked" ? (
          <GradientButton title="Open secure payment" icon="lock" gradient={[a.strong, a.deep]} onPress={() => onOpen(outcome.url)} />
        ) : null}
        {outcome.kind === "processing" || outcome.kind === "closed" ? (
          <Button title="Check again" icon="refresh" variant="secondary" color={a.color} textColor={a.text} loading={checking} loadingTitle="Checking…" onPress={onCheckAgain} />
        ) : null}
        {outcome.kind === "cancelled" || outcome.kind === "closed" ? <GradientButton title="Try again" icon="replay" gradient={[a.strong, a.deep]} onPress={onRetry} /> : null}
        {outcome.kind === "thanks" || outcome.kind === "processing" ? <GradientButton title="See your giving" icon="volunteer-activism" gradient={[a.strong, a.deep]} onPress={toGiving} /> : null}
        <Button title={back?.label ?? "Done"} variant="ghost" color={a.text} textColor={a.text} onPress={done} />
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

  const activePreset = !useCustom && preset !== null && presets.includes(preset) ? preset : null;
  const amountCents = useCustom ? parseAmountToCents(custom) : activePreset;
  const amountError = (() => {
    if (useCustom && custom.trim() && amountCents === null) return "Use digits with up to 2 decimals, like 12.50.";
    if (amountCents === null) return "Pick or enter an amount.";
    if (amountCents < config.minCents) return `The smallest donation is ${money(config.minCents, config.currency)}.`;
    if (amountCents > config.maxCents) return `The largest single donation is ${money(config.maxCents, config.currency)}.`;
    return null;
  })();
  const emailError = !signedIn && email.trim() && !/^[^@\s]+@[^@\s.]+\.[^@\s]+$/.test(email.trim()) ? "That email doesn't look right." : null;
  const blocker = amountError ?? emailError;
  const recipientName = target.kind === "charity" ? "World We Care" : target.name ?? KIND_META[target.kind].label;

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
    if (blocker || amountCents === null || paying) return;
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
          if (isApiError(err) && err.status === 429) setServerError("That's a lot of donation attempts. Give it a few minutes.");
          else if (isApiError(err) && err.status >= 500) setServerError("We couldn't start that donation. Please try again shortly.");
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
      <Page area="money" title="Donate 💚" back>
        <ErrorView error={cfg.error} onRetry={() => void cfg.refetch()} />
      </Page>
    );
  }

  if (!config.enabled) {
    return (
      <Page area="money" title="Donate 💚" back refreshing={cfg.isRefetching} onRefresh={() => void cfg.refetch()}>
        <RecipientCard target={target} />
        <EmptyState
          emoji="🌱"
          title="Donations aren't switched on yet"
          message="Giving through the app opens once our team has connected secure card payments. Thank you for wanting to help — please check back soon."
          color={a.color}
          actionLabel="Go back"
          onAction={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        />
      </Page>
    );
  }

  if (outcome) {
    return (
      <Page area="money" title={outcome.kind === "thanks" ? "Thank you 💚" : "Your donation 💚"} back={false}>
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
  const status = serverError ?? (blocker || (amountCents !== null ? `You're giving ${money(amountCents, config.currency)} 💚` : undefined));

  return (
    <Page
      area="money"
      title="Donate 💚"
      subtitle="Every gift helps someone feel cared for."
      back
      footer={
        <StickyBar status={status} statusTone={serverError ? "danger" : blocker ? "muted" : "success"}>
          <GradientButton
            title="Continue to secure payment"
            icon="lock"
            loading={busy}
            loadingTitle={paying ? "Waiting for payment…" : "Starting…"}
            disabled={!!blocker}
            gradient={[a.strong, a.deep]}
            onPress={submit}
            accessibilityHint="Opens Stripe's secure payment page"
          />
        </StickyBar>
      }
    >
      <RecipientCard target={target} />

      <FormSection step={1} title="How much? 💸" hint={`Between ${money(config.minCents, config.currency)} and ${money(config.maxCents, config.currency)}.`} color={a.strong}>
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
            label="Other"
            selected={useCustom}
            onPress={() => {
              setUseCustom(true);
              setServerError(null);
            }}
          />
        </View>
        {useCustom ? (
          <TextField
            label={`Your amount (${config.currency.toUpperCase()})`}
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

      <FormSection step={2} title="Add a note 💌" hint="Optional — the recipient sees it with your gift." color={a.strong}>
        <TextField
          label="Message"
          value={message}
          onChangeText={setMessage}
          multiline
          maxLength={MESSAGE_MAX}
          placeholder="Keep up the wonderful work!"
          hint={`${message.length}/${MESSAGE_MAX}`}
          style={{ minHeight: 88, textAlignVertical: "top" }}
        />
        <Checkbox
          checked={anonymous}
          onChange={setAnonymous}
          label={
            <View>
              <AppText>Give anonymously</AppText>
              <AppText variant="caption" tone="muted">
                Your name is hidden from the recipient. You'll still see it in your own giving.
              </AppText>
            </View>
          }
          accessibilityLabel="Give anonymously. Your name is hidden from the recipient"
        />
        {!signedIn ? (
          <TextField
            label="Your email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            maxLength={320}
            placeholder="you@example.com"
            hint="Recommended — it's where your receipt goes."
            error={emailError ?? undefined}
          />
        ) : null}
      </FormSection>

      <Card color={a.second} tinted padding={spacing.lg}>
        <AppText variant="cardTitle">Summary 🧾</AppText>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <AppText tone="muted">To</AppText>
          <AppText variant="label" numberOfLines={1} style={{ flexShrink: 1, textAlign: "right" }}>
            {recipientName}
          </AppText>
        </View>
        <View style={{ flexDirection: "row", justifyContent: "space-between", gap: spacing.md }}>
          <AppText tone="muted">Amount</AppText>
          <AppText variant="label" style={{ color: a.text, fontVariant: ["tabular-nums"] }}>
            {amountCents !== null && !amountError ? money(amountCents, config.currency) : "—"}
          </AppText>
        </View>
        {anonymous ? (
          <AppText variant="caption" tone="muted">
            🙈 Given anonymously
          </AppText>
        ) : null}
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs, marginTop: spacing.xs }}>
          <Icon name="lock" size={16} color={statusColors.success} />
          <AppText variant="caption" tone="muted" style={{ flex: 1 }}>
            Secure payment by Stripe. Your card details never touch this app.
          </AppText>
        </View>
      </Card>
    </Page>
  );
}
