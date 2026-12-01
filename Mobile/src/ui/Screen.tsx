import type { ReactNode } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, type ViewStyle } from "react-native";
import { SafeAreaView, type Edge } from "react-native-safe-area-context";
import type { WashName } from "@/theme";
import { useTheme } from "@/theme";
import { AmbientBackground } from "./glass/AmbientBackground";

export interface ScreenProps {
  children: ReactNode;
  /** Wrap content in a ScrollView (forms, static pages). Lists should pass false. */
  scroll?: boolean;
  /** Safe-area edges to pad. Screens under a header usually skip "top". */
  edges?: Edge[];
  /** The area's ambient wash (see AmbientBackground). */
  wash?: WashName;
  contentStyle?: ViewStyle;
}

/** Every screen sits on the AmbientBackground; content above it is transparent. */
export function Screen({ children, scroll = false, edges = ["top", "bottom"], wash = "brand", contentStyle }: ScreenProps) {
  const { spacing } = useTheme();
  const padding: ViewStyle = { padding: spacing.lg, gap: spacing.lg };

  return (
    <View style={{ flex: 1 }}>
      <AmbientBackground wash={wash} />
      <SafeAreaView edges={edges} style={{ flex: 1 }}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
          {scroll ? (
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={[{ flexGrow: 1 }, padding, contentStyle]}
            >
              {children}
            </ScrollView>
          ) : (
            <View style={[{ flex: 1 }, contentStyle]}>{children}</View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}
