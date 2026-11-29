/**
 * Add a payout method. Fields change by type and mirror the server's
 * buildMethod() rules, so most mistakes are caught before sending. The raw
 * details are cleared from state as soon as the server accepts them — the
 * device never keeps them (spec: "never cache the raw details").
 */
import { useEffect, useState } from "react";
import { View } from "react-native";
import { errorMessage } from "@/lib/api";
import { useArea, useTheme } from "@/theme";
import { AppText, FormSection, GradientButton, SegmentedControl, TextField, toast, type TextFieldProps } from "@/ui";
import type { PlacesMoney as PM } from "@/types/api-types";
import { METHOD_META } from "../format";
import { useAddPayoutMethod } from "../hooks";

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
const t = (s: string) => s.trim();
const opt = (s: string) => (t(s) ? t(s) : undefined);

/** Returns the request body, or the first problem (same wording as the server). */
function build(type: PM.PayoutMethodType, f: Fields, route: BankRoute): { body: PM.AddPayoutMethodRequest } | { error: string } {
  const label = opt(f.label);
  if (type === "PAYPAL" || type === "WISE") {
    const email = t(f.email).toLowerCase();
    if (!EMAIL_RE.test(email)) return { error: `Enter the email address on your ${METHOD_META[type].label} account.` };
    return { body: { type, label, details: { email } } };
  }
  if (type === "BANK") {
    if (!t(f.accountName)) return { error: "Enter the name on the account." };
    const country = t(f.country).toUpperCase();
    if (country && !/^[A-Z]{2}$/.test(country)) return { error: "Country is a 2-letter code, like IE or US." };
    if (route === "iban") {
      if (!t(f.iban)) return { error: "Enter either an account number or an IBAN." };
      return { body: { type, label, details: { accountName: t(f.accountName), iban: t(f.iban).toUpperCase().replace(/\s+/g, ""), swift: opt(f.swift.toUpperCase()), bankName: opt(f.bankName), country: country || undefined } } };
    }
    if (!t(f.accountNumber)) return { error: "Enter either an account number or an IBAN." };
    if (!t(f.routingNumber) && !t(f.swift)) return { error: "An account number needs a routing number or a SWIFT/BIC code alongside it." };
    return {
      body: {
        type,
        label,
        details: { accountName: t(f.accountName), accountNumber: t(f.accountNumber), routingNumber: opt(f.routingNumber), swift: opt(f.swift.toUpperCase()), bankName: opt(f.bankName), country: country || undefined },
      },
    };
  }
  if (!t(f.payeeName) || !t(f.line1) || !t(f.city) || !t(f.postcode)) return { error: "A posted cheque needs a payee name and a full address." };
  const country = t(f.country).toUpperCase();
  if (country && !/^[A-Z]{2}$/.test(country)) return { error: "Country is a 2-letter code, like IE or US." };
  return {
    body: {
      type,
      label,
      details: { payeeName: t(f.payeeName), line1: t(f.line1), line2: opt(f.line2), city: t(f.city), state: opt(f.state), postcode: t(f.postcode), country: country || undefined },
    },
  };
}

export interface MethodFormProps {
  allowed: PM.PayoutMethodType[];
  onDone: () => void;
}

export function MethodForm({ allowed, onDone }: MethodFormProps) {
  const a = useArea("money");
  const { spacing } = useTheme();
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
  const built = build(type, f, route);
  const problem = "error" in built ? built.error : null;

  const submit = () => {
    setTried(true);
    if ("error" in built) return;
    add.mutate(built.body, {
      onSuccess: () => {
        setF(EMPTY); // never keep raw details on the device
        setTried(false);
        toast(`${METHOD_META[type].label} saved 💚`, "success");
        onDone();
      },
      onError: (err) => setServerError(errorMessage(err)),
    });
  };

  const field = (k: keyof Fields, label: string, extra: Partial<TextFieldProps> = {}) => (
    <TextField label={label} value={f[k]} onChangeText={set(k)} autoCorrect={false} importantForAutofill="no" {...extra} />
  );

  return (
    <FormSection title="Add a payout method ➕" hint="Details are encrypted and never shown again — only a masked hint." color={a.strong}>
      {allowed.length > 1 ? (
        <SegmentedControl
          options={allowed.map((m) => ({ value: m, label: METHOD_META[m].label }))}
          value={type}
          onChange={(v) => {
            setType(v);
            setTried(false);
            setServerError(null);
          }}
          color={a.strong}
          accessibilityLabel="Payout method type"
        />
      ) : (
        <AppText variant="label">
          {METHOD_META[type].emoji} {METHOD_META[type].label}
        </AppText>
      )}

      {field("label", "Nickname (optional)", { placeholder: type === "BANK" ? "Joint account" : "My PayPal", maxLength: 80 })}

      {type === "PAYPAL" || type === "WISE"
        ? field("email", `${METHOD_META[type].label} email`, { keyboardType: "email-address", autoCapitalize: "none", autoComplete: "email", maxLength: 320, placeholder: "you@example.com" })
        : null}

      {type === "BANK" ? (
        <View style={{ gap: spacing.md }}>
          {field("accountName", "Account holder name", { maxLength: 120, autoComplete: "name" })}
          <SegmentedControl
            options={[
              { value: "local", label: "Account number" },
              { value: "iban", label: "IBAN" },
            ]}
            value={route}
            onChange={setRoute}
            color={a.strong}
            accessibilityLabel="How to identify the account"
          />
          {route === "local" ? (
            <>
              {field("accountNumber", "Account number", { keyboardType: "number-pad", maxLength: 64 })}
              {field("routingNumber", "Routing / sort code", { maxLength: 64, hint: "Or give a SWIFT/BIC below instead." })}
            </>
          ) : (
            field("iban", "IBAN", { autoCapitalize: "characters", maxLength: 64, placeholder: "IE29 AIBK 9311 5212 3456 78" })
          )}
          {field("swift", route === "iban" ? "SWIFT / BIC (optional)" : "SWIFT / BIC", { autoCapitalize: "characters", maxLength: 32 })}
          {field("bankName", "Bank name (optional)", { maxLength: 120 })}
          {field("country", "Country (optional)", { autoCapitalize: "characters", maxLength: 2, placeholder: "IE", hint: "2-letter code" })}
        </View>
      ) : null}

      {type === "CHECK" ? (
        <View style={{ gap: spacing.md }}>
          {field("payeeName", "Payee name", { maxLength: 120, autoComplete: "name" })}
          {field("line1", "Address line 1", { maxLength: 160 })}
          {field("line2", "Address line 2 (optional)", { maxLength: 160 })}
          {field("city", "City", { maxLength: 80 })}
          {field("state", "State / county (optional)", { maxLength: 80 })}
          {field("postcode", "Postcode", { maxLength: 24, autoCapitalize: "characters" })}
          {field("country", "Country (optional)", { autoCapitalize: "characters", maxLength: 2, placeholder: "IE", hint: "2-letter code" })}
        </View>
      ) : null}

      {(tried && problem) || serverError ? (
        <AppText variant="caption" tone="danger" accessibilityRole="alert" accessibilityLiveRegion="polite">
          {serverError ?? problem}
        </AppText>
      ) : null}

      <GradientButton title="Save method" icon="lock" loading={add.isPending} loadingTitle="Saving…" gradient={[a.strong, a.deep]} onPress={submit} />
    </FormSection>
  );
}
