/**
 * Admin console. Separate admin session (cookie `wwc-admin-session`); shows the
 * staff sign-in until it exists. Every screen draws its own Design.md header.
 */
import { useEffect } from "react";
import { Stack } from "expo-router";
import { AdminLogin } from "@/features/admin/components/AdminLogin";
import { useAdminSession } from "@/features/admin";
import { pageArea, useTheme } from "@/theme";
import { ColoredPage, pageLayout, PageLoader, PageSkeleton, pageTransition, StackPage } from "@/ui";

export default function AdminLayout() {
  const { colors } = useTheme();
  const status = useAdminSession((s) => s.status);
  const check = useAdminSession((s) => s.check);

  useEffect(() => {
    if (status === "unknown") void check();
  }, [status, check]);

  if (status === "unknown" || status === "checking") {
    return (
      <ColoredPage area={pageArea("admin/index")}>
        <PageSkeleton layout="tiles" />
      </ColoredPage>
    );
  }
  if (status !== "signedIn") return <AdminLogin />;

  return (
    <Stack
      screenOptions={{ headerShown: false, ...pageTransition, contentStyle: { backgroundColor: colors.ground } }}
      screenLayout={({ route, navigation, children }) => (
        <StackPage navigation={navigation} routeKey={route.key}>
          <ColoredPage area={pageArea(`admin/${route.name}`)}>
            <PageLoader layout={pageLayout(`admin/${route.name}`)}>{children}</PageLoader>
          </ColoredPage>
        </StackPage>
      )}
    />
  );
}
