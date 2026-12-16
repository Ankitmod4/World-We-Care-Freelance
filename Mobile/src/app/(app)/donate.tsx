/**
 * Donate flow (places-money.md → Donations → Start checkout).
 * Params: kind (charity | campaign | event | live | member | course | rescue), id, name, slug.
 * Form → POST /api/user/donations/checkout → Stripe Checkout in the in-app
 * browser → result (thanks / confirming / cancelled) from
 * GET /api/user/donations/session/[sessionId].
 */
import { useEffect, useMemo, useState } from "react";
import { Pressable, Share, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { useQueryClient } from "@tanstack/react-query";
import { env } from "@/config/env";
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
import { ResultState, SwitchCard } from "@/features/money/components/CauseKit";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { fonts, useTheme } from "@/theme";
import { AppText, Button, Card, EmptyState, ErrorView, IconTile, Page, PageSkeleton, TextField, type IconName } from "@/ui";

const PRESETS = [500, 1000, 2500, 5000];
const MESSAGE_MAX = 500;

const KIND_ICON: Record<DonateTarget["kind"], IconName> = {
  charity: "favorite-border",
  campaign: "campaign",
  event: "event",
  live: "live-tv",
  member: "person-outline",
  course: "menu-book",
  rescue: "volunteer-activism",
};

function RecipientCard({ target }: { target: DonateTarget }) {
  const { spacing } = useTheme();
  const t = useT();
  const meta = KIND_META[target.kind];
  const kindLabel = t.msg(meta.label);
  const note = target.kind === "charity" ? t("mobile.money.charityNote", "Keeps rooms moderated, help lines listed and the app free for everyone.") : t.msg(meta.note);
  const name = target.kind === "charity" ? "World We Care" : target.name ?? kindLabel;
  return (
    <Card padding={spacing.lg}>
      <View
        style={{ flexDirection: "row", alignItems: "center", gap: spacing.md + 2 }}
        accessible
        accessibilityLabel={t("mobile.money.donatingToA11y", "Donating to {name}. {note}", { name, note })}
      >
        <IconTile icon={KIND_ICON[target.kind]} size={46} />
        <View style={{ flex: 1, gap: 2 }}>
          {target.kind === "charity" ? null : (
            <AppText tone="muted" style={{ fontSize: 12, lineHeight: 16, textTransform: "uppercase", letterSpacing: 0.8, fontWeight: "600" }}>
              {kindLabel}
            </AppText>
          )}
          <AppText style={{ fontSize: 16.5, lineHeight: 22, fontWeight: "700" }}>{name}</AppText>
          <AppText tone="muted" style={{ fontSize: 14, lineHeight: 19 }}>
            {note}
          </AppText>
        </View>
      </View>
    </Card>
  );
}

/** Serif "$25" tile: glass, gold outline + gold figure when chosen. */
function AmountTile({ label, selected, onPress }: { label: string; selected: boolean; onPress: () => void }) {
  const { colors, scheme, gold } = useTheme();
  const t = useT();
  const dark = scheme === "dark";
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={t("mobile.money.giveA11y", "Give {amount}", { amount: label })}
      style={({ pressed }) => ({
        flexGrow: 1,
        flexBasis: "40%",
        minHeight: 60,
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 18,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? gold : dark ? "rgba(255,255,255,0.1)" : colors.border,
        backgroundColor: dark ? "rgba(255,255,255,0.05)" : colors.surface,
        boxShadow: dark ? undefined : "0 6px 18px -12px rgba(60,40,140,0.25)",
        transform: [{ scale: pressed ? 0.97 : 1 }],
      })}
    >
      <AppText style={{ fontFamily: fonts.display, fontWeight: "700", fontSize: 26, lineHeight: 32, color: selected ? (dark ? gold : colors.accentInk) : colors.text, fontVariant: ["tabular-nums"] }}>{label}</AppText>
    </Pressable>
  );
}

/* ── result screens ───────────────────────────────────────── */

function ResultView({ outcome, target, onRetry, onCheckAgain, checking, onOpen }: { outcome: CheckoutOutcome; target: DonateTarget; onRetry: () => void; onCheckAgain: () => void; checking: boolean; onOpen: (url: string) => void }) {
  const t = useT();
  const me = useSession((s) => s.user);
  const firstName = me?.displayName?.trim().split(/\s+/)[0] ?? null;
  const name = target.kind === "charity" ? "World We Care" : target.name;
  const back = backHref(target, outcome.kind === "thanks" ? outcome.returnTo : null);
  const toGiving = () => router.replace("/money");
  const done = () => (back ? router.replace(back.href) : router.canGoBack() ? router.back() : router.replace("/"));
  const toDiscover = () => router.replace("/discover");
  const backLabel = back ? t.msg(back.label) : t("mobile.money.backToHome", "Back to home");

  const share = () => {
    const path =
      target.kind === "campaign" && target.slug
        ? `/campaigns/${target.slug}`
        : target.kind === "event" && target.slug
          ? `/events/${target.slug}`
          : target.kind === "course" && target.slug
            ? `/education/courses/${target.slug}`
            : "/donate";
    const url = `${env.apiUrl}${path}`;
    const who = name ?? "World We Care";
    void Share.share({ message: t("mobile.money.shareWhyMessage", "I just gave to {name}. Every gift helps someone feel cared for. {url}", { name: who, url }), url }).catch(() => undefined);
  };

  switch (outcome.kind) {
    case "thanks": {
      const amount = moneyShort(outcome.donation.amountCents, outcome.donation.currency);
      const to = outcome.donation.recipientName ?? name;
      return (
        <ResultState
          mark="gold"
          icon="favorite-border"
          title={firstName ? t("mobile.money.thanksTitleNamed", "Thank you,") : t("mobile.money.thanksTitle", "Thank you!")}
          accent={firstName ? `${firstName}!` : undefined}
          message={
            to
              ? t("mobile.money.thanksMessageTo", "Your {amount} gift to {name} has gone through. A receipt is on its way to your email.", { amount, name: to })
              : t("mobile.money.thanksMessage", "Your {amount} gift has gone through. A receipt is on its way to your email.", { amount })
          }
        >
          <Button title={t("mobile.money.shareWhy", "Share why you give")} icon="ios-share" onPress={share} />
          <Button title={backLabel} variant="secondary" onPress={done} />
          <Button title={t("mobile.money.seeYourGiving", "See your giving")} variant="ghost" size="sm" onPress={toGiving} />
        </ResultState>
      );
    }
    case "processing":
      return (
        <ResultState
          icon="hourglass-top"
          title={t("mobile.money.processingTitle", "Your donation is being confirmed")}
          message={
            outcome.donation
              ? t(
                  "mobile.money.processingMessageAmount",
                  "{amount} — Stripe has your payment and we're waiting for the final confirmation. It usually takes a few seconds and will then show in your giving.",
                  { amount: money(outcome.donation.amountCents, outcome.donation.currency) },
                )
              : t(
                  "mobile.money.processingMessage",
                  "Stripe has your payment and we're waiting for the final confirmation. It usually takes a few seconds and will then show in your giving.",
                )
          }
        >
          <Button title={t("mobile.money.checkAgain", "Check again")} icon="refresh" loading={checking} onPress={onCheckAgain} />
          <Button title={t("mobile.money.seeYourGiving", "See your giving")} variant="secondary" onPress={toGiving} />
          <Button title={backLabel} variant="ghost" size="sm" onPress={done} />
        </ResultState>
      );
    case "cancelled":
      return (
        <ResultState
          icon="verified-user"
          title={t("mobile.money.cancelledTitle2", "Payment cancelled")}
          message={t("mobile.money.cancelledMessage2", "No money was taken. If something went wrong, you can try again, or come back whenever suits you.")}
        >
          <Button title={t("mobile.money.tryAgain", "Try again")} onPress={onRetry} />
          <Button title={back ? backLabel : t("mobile.money.backToDiscover", "Back to Discover")} variant="secondary" onPress={back ? done : toDiscover} />
        </ResultState>
      );
    case "closed":
      return (
        <ResultState
          icon="verified-user"
          title={t("mobile.money.closedTitle", "Payment window closed")}
          message={t("mobile.money.closedMessage", "We didn't see a finished payment. If you did complete it, it will appear in your giving in a moment — otherwise nothing was charged.")}
        >
          <Button title={t("mobile.money.tryAgain", "Try again")} onPress={onRetry} />
          <Button title={t("mobile.money.checkAgain", "Check again")} icon="refresh" variant="secondary" loading={checking} onPress={onCheckAgain} />
          <Button title={back ? backLabel : t("mobile.money.backToDiscover", "Back to Discover")} variant="ghost" size="sm" onPress={back ? done : toDiscover} />
        </ResultState>
      );
    case "blocked":
      return (
        <ResultState
          icon="lock"
          title={t("mobile.money.blockedTitle", "Ready for secure payment")}
          message={t("mobile.money.blockedMessage", "Your browser blocked the payment window. Tap below to open Stripe's secure page.")}
        >
          <Button title={t("mobile.money.openSecurePayment", "Open secure payment")} icon="lock" onPress={() => onOpen(outcome.url)} />
          <Button title={backLabel} variant="secondary" onPress={done} />
        </ResultState>
      );
  }
}

/* ── screen ───────────────────────────────────────────────── */

export default function DonateScreen() {
  const params = useLocalSearchParams<{ kind?: string; id?: string; name?: string; slug?: string }>();
  const target = useMemo(() => parseTarget(params), [params.kind, params.id, params.name, params.slug]); // eslint-disable-line react-hooks/exhaustive-deps
  const { spacing } = useTheme();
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

  if (cfg.isPending) {
    return (
      <Page area="money" title={t("mobile.money.donateTitle", "Donate")} close>
        <PageSkeleton layout="detail" />
      </Page>
    );
  }

  if (cfg.isError) {
    return (
      <Page area="money" title={t("mobile.money.donateTitle", "Donate")} close>
        <ErrorView error={cfg.error} onRetry={() => void cfg.refetch()} />
      </Page>
    );
  }

  if (!config.enabled) {
    return (
      <Page area="money" title={t("mobile.money.donateTitle", "Donate")} close refreshing={cfg.isRefetching} onRefresh={() => void cfg.refetch()}>
        <RecipientCard target={target} />
        <EmptyState
          emoji="🌱"
          title={t("mobile.money.donationsOff", "Donations aren't switched on yet")}
          message={t(
            "mobile.money.donationsOffMessage",
            "Giving through the app opens once our team has connected secure card payments. Thank you for wanting to help — please check back soon.",
          )}
          actionLabel={t("mobile.money.goBack", "Go back")}
          onAction={() => (router.canGoBack() ? router.back() : router.replace("/"))}
        />
      </Page>
    );
  }

  if (outcome) {
    return (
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
    );
  }

  const busy = checkout.isPending || paying;
  const cooldownText =
    waitSecs > 0
      ? waitSecs >= 60
        ? t.plural("mobile.money.tryAgainInMinutes", Math.ceil(waitSecs / 60), { one: "You can try again in {count} minute.", other: "You can try again in {count} minutes." })
        : t.plural("mobile.money.tryAgainInSeconds", waitSecs, { one: "You can try again in {count} second.", other: "You can try again in {count} seconds." })
      : null;

  const usd = config.currency.toLowerCase() === "usd";
  const giveTitle =
    amountCents !== null && !amountError
      ? t("mobile.money.giveAmount", "Give {amount}", { amount: moneyShort(amountCents, config.currency) })
      : t("mobile.money.give", "Give");
  const errorLine = serverError ? (cooldownText ? `${serverError} ${cooldownText}` : serverError) : useCustom && custom.trim() && amountError ? amountError : null;

  return (
    <Page area="money" title={t("mobile.money.donateTitle", "Donate")} close>
      <RecipientCard target={target} />

      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }} accessibilityRole="radiogroup" accessibilityLabel={t("mobile.money.howMuch", "How much?")}>
          {presets.map((p) => (
            <AmountTile
              key={p}
              label={moneyShort(p, config.currency)}
              selected={!useCustom && activePreset === p}
              onPress={() => {
                setPreset(p);
                setUseCustom(false);
                setCustom("");
                setServerError(null);
              }}
            />
          ))}
        </View>
        <TextField
          label={t("mobile.money.otherAmountLabel", "Other amount")}
          value={custom}
          onChangeText={(v) => {
            const clean = v.replace(/[^\d.,]/g, "");
            setCustom(clean);
            setUseCustom(clean.length > 0);
            setServerError(null);
          }}
          keyboardType="decimal-pad"
          maxLength={12}
          error={useCustom && custom.trim() ? amountError ?? undefined : undefined}
          hint={t("mobile.money.amountRange", "Between {min} and {max}.", { min: money(config.minCents, config.currency), max: money(config.maxCents, config.currency) })}
          leading={<AppText style={{ fontWeight: "700", fontSize: 16 }}>{usd ? "$" : config.currency.toUpperCase()}</AppText>}
        />
      </View>

      <SwitchCard
        label={t("mobile.money.giveWithoutName", "Give without my name")}
        hint={anonymous ? t("mobile.money.giveAnonymouslyHint", "Your name is hidden from the recipient. You'll still see it in your own giving.") : undefined}
        value={anonymous}
        onValueChange={setAnonymous}
      />

      <TextField
        label={t("mobile.money.addNoteOptional", "Add a note (optional)")}
        value={message}
        onChangeText={setMessage}
        multiline
        maxLength={MESSAGE_MAX}
        placeholder={t("mobile.money.messagePlaceholder", "Keep up the wonderful work!")}
        hint={message.length ? t("mobile.money.charCount", "{used}/{max}", { used: t.number(message.length), max: t.number(MESSAGE_MAX) }) : undefined}
        style={{ minHeight: 64, textAlignVertical: "top" }}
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

      <View style={{ gap: spacing.sm }}>
        {errorLine ? (
          <AppText variant="caption" tone="danger" align="center" accessibilityRole="alert" accessibilityLiveRegion="polite">
            {errorLine}
          </AppText>
        ) : null}
        <Button
          title={giveTitle}
          icon="favorite-border"
          loading={busy}
          disabled={!!blocker || waitSecs > 0}
          onPress={submit}
          accessibilityLabel={amountCents !== null && !amountError ? t("mobile.money.giveToA11y", "Give {amount} to {name}", { amount: money(amountCents, config.currency), name: recipientName }) : undefined}
          accessibilityHint={blocker ?? t("mobile.money.continueToPaymentHint", "Opens Stripe's secure payment page")}
        />
        <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18 }}>
          {busy && paying
            ? t("mobile.money.waitingForPayment", "Waiting for payment…")
            : anonymous
              ? t("mobile.money.secureNoteAnon", "Given anonymously · Secure payment by Stripe.")
              : t("mobile.money.secureNote", "Secure payment by Stripe. Your card details never touch this app.")}
        </AppText>
      </View>
    </Page>
  );
}
