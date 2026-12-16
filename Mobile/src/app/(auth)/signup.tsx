import { useMemo } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { env } from "@/config/env";
import {
  AuthBanner,
  AuthField,
  AuthLinkLine,
  AuthShell,
  CountryPicker,
  GuidelinesCheck,
  HumanCheck,
  PasswordStrengthMeter,
  makeSignupSchema,
  typeDate,
  useCaptcha,
  useSignup,
  type SignupForm,
} from "@/features/auth";
import { errorMessage, isApiError } from "@/lib/api";
import { useT, type TFunction } from "@/lib/i18n";
import { Button, GradientButton } from "@/ui";

/** "Two fields need a look." The design spells small counts out. */
function needsALook(t: TFunction, n: number): string {
  if (n === 1) return t("mobile.auth.fieldsNeedLook1", "One field needs a look.");
  if (n === 2) return t("mobile.auth.fieldsNeedLook2", "Two fields need a look.");
  if (n === 3) return t("mobile.auth.fieldsNeedLook3", "Three fields need a look.");
  return t("mobile.auth.fieldsNeedLookMany", "{count} fields need a look.", { count: n });
}

export default function SignupScreen() {
  const t = useT();
  const schema = useMemo(() => makeSignupSchema(t), [t]);
  const captcha = useCaptcha();
  const signup = useSignup();

  const { control, handleSubmit, formState, resetField, setError } = useForm<SignupForm>({
    resolver: zodResolver(schema),
    mode: "onTouched",
    defaultValues: {
      displayName: "",
      email: "",
      password: "",
      confirmPassword: "",
      countryId: "",
      dateOfBirth: "",
      captchaAnswer: "",
      acceptedTerms: false,
    },
  });
  const err = formState.errors;
  const password = useWatch({ control, name: "password" });
  const emailTaken = isApiError(signup.error) && signup.error.status === 409;
  const errorCount = Object.keys(err).length;

  const goBack = () => (router.canGoBack() ? router.back() : router.replace("/"));

  const submit = handleSubmit((form) => {
    if (!captcha.data) return;
    signup.mutate(
      { form, captchaToken: captcha.data.token },
      {
        onError: (e) => {
          if (!isApiError(e)) return;
          // A wrong or expired captcha answer comes back with newChallenge: true.
          if (e.body?.newChallenge) {
            resetField("captchaAnswer");
            setError("captchaAnswer", { message: e.message });
            void captcha.refetch();
          }
          // Email already registered: show it on the email field.
          if (e.status === 409) setError("email", { message: e.message });
        },
      },
    );
  });

  const openWeb = (path: string) => void WebBrowser.openBrowserAsync(`${env.apiUrl}${path}`);
  const refreshCaptcha = () => {
    resetField("captchaAnswer");
    void captcha.refetch();
  };

  // After a submit: one banner counting what needs fixing, else the server's own message.
  const serverError = signup.isError && !emailTaken && !(isApiError(signup.error) && signup.error.body?.newChallenge);
  const banner =
    formState.submitCount > 0 && errorCount > 0 ? (
      <AuthBanner strong message={needsALook(t, errorCount)} />
    ) : serverError ? (
      <AuthBanner icon="error-outline" message={errorMessage(signup.error)} />
    ) : null;

  return (
    <AuthShell
      headerTitle={t("mobile.auth.joinHeader", "Join")}
      title={t("mobile.auth.joinTitle", "Join the community")}
      subtitle={t("mobile.auth.joinLede", "It takes a minute. You choose what others see.")}
      onBack={goBack}
      banner={banner}
    >
      <Controller
        control={control}
        name="displayName"
        render={({ field }) => (
          <AuthField
            label={t("mobile.auth.nameOthersSee", "Name others will see")}
            icon="person-outline"
            placeholder={t("mobile.auth.displayNamePlaceholder", "What should people call you?")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err.displayName?.message}
            autoComplete="name"
            textContentType="nickname"
          />
        )}
      />
      <Controller
        control={control}
        name="email"
        render={({ field }) => (
          <AuthField
            label={t("mobile.auth.email", "Email")}
            icon="mail-outline"
            placeholder={t("mobile.auth.addYourEmail", "Add your email")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err.email?.message}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
          />
        )}
      />
      {emailTaken ? <Button title={t("mobile.auth.logInInstead", "Log in instead")} icon="login" variant="secondary" onPress={() => router.replace("/login")} /> : null}
      <Controller
        control={control}
        name="password"
        render={({ field }) => (
          <AuthField
            label={t("mobile.auth.password", "Password")}
            icon="lock-outline"
            placeholder={t("mobile.auth.passwordCreatePlaceholder", "Create a password")}
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err.password?.message}
            revealable
            secureTextEntry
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
          <AuthField
            label={t("mobile.auth.typeItAgain", "Type it again")}
            icon="lock-outline"
            value={field.value}
            onChangeText={field.onChange}
            onBlur={field.onBlur}
            error={err.confirmPassword?.message}
            revealable
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
          />
        )}
      />
      <Controller
        control={control}
        name="countryId"
        render={({ field }) => <CountryPicker value={field.value} onChange={field.onChange} error={err.countryId?.message} />}
      />
      <Controller
        control={control}
        name="dateOfBirth"
        render={({ field }) => (
          <AuthField
            label={t("mobile.auth.dateOfBirth", "Date of birth")}
            icon="calendar-today"
            placeholder={t("mobile.verify.datePlaceholder", "YYYY-MM-DD")}
            hint={t("mobile.auth.dobHint", "Only to check you're 18 or over. It isn't shown to anyone.")}
            value={field.value}
            onChangeText={(v) => field.onChange(typeDate(v))}
            onBlur={field.onBlur}
            error={err.dateOfBirth?.message}
            keyboardType="number-pad"
            maxLength={10}
            autoComplete="birthdate-full"
          />
        )}
      />

      {/* Arithmetic check from the server (spam protection). */}
      <Controller
        control={control}
        name="captchaAnswer"
        render={({ field }) => (
          <HumanCheck
            question={captcha.data?.question}
            loadError={captcha.isError ? captcha.error : undefined}
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={err.captchaAnswer?.message}
            onRefresh={refreshCaptcha}
          />
        )}
      />

      <Controller
        control={control}
        name="acceptedTerms"
        render={({ field }) => <GuidelinesCheck checked={field.value} onChange={field.onChange} error={err.acceptedTerms?.message} onOpen={openWeb} />}
      />

      <GradientButton
        title={t("mobile.auth.signupSubmit", "Create account")}
        loadingTitle={t("mobile.auth.creatingAccount", "Creating your account…")}
        loading={signup.isPending}
        disabled={!captcha.data}
        onPress={() => void submit()}
      />

      <AuthLinkLine text={t("mobile.auth.haveAccount", "Already have an account?")} link={t("mobile.auth.logIn", "Log in")} onPress={() => router.replace("/login")} />
    </AuthShell>
  );
}
