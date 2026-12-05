import { useMemo, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, View } from "react-native";
import { env } from "@/config/env";
import {
  AuthShell,
  CountryPicker,
  FormError,
  PasswordStrengthMeter,
  SIGNUP_STEPS,
  makeSignupSchema,
  useCaptcha,
  useSignup,
  type SignupForm,
} from "@/features/auth";
import { errorMessage, isApiError } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { useTheme } from "@/theme";
import { AppText, Button, Checkbox, GradientButton, Icon, StepIndicator, TextField } from "@/ui";

export default function SignupScreen() {
  const { colors, spacing, radius } = useTheme();
  const t = useT();
  const schema = useMemo(() => makeSignupSchema(t), [t]);
  const stepLabels = useMemo(() => SIGNUP_STEPS.map((s) => t.msg(s.label)), [t]);
  const captcha = useCaptcha();
  const signup = useSignup();
  const [step, setStep] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const { control, handleSubmit, formState, resetField, trigger, setError } = useForm<SignupForm>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
      confirmPassword: "",
      countryId: "",
      captchaAnswer: "",
      acceptedTerms: false,
    },
  });
  const err = formState.errors;
  const password = useWatch({ control, name: "password" });
  const emailTaken = isApiError(signup.error) && signup.error.status === 409;

  const goNext = async () => {
    const ok = await trigger([...SIGNUP_STEPS[0].fields]);
    if (ok) setStep(1);
  };

  const goBack = () => {
    if (step > 0) return setStep(step - 1);
    if (router.canGoBack()) router.back();
    else router.replace("/login");
  };

  const submit = handleSubmit(
    (form) => {
      if (!captcha.data) return;
      signup.mutate(
        { form, captchaToken: captcha.data.token },
        {
          onError: (e) => {
            if (!isApiError(e)) return;
            // A wrong or expired captcha answer comes back with newChallenge: true.
            if (e.body?.newChallenge) {
              resetField("captchaAnswer");
              void captcha.refetch();
            }
            // Email already registered: take the user back to the step with the email.
            if (e.status === 409) {
              setError("email", { message: e.message });
              setStep(0);
            }
          },
        },
      );
    },
    // If a step-1 field is somehow invalid at submit time, show it.
    (errors) => {
      if (SIGNUP_STEPS[0].fields.some((f) => errors[f])) setStep(0);
    },
  );

  const openWeb = (path: string) => void WebBrowser.openBrowserAsync(`${env.apiUrl}${path}`);

  const eyeToggle = (visible: boolean, toggle: () => void) => (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={visible ? t("mobile.auth.hidePassword", "Hide password") : t("mobile.auth.showPassword", "Show password")}
      hitSlop={spacing.md}
      style={{ padding: spacing.xs }}
    >
      <Icon name={visible ? "visibility-off" : "visibility"} size={20} />
    </Pressable>
  );

  return (
    <AuthShell
      title={t("mobile.auth.signupTitle", "Create your account")}
      subtitle={t("mobile.auth.signupSubtitle", "Join a community that shows up for each other.")}
      onBack={goBack}
      compactHero
    >
      <StepIndicator steps={stepLabels} current={step} />

      {step === 0 ? (
        <>
          <Controller
            control={control}
            name="email"
            render={({ field }) => (
              <TextField
                label={t("mobile.auth.email", "Email")}
                placeholder={t("mobile.auth.emailPlaceholder", "you@example.com")}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err.email?.message}
                leading={<Icon name="mail-outline" size={20} />}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
              />
            )}
          />
          <Controller
            control={control}
            name="password"
            render={({ field }) => (
              <TextField
                label={t("mobile.auth.password", "Password")}
                placeholder={t("mobile.auth.passwordCreatePlaceholder", "Create a password")}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err.password?.message}
                leading={<Icon name="lock-outline" size={20} />}
                trailing={eyeToggle(showPassword, () => setShowPassword((v) => !v))}
                secureTextEntry={!showPassword}
                autoComplete="new-password"
                textContentType="newPassword"
              />
            )}
          />
          <PasswordStrengthMeter password={password} />
          <Controller
            control={control}
            name="confirmPassword"
            render={({ field }) => (
              <TextField
                label={t("mobile.auth.confirmPassword", "Confirm password")}
                placeholder={t("mobile.auth.confirmPasswordPlaceholder", "Type it again")}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err.confirmPassword?.message}
                leading={<Icon name="lock-outline" size={20} />}
                trailing={eyeToggle(showConfirm, () => setShowConfirm((v) => !v))}
                secureTextEntry={!showConfirm}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="next"
                onSubmitEditing={() => void goNext()}
              />
            )}
          />

          {emailTaken ? (
            <Button
              title={t("mobile.auth.signInInstead", "Sign in instead")}
              icon="login"
              variant="secondary"
              onPress={() => router.replace("/login")}
            />
          ) : null}
          <GradientButton title={t("mobile.auth.continue", "Continue")} onPress={() => void goNext()} />
        </>
      ) : (
        <>
          <Controller
            control={control}
            name="displayName"
            render={({ field }) => (
              <TextField
                label={t("mobile.auth.displayName", "Display name")}
                placeholder={t("mobile.auth.displayNamePlaceholder", "What should people call you?")}
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err.displayName?.message}
                hint={t("mobile.auth.displayNameHint", "Shown to other members. You can still post anonymously.")}
                leading={<Icon name="person-outline" size={20} />}
                autoComplete="name"
                textContentType="nickname"
              />
            )}
          />

          <Controller
            control={control}
            name="countryId"
            render={({ field }) => (
              <CountryPicker value={field.value} onChange={field.onChange} error={err.countryId?.message} />
            )}
          />

          {/* Arithmetic check from the server (spam protection). */}
          <View
            style={{
              gap: spacing.sm,
              padding: spacing.md,
              borderRadius: radius.lg,
              backgroundColor: colors.brandTint,
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
              <Icon name="verified-user" size={20} color={colors.brand} />
              <AppText variant="label" style={{ flex: 1 }}>
                {captcha.data
                  ? t("mobile.auth.captchaQuestion", "Quick check: what is {question}?", { question: captcha.data.question })
                  : captcha.isError
                    ? t("mobile.auth.captchaUnavailable", "Quick check couldn't load.")
                    : t("mobile.auth.captchaLoading", "Quick check: loading…")}
              </AppText>
              <Pressable
                onPress={() => {
                  resetField("captchaAnswer");
                  void captcha.refetch();
                }}
                accessibilityRole="button"
                accessibilityLabel={t("mobile.auth.captchaRefresh", "Get a different question")}
                style={{ minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" }}
              >
                <Icon name="refresh" size={20} color={colors.brand} />
              </Pressable>
            </View>
            {captcha.isError ? (
              // 429 (too many challenges from this connection) or offline: say so; the refresh icon retries.
              <AppText variant="caption" tone="danger" accessibilityLiveRegion="polite">
                {errorMessage(captcha.error)} {t("mobile.auth.captchaRetryHint", "Tap refresh to try again in a few minutes.")}
              </AppText>
            ) : null}
            <Controller
              control={control}
              name="captchaAnswer"
              render={({ field }) => (
                <TextField
                  label={t("mobile.auth.captchaAnswer", "Your answer")}
                  placeholder={t("mobile.auth.captchaPlaceholder", "Type the number")}
                  value={field.value}
                  onChangeText={field.onChange}
                  onBlur={field.onBlur}
                  error={err.captchaAnswer?.message}
                  keyboardType="number-pad"
                />
              )}
            />
          </View>

          <Controller
            control={control}
            name="acceptedTerms"
            render={({ field }) => (
              <Checkbox
                checked={field.value}
                onChange={field.onChange}
                error={err.acceptedTerms?.message}
                accessibilityLabel={t("mobile.auth.acceptTermsAgeA11y", "I'm 18 or older, and I accept the Terms and Privacy Policy")}
                label={
                  <AppText variant="caption" tone="muted">
                    {/* The terms say members are 18 or over, so the one tick confirms both.
                        Whole sentence for translators; the two links are dropped in at {terms} / {privacy}. */}
                    {t("mobile.auth.acceptTermsAge", "I'm 18 or older, and I accept the {terms} and {privacy}.")
                      .split(/(\{terms\}|\{privacy\})/)
                      .map((part, i) =>
                        part === "{terms}" ? (
                          <AppText key={i} variant="caption" tone="brand" onPress={() => openWeb("/terms")} accessibilityRole="link">
                            {t("mobile.auth.terms", "Terms")}
                          </AppText>
                        ) : part === "{privacy}" ? (
                          <AppText key={i} variant="caption" tone="brand" onPress={() => openWeb("/privacy")} accessibilityRole="link">
                            {t("mobile.auth.privacyPolicy", "Privacy Policy")}
                          </AppText>
                        ) : (
                          part
                        ),
                      )}
                  </AppText>
                }
              />
            )}
          />

          {signup.isError && !emailTaken ? <FormError message={errorMessage(signup.error)} /> : null}

          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <Button title={t("mobile.auth.back", "Back")} variant="secondary" onPress={() => setStep(0)} style={{ flex: 1 }} />
            <GradientButton
              title={t("mobile.auth.signupSubmit", "Create account")}
              loading={signup.isPending}
              disabled={!captcha.data}
              onPress={() => void submit()}
              style={{ flex: 2 }}
            />
          </View>
        </>
      )}

      <View style={{ flexDirection: "row", justifyContent: "center", alignItems: "center", gap: spacing.xs }}>
        <AppText variant="caption" tone="muted">
          {t("mobile.auth.haveAccount", "Already have an account?")}
        </AppText>
        <Link href="/login" replace accessibilityRole="link" style={{ paddingVertical: spacing.sm }}>
          <AppText variant="label" tone="brand">
            {t("mobile.auth.signIn", "Sign in")}
          </AppText>
        </Link>
      </View>
    </AuthShell>
  );
}
