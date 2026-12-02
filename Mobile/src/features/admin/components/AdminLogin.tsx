import { useState } from "react";
import { Pressable, View } from "react-native";
import { router } from "expo-router";
import { AuthShell, FormError } from "@/features/auth";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useArea, useTheme } from "@/theme";
import { AppText, GradientButton, Icon, TextField } from "@/ui";
import { useAdminSession } from "../store/admin-session";

/** Staff sign-in (POST /api/admin/auth/login). Separate from the member account. */
export function AdminLogin() {
  const { spacing } = useTheme();
  const t = useT();
  const a = useArea("admin");
  const login = useAdminSession((s) => s.login);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // 429 from the server: no new tries until this time (ms).
  const [lockedUntil, setLockedUntil] = useState(0);

  const submit = async () => {
    if (!email.trim() || !password) {
      setError(t("mobile.admin.login.required", "Email and password are required."));
      return;
    }
    if (Date.now() < lockedUntil) {
      const minutes = Math.max(1, Math.ceil((lockedUntil - Date.now()) / 60_000));
      setError(t.plural("mobile.admin.login.tooManyWait", minutes, { one: "Too many sign-in attempts. Try again in {count} minute.", other: "Too many sign-in attempts. Try again in {count} minutes." }));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
    } catch (e) {
      if (isApiError(e) && e.status === 429) {
        const secs = typeof e.body?.retryAfter === "number" && e.body.retryAfter > 0 ? e.body.retryAfter : 15 * 60;
        setLockedUntil(Date.now() + secs * 1000);
        const minutes = Math.max(1, Math.ceil(secs / 60));
        setError(t.plural("mobile.admin.login.tooManyWait", minutes, { one: "Too many sign-in attempts. Try again in {count} minute.", other: "Too many sign-in attempts. Try again in {count} minutes." }));
      } else {
        setError(errorMessage(e));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title={t("mobile.admin.login.title", "Staff sign in 🛠️")}
      subtitle={t("mobile.admin.login.subtitle", "The admin console is for the World We Care team. Your member account isn't affected.")}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      compactHero
    >
      <TextField
        label={t("mobile.admin.login.email", "Admin email")}
        placeholder="you@worldwecare.org"
        value={email}
        onChangeText={setEmail}
        leading={<Icon name="mail-outline" size={20} />}
        autoCapitalize="none"
        keyboardType="email-address"
        autoComplete="email"
      />
      <TextField
        label={t("mobile.admin.login.password", "Password")}
        value={password}
        onChangeText={setPassword}
        leading={<Icon name="lock-outline" size={20} />}
        trailing={
          <Pressable onPress={() => setShow((v) => !v)} accessibilityRole="button" accessibilityLabel={show ? t("mobile.admin.login.hidePassword", "Hide password") : t("mobile.admin.login.showPassword", "Show password")} hitSlop={spacing.md}>
            <Icon name={show ? "visibility-off" : "visibility"} size={20} />
          </Pressable>
        }
        secureTextEntry={!show}
        autoComplete="current-password"
        returnKeyType="go"
        onSubmitEditing={() => void submit()}
      />
      {error ? <FormError message={error} /> : null}
      <GradientButton title={t("mobile.admin.login.submit", "Sign in to the console")} loadingTitle={t("mobile.admin.login.submitting", "Signing in…")} loading={busy} gradient={[a.strong, a.deep]} onPress={() => void submit()} />
      <View style={{ alignItems: "center" }}>
        <AppText variant="caption" tone="muted" align="center">
          {t("mobile.admin.login.footer", "Admin accounts are created by an owner in the admin team settings.")}
        </AppText>
      </View>
    </AuthShell>
  );
}
