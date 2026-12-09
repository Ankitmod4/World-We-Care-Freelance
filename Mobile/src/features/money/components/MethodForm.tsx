/**
 * Add a payout method. Fields change by type and mirror the server's
 * buildMethod() rules, so most mistakes are caught before sending. The raw
 * details are cleared from state as soon as the server accepts them — the
 * device never keeps them (spec: "never cache the raw details").
 */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Card, Chip, Icon, TextField, toast, type TextFieldProps } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { METHOD_META } from "../format";
import { useAddPayoutMethod } from "../hooks";
import { METHOD_ICON } from "./Rows";

interface Fields {
  label: string;
  email: string;
  accountName: string;
  accountNumber: string;
  routingNumber: string;
  iban: string;
  swift: string;
  bankName: string;
  country: string;
  payeeName: string;
  line1: string;
  line2: string;
  city: string;
  state: string;
  postcode: string;
}

const EMPTY: Fields = {
  label: "",
  email: "",
  accountName: "",
  accountNumber: "",
  routingNumber: "",
  iban: "",
  swift: "",
  bankName: "",
  country: "",
  payeeName: "",
  line1: "",
  line2: "",
  city: "",
  state: "",
  postcode: "",
};

type BankRoute = "local" | "iban";

const EMAIL_RE = /^[^@\s]+@[^@\s.]+\.[^@\s]+$/;
const trim = (s: string) => s.trim();
const opt = (s: string) => (trim(s) ? trim(s) : undefined);

/** Returns the request body, or the first problem (same wording as the server), in the app language. */
function build(type: PM.PayoutMethodType, f: Fields, route: BankRoute, t: TFunction): { body: PM.AddPayoutMethodRequest } | { error: string } {
  const label = opt(f.label);
  const badCountry = () => t("mobile.money.countryCodeInvalid", "Country is a 2-letter code, like IE or US.");
  if (type === "PAYPAL" || type === "WISE") {
    const email = trim(f.email).toLowerCase();
    if (!EMAIL_RE.test(email)) return { error: t("mobile.money.methodEmailInvalid", "Enter the email address on your {method} account.", { method: t.msg(METHOD_META[type].label) }) };
    return { body: { type, label, details: { email } } };
  }
  if (type === "BANK") {
    if (!trim(f.accountName)) return { error: t("mobile.money.accountNameRequired", "Enter the name on the account.") };
    const country = trim(f.country).toUpperCase();
    if (country && !/^[A-Z]{2}$/.test(country)) return { error: badCountry() };
    if (route === "iban") {
      if (!trim(f.iban)) return { error: t("mobile.money.accountOrIbanRequired", "Enter either an account number or an IBAN.") };
      return { body: { type, label, details: { accountName: trim(f.accountName), iban: trim(f.iban).toUpperCase().replace(/\s+/g, ""), swift: opt(f.swift.toUpperCase()), bankName: opt(f.bankName), country: country || undefined } } };
    }
    if (!trim(f.accountNumber)) return { error: t("mobile.money.accountOrIbanRequired", "Enter either an account number or an IBAN.") };
    if (!trim(f.routingNumber) && !trim(f.swift)) return { error: t("mobile.money.routingRequired", "An account number needs a routing number or a SWIFT/BIC code alongside it.") };
    return {
      body: {
        type,
        label,
        details: { accountName: trim(f.accountName), accountNumber: trim(f.accountNumber), routingNumber: opt(f.routingNumber), swift: opt(f.swift.toUpperCase()), bankName: opt(f.bankName), country: country || undefined },
      },
    };
  }
  if (!trim(f.payeeName) || !trim(f.line1) || !trim(f.city) || !trim(f.postcode)) return { error: t("mobile.money.chequeAddressRequired", "A posted cheque needs a payee name and a full address.") };
  const country = trim(f.country).toUpperCase();
  if (country && !/^[A-Z]{2}$/.test(country)) return { error: badCountry() };
  return {
    body: {
      type,
      label,
      details: { payeeName: trim(f.payeeName), line1: trim(f.line1), line2: opt(f.line2), city: trim(f.city), state: opt(f.state), postcode: trim(f.postcode), country: country || undefined },
    },
  };
}

export interface MethodFormProps {
  allowed: PM.PayoutMethodType[];
  onDone: () => void;
}

export function MethodForm({ allowed, onDone }: MethodFormProps) {
  const { spacing, typography, gold } = useTheme();
  const t = useT();
  const add = useAddPayoutMethod();
  const [type, setType] = useState<PM.PayoutMethodType>(allowed[0] ?? "PAYPAL");
  const [route, setRoute] = useState<BankRoute>("local");
  const [f, setF] = useState<Fields>(EMPTY);
  const [tried, setTried] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  useEffect(() => {
    if (!allowed.includes(type) && allowed[0]) setType(allowed[0]);
  }, [allowed, type]);

  const set = (k: keyof Fields) => (v: string) => {
    setServerError(null);
    setF((prev) => ({ ...prev, [k]: v }));
  };
  const built = build(type, f, route, t);
  const methodLabel = t.msg(METHOD_META[type].label);
  const problem = "error" in built ? built.error : null;

  const submit = () => {
    setTried(true);
    if ("error" in built) return;
    add.mutate(built.body, {
      onSuccess: () => {
        setF(EMPTY); // never keep raw details on the device
        setTried(false);
        toast(t("mobile.money.methodSaved", "{method} saved", { method: methodLabel }), "success");
        onDone();
      },
      onError: (err) => setServerError(errorMessage(err)),
    });
  };

  const field = (k: keyof Fields, label: string, extra: Partial<TextFieldProps> = {}) => (
    <TextField label={label} value={f[k]} onChangeText={set(k)} autoCorrect={false} importantForAutofill="no" {...extra} />
  );

  return (
    <Card padding={spacing.lg} style={{ gap: spacing.md }}>
      <View style={{ gap: spacing.xxs }}>
        <AppText style={typography.title} accessibilityRole="header">
          {t("mobile.money.addMethodTitle", "Add a payout method")}
        </AppText>
        <AppText tone="muted" style={{ fontSize: 14, lineHeight: 20 }}>
          {t("mobile.money.addMethodHint", "Details are encrypted and never shown again — only a masked hint.")}
        </AppText>
      </View>
      {allowed.length > 1 ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.money.methodTypeA11y", "Payout method type")} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {allowed.map((m) => (
            <Chip
              key={m}
              label={t.msg(METHOD_META[m].label)}
              active={type === m}
              onPress={() => {
                setType(m);
                setTried(false);
                setServerError(null);
              }}
            />
          ))}
        </View>
      ) : (
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
          <Icon name={METHOD_ICON[type]} size={18} color={gold} />
          <AppText variant="label">{methodLabel}</AppText>
        </View>
      )}

      {field("label", t("mobile.money.nicknameOptional", "Nickname (optional)"), {
        placeholder: type === "BANK" ? t("mobile.money.nicknameBankPlaceholder", "Joint account") : t("mobile.money.nicknamePaypalPlaceholder", "My PayPal"),
        maxLength: 80,
      })}

      {type === "PAYPAL" || type === "WISE"
        ? field("email", t("mobile.money.methodEmail", "{method} email", { method: methodLabel }), { keyboardType: "email-address", autoCapitalize: "none", autoComplete: "email", maxLength: 320, placeholder: "you@example.com" })
        : null}

      {type === "BANK" ? (
        <View style={{ gap: spacing.md }}>
          {field("accountName", t("mobile.money.accountHolderName", "Account holder name"), { maxLength: 120, autoComplete: "name" })}
          <View accessibilityRole="radiogroup" accessibilityLabel={t("mobile.money.accountRouteA11y", "How to identify the account")} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            <Chip label={t("mobile.money.accountNumber", "Account number")} active={route === "local"} onPress={() => setRoute("local")} />
            <Chip label="IBAN" active={route === "iban"} onPress={() => setRoute("iban")} />
          </View>
          {route === "local" ? (
            <>
              {field("accountNumber", t("mobile.money.accountNumber", "Account number"), { keyboardType: "number-pad", maxLength: 64 })}
              {field("routingNumber", t("mobile.money.routingNumber", "Routing / sort code"), { maxLength: 64, hint: t("mobile.money.routingHint", "Or give a SWIFT/BIC below instead.") })}
            </>
          ) : (
            field("iban", "IBAN", { autoCapitalize: "characters", maxLength: 64, placeholder: "IE29 AIBK 9311 5212 3456 78" })
          )}
          {field("swift", route === "iban" ? t("mobile.money.swiftOptional", "SWIFT / BIC (optional)") : "SWIFT / BIC", { autoCapitalize: "characters", maxLength: 32 })}
          {field("bankName", t("mobile.money.bankNameOptional", "Bank name (optional)"), { maxLength: 120 })}
          {field("country", t("mobile.money.countryOptional", "Country (optional)"), { autoCapitalize: "characters", maxLength: 2, placeholder: "IE", hint: t("mobile.money.countryCodeHint", "2-letter code") })}
        </View>
      ) : null}

      {type === "CHECK" ? (
        <View style={{ gap: spacing.md }}>
          {field("payeeName", t("mobile.money.payeeName", "Payee name"), { maxLength: 120, autoComplete: "name" })}
          {field("line1", t("mobile.money.addressLine1", "Address line 1"), { maxLength: 160 })}
          {field("line2", t("mobile.money.addressLine2", "Address line 2 (optional)"), { maxLength: 160 })}
          {field("city", t("mobile.money.city", "City"), { maxLength: 80 })}
          {field("state", t("mobile.money.stateOptional", "State / county (optional)"), { maxLength: 80 })}
          {field("postcode", t("mobile.money.postcode", "Postcode"), { maxLength: 24, autoCapitalize: "characters" })}
          {field("country", t("mobile.money.countryOptional", "Country (optional)"), { autoCapitalize: "characters", maxLength: 2, placeholder: "IE", hint: t("mobile.money.countryCodeHint", "2-letter code") })}
        </View>
      ) : null}

      {(tried && problem) || serverError ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {serverError ?? problem}
        </AppText>
      ) : null}

      <Button title={t("mobile.money.saveMethod", "Save method")} icon="lock" loading={add.isPending} onPress={submit} />
    </Card>
  );
}
