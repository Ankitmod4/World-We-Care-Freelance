/**
 * Root layout: providers + the auth gate.
 *
 * Stack.Protected shows exactly one branch for the current session status.
 * When the status changes (login, logout, 401, email confirmed), Expo Router
 * moves the user to the branch that is now allowed. No manual redirects needed.
 */
import { useEffect } from "react";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useSession } from "@/features/auth";
import { queryClient, setNeedsVerificationHandler } from "@/lib/api";
import { AppProviders } from "@/providers/AppProviders";
import { useTheme } from "@/theme";
import { AppCrash, CantConnect, pageTransition, ScreenCrash } from "@/ui";

void SplashScreen.preventAutoHideAsync();

/** An unexpected error replaces only the screen it happened on, or the whole app if the frame itself broke. */
export const unstable_settings = { screenErrorBoundary: ScreenCrash };
export { AppCrash as ErrorBoundary };

/**
 * Any API call answering 403 `needsVerification` (platform.md § D) while
 * signed in: re-check the session. refresh() re-mints the verified cookie
 * when the email is in fact confirmed, and otherwise moves the member to
 * the verify-email gate. One check at a time — refresh's own profile call
 * may answer 403 too, and must not start another.
 */
let verifyCheck: Promise<unknown> | null = null;
let lastVerifyCheck = 0;
setNeedsVerificationHandler(() => {
  if (verifyCheck || useSession.getState().status !== "signedIn") return;
  // Belt and braces against a refetch loop if the server ever disagrees with itself.
  if (Date.now() - lastVerifyCheck < 10_000) return;
  lastVerifyCheck = Date.now();
  verifyCheck = useSession
    .getState()
    .refresh()
    // Cookie re-minted and still signed in: retry whatever just failed.
    .then((status) => (status === "signedIn" ? queryClient.invalidateQueries({ refetchType: "active" }) : undefined))
    .catch(() => undefined)
    .finally(() => {
      verifyCheck = null;
    });
});

export default function RootLayout() {
  return (
    <AppProviders>
      <RootNavigator />
    </AppProviders>
  );
}

function RootNavigator() {
  const { colors } = useTheme();
  const status = useSession((s) => s.status);
  const refresh = useSession((s) => s.refresh);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (status !== "loading") void SplashScreen.hideAsync();
  }, [status]);

  if (status === "loading") return null; // native splash is still visible
  if (status === "offline") return <CantConnect retry={refresh} />;

  return (
    <Stack screenOptions={{ headerShown: false, ...pageTransition, contentStyle: { backgroundColor: colors.ground } }}>
      <Stack.Protected guard={status === "signedIn"}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={status === "unverified"}>
        <Stack.Screen name="verify-email" />
      </Stack.Protected>
      <Stack.Protected guard={status === "signedOut"}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      {/* Emailed links (deep links): work whatever the session status. */}
      <Stack.Screen name="verify" />
      <Stack.Screen name="verify-email-change" />
      {/* Reset link works signed in or out (success signs every session out). */}
      <Stack.Screen name="reset-password" />
      {/* Staff console: its own admin login, available whatever the member status. */}
      <Stack.Screen name="admin" />
    </Stack>
  );
}
