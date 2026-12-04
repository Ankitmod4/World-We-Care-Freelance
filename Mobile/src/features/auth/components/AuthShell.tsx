import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { pageArea, usePageColor, usePageGround, useTheme } from "@/theme";
import { AppText, ColoredPage } from "@/ui";
import { AuthHero } from "./AuthHero";

/** Width at which the auth screens switch from full-bleed to a centred card. */
const WIDE_BREAKPOINT = 640;
const CARD_MAX_WIDTH = 440;

export interface AuthShellProps {
  title: string;
  subtitle?: string;
  /** Shows a back button on the header. */
  onBack?: () => void;
  /** Smaller header for long forms (sign up). */
  compactHero?: boolean;
  children: ReactNode;
}

/**
 * Layout for signed-out screens: gradient brand header + a rounded form card
 * that overlaps it. Phones: full-bleed. Tablets / desktop web: a centred card.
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

function Shell({ title, subtitle, onBack, compactHero = false, children }: AuthShellProps) {
  const { colors, spacing, radius } = useTheme();
  const ground = usePageGround();
  const { width, height } = useWindowDimensions();
  const wide = width >= WIDE_BREAKPOINT;
  const compact = compactHero || height < 720;

  const card = (
    <View
      style={{
        width: "100%",
        maxWidth: wide ? CARD_MAX_WIDTH : undefined,
        flexGrow: wide ? 0 : 1,
        backgroundColor: colors.surface,
        borderRadius: wide ? radius.xxl : 0,
        borderWidth: wide ? 1 : 0,
        borderColor: colors.border,
        overflow: "hidden",
      }}
    >
      <AuthHero compact={compact} underStatusBar={!wide} minHeight={wide || compactHero ? undefined : Math.round(height * 0.36)} onBack={onBack} />
      <View
        style={{
          flexGrow: 1,
          marginTop: -radius.xxl,
          backgroundColor: colors.surface,
          borderTopLeftRadius: radius.xxl,
          borderTopRightRadius: radius.xxl,
          paddingHorizontal: spacing.xl,
          paddingTop: spacing.xl,
          paddingBottom: spacing.xxl,
          gap: spacing.lg,
        }}
      >
        <View style={{ gap: spacing.xs }}>
          <AppText variant="title" accessibilityRole="header">
            {title}
          </AppText>
          {subtitle ? <AppText tone="muted">{subtitle}</AppText> : null}
        </View>
        {children}
      </View>
    </View>
  );

  return (
    <SafeAreaView
      edges={wide ? ["top", "bottom"] : ["bottom"]}
      style={{ flex: 1, backgroundColor: wide ? ground : colors.surface }}
    >
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{
            flexGrow: 1,
            alignItems: "center",
            justifyContent: wide ? "center" : "flex-start",
            padding: wide ? spacing.xl : 0,
          }}
        >
          {card}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
