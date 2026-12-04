/**
 * Admin console. Separate admin session (cookie `wwc-admin-session`); shows the
 * staff sign-in until it exists. Every screen draws its own Design.md header.
 */
import { useEffect } from "react";
import { Stack } from "expo-router";
import { AdminLogin } from "@/features/admin/components/AdminLogin";
import { useAdminSession } from "@/features/admin";
import { pageArea, useTheme } from "@/theme";
import { ColoredPage, LoadingView } from "@/ui";

export default function AdminLayout() {
  const { colors } = useTheme();
  const status = useAdminSession((s) => s.status);
  const check = useAdminSession((s) => s.check);

  useEffect(() => {
    if (status === "unknown") void check();
  }, [status, check]);

  if (status === "unknown" || status === "checking") return <LoadingView />;
  if (status !== "signedIn") return <AdminLogin />;

  return (
    <Stack
      screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.ground } }}
      screenLayout={({ route, children }) => <ColoredPage area={pageArea(`admin/${route.name}`)}>{children}</ColoredPage>}
    />
  );
}
