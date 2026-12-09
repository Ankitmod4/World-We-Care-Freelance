import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useT } from "@/lib/i18n";
import { pageArea, usePageColor, useTheme } from "@/theme";
import { AppText, ColoredPage, IconButton } from "@/ui";

/** Column width on tablets / desktop web. */
export const AUTH_MAX_WIDTH = 440;

/** Side padding of the signed-out pages (18 in the designs), centring the column on wide screens. */
export function useAuthGutter(): number {
  const { width } = useWindowDimensions();
  return Math.max(18, (width - AUTH_MAX_WIDTH) / 2);
}

export interface AuthShellProps {
  title: string;
  /** Second line of the title, in gold ("back." under "Welcome"). Makes the title big. */
  titleAccent?: string;
  subtitle?: string;
  /** Shows the glass back square. */
  onBack?: () => void;
  /** Small serif title beside the back square ("Join"). */
  headerTitle?: string;
  /** Alert shown in place of the subtitle ("Two fields need a look."). */
  banner?: ReactNode;
  /** Kept for older call sites; the header is the same everywhere now. */
  compactHero?: boolean;
  children: ReactNode;
}

/**
 * Layout for signed-out forms (Join, Log in, Forgot password, Choose a new
 * password): glass back square, serif title, muted line, then the form, on
 * the Midnight / Pearl background. One centred column on wide screens.
 */
export function AuthShell(props: AuthShellProps) {
  // The staff sign-in already sits on a coloured page.
  const colored = usePageColor();
  return (
    <ColoredPage area={colored ? null : pageArea("index")}>
      <Shell {...props} />
    </ColoredPage>
  );
}

function Shell({ title, titleAccent, subtitle, onBack, headerTitle, banner, children }: AuthShellProps) {
  const { spacing, gold } = useTheme();
  const t = useT();
  const insets = useSafeAreaInsets();
  const gutter = useAuthGutter();
  const { width, height } = useWindowDimensions();
  // Tablets / desktop web: the column sits in the middle of the screen.
  const centred = width >= 600 && height >= 700;
  const big = !!titleAccent;
  const titleStyle = big ? { fontSize: 33, lineHeight: 35 } : { fontSize: 23, lineHeight: 28 };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: "transparent" }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, justifyContent: centred ? "center" : "flex-start", paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.xxl, paddingHorizontal: gutter }}
      >
        {onBack ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.md + 2, minHeight: 38 }}>
            <IconButton icon="chevron-left" tone="glass" label={t("mobile.auth.goBack", "Go back")} onPress={onBack} />
            {headerTitle ? (
              <AppText display style={{ flex: 1, fontSize: 20, lineHeight: 25 }}>
                {headerTitle}
              </AppText>
            ) : null}
          </View>
        ) : (
          // No back square (Log in): the title starts where it would have been.
          <View style={{ height: 38 + spacing.sm }} />
        )}

        <View style={{ marginTop: onBack && headerTitle ? spacing.sm : spacing.lg + 4, gap: spacing.sm - 2, marginBottom: spacing.lg + 2 }}>
          <AppText display accessibilityRole="header" style={titleStyle}>
            {title}
            {titleAccent ? (
              <AppText display style={[titleStyle, { color: gold }]}>
                {"\n"}
                {titleAccent}
              </AppText>
            ) : null}
          </AppText>
          {banner ? (
            <View style={{ marginTop: spacing.sm + 2 }}>{banner}</View>
          ) : subtitle ? (
            <AppText tone="muted" style={{ fontSize: 14, lineHeight: 18, letterSpacing: -0.1, marginTop: big ? spacing.xs + 2 : 0 }}>
              {subtitle}
            </AppText>
          ) : null}
        </View>

        <View style={{ gap: spacing.md - 1 }}>{children}</View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

/** "New here? Create an account": muted words + a gold link, centred, wraps on small screens. */
export function AuthLinkLine({ text, link, onPress }: { text: string; link: string; onPress: () => void }) {
  const { gold, spacing } = useTheme();
  return (
    <View style={{ paddingVertical: spacing.xs, alignItems: "center" }}>
      <AppText tone="muted" align="center" style={{ fontSize: 13, lineHeight: 18 }}>
        {text}{" "}
        <AppText onPress={onPress} accessibilityRole="link" style={{ fontSize: 13, lineHeight: 18, color: gold }}>
          {link}
        </AppText>
      </AppText>
    </View>
  );
}
