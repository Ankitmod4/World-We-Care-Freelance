import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Link, router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { Pressable, View } from "react-native";
import { env } from "@/config/env";
import {
  AuthShell,
  CountryPicker,
  FormError,
  SIGNUP_STEPS,
  signupSchema,
  useCaptcha,
  useSignup,
  type SignupForm,
} from "@/features/auth";
import { errorMessage, isApiError } from "@/lib/api";
import { useTheme } from "@/theme";
import { AppText, Button, Checkbox, GradientButton, Icon, StepIndicator, TextField } from "@/ui";

const STEP_LABELS = SIGNUP_STEPS.map((s) => s.label);

export default function SignupScreen() {
  const { colors, spacing, radius } = useTheme();
  const captcha = useCaptcha();
  const signup = useSignup();
  const [step, setStep] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);

  const { control, handleSubmit, formState, resetField, trigger, setError } = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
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

  const eyeToggle = (visible: boolean, toggle: () => void, what: string) => (
    <Pressable
      onPress={toggle}
      accessibilityRole="button"
      accessibilityLabel={visible ? `Hide ${what}` : `Show ${what}`}
      hitSlop={spacing.md}
      style={{ padding: spacing.xs }}
    >
      <Icon name={visible ? "visibility-off" : "visibility"} size={20} />
    </Pressable>
  );

  return (
    <AuthShell
      title="Create your account 🌱"
      subtitle="Join a community that shows up for each other."
      onBack={goBack}
      compactHero
    >
      <StepIndicator steps={STEP_LABELS} current={step} />

      {step === 0 ? (
        <>
          <Controller
            control={control}
            name="email"
            render={({ field }) => (
              <TextField
                label="Email"
                placeholder="you@example.com"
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
                label="Password"
                placeholder="Create a password"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err.password?.message}
                hint="At least 8 characters."
                leading={<Icon name="lock-outline" size={20} />}
                trailing={eyeToggle(showPassword, () => setShowPassword((v) => !v), "password")}
                secureTextEntry={!showPassword}
                autoComplete="new-password"
                textContentType="newPassword"
              />
            )}
          />
          <Controller
            control={control}
            name="confirmPassword"
            render={({ field }) => (
              <TextField
                label="Confirm password"
                placeholder="Type it again"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err.confirmPassword?.message}
                leading={<Icon name="lock-outline" size={20} />}
                trailing={eyeToggle(showConfirm, () => setShowConfirm((v) => !v), "password")}
                secureTextEntry={!showConfirm}
                autoComplete="new-password"
                textContentType="newPassword"
                returnKeyType="next"
                onSubmitEditing={() => void goNext()}
              />
            )}
          />

          <GradientButton title="Continue" onPress={() => void goNext()} />
        </>
      ) : (
        <>
          <Controller
            control={control}
            name="displayName"
            render={({ field }) => (
              <TextField
                label="Display name"
                placeholder="What should people call you?"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={err.displayName?.message}
                hint="Shown to other members. You can still post anonymously."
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
                Quick check: {captcha.data ? `what is ${captcha.data.question}?` : "loading…"}
              </AppText>
              <Pressable
                onPress={() => {
                  resetField("captchaAnswer");
                  void captcha.refetch();
                }}
                accessibilityRole="button"
                accessibilityLabel="Get a different question"
                hitSlop={spacing.sm}
                style={{ padding: spacing.xs }}
              >
                <Icon name="refresh" size={20} color={colors.brand} />
              </Pressable>
            </View>
            <Controller
              control={control}
              name="captchaAnswer"
              render={({ field }) => (
                <TextField
                  label="Your answer"
                  placeholder="Type the number"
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
                accessibilityLabel="I accept the Terms and Privacy Policy"
                label={
                  <AppText variant="caption" tone="muted">
                    I accept the{" "}
                    <AppText variant="caption" tone="brand" onPress={() => openWeb("/terms")} accessibilityRole="link">
                      Terms
                    </AppText>{" "}
                    and{" "}
                    <AppText variant="caption" tone="brand" onPress={() => openWeb("/privacy")} accessibilityRole="link">
                      Privacy Policy
                    </AppText>
                    .
                  </AppText>
                }
              />
            )}
          />

          {signup.isError ? <FormError message={errorMessage(signup.error)} /> : null}

          <View style={{ flexDirection: "row", gap: spacing.md }}>
            <Button title="Back" variant="secondary" onPress={() => setStep(0)} style={{ flex: 1 }} />
            <GradientButton
              title="Create account"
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
          Already have an account?
        </AppText>
        <Link href="/login" replace accessibilityRole="link" style={{ paddingVertical: spacing.sm }}>
          <AppText variant="label" tone="brand">
            Sign in
          </AppText>
        </Link>
      </View>
    </AuthShell>
  );
}
