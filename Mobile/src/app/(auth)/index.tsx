import { router } from "expo-router";
import { ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AUTH_MAX_WIDTH, LanguagePill, WelcomeOrbit, useAuthGutter } from "@/features/auth";
import { useT } from "@/lib/i18n";
import { pageArea, useTheme } from "@/theme";
import { AppText, Button, ColoredPage } from "@/ui";

/**
 * Welcome: the first page a signed-out visitor sees. The app icon in its
 * orbit of people, "People helping people.", then Create a free account /
 * Log in. The language pill switches the app language before signing up.
 */
export default function WelcomeScreen() {
  const { spacing, gold } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = useAuthGutter();
  const { width, height } = useWindowDimensions();
  // Tablets / desktop web: the column sits in the middle of the screen.
  const centred = width >= 600 && height >= 760;
  const column = Math.min(width, AUTH_MAX_WIDTH + 36);

  return (
    <ColoredPage area={pageArea("index")}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: centred ? "center" : "flex-start", paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xxl, paddingHorizontal: gutter }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, minHeight: 34 }}>
          <AppText display accessibilityRole="header" style={{ flex: 1, fontSize: 18.5, lineHeight: 23 }}>
            World We Care
          </AppText>
          <LanguagePill />
        </View>

        <View style={{ marginHorizontal: -gutter, marginTop: spacing.sm, alignItems: "center" }}>
          <WelcomeOrbit width={column} />
        </View>

        <AppText display style={{ marginTop: spacing.sm - 2, fontSize: 33, lineHeight: 35 }}>
          {t("mobile.auth.welcomeTitle", "People helping")}
          {"\n"}
          <AppText display style={{ fontSize: 33, lineHeight: 35, color: gold }}>
            {t("mobile.auth.welcomeTitleAccent", "people.")}
          </AppText>
        </AppText>
        <AppText tone="muted" style={{ marginTop: spacing.sm + 2, fontSize: 13.5, lineHeight: 18, letterSpacing: -0.15 }}>
          {t("mobile.auth.welcomeLede", "A warm, safe place to share how you're doing, cheer each other on and find help close to home.")}
        </AppText>

        <View style={{ marginTop: spacing.xl - 2, gap: spacing.md - 2 }}>
          <Button title={t("mobile.auth.createFreeAccount", "Create a free account")} icon="arrow-forward" onPress={() => router.push("/signup")} />
          <Button title={t("mobile.auth.logIn", "Log in")} variant="secondary" onPress={() => router.push("/login")} />
        </View>
        <AppText tone="muted" align="center" style={{ marginTop: spacing.md, fontSize: 12, lineHeight: 16 }}>
          {t("mobile.auth.postWithoutName", "You can always post without your name.")}
        </AppText>
      </ScrollView>
    </ColoredPage>
  );
}
