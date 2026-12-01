import { useEffect, type ReactNode } from "react";
import { Platform, View } from "react-native";
import { NavigationBar } from "expo-navigation-bar";
import * as SystemUI from "expo-system-ui";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { bindAppFocus, queryClient } from "@/lib/api";
import { sceneFor, useAccessibilitySync, useColorSchemeResolved, useTheme } from "@/theme";
import { PromptHost, ToastHost, WebGlobalStyles } from "@/ui";

/** Every app-wide provider, in one place. The root layout wraps everything in this. */
export function AppProviders({ children }: { children: ReactNode }) {
  const scheme = useColorSchemeResolved();
  const { colors } = useTheme();

  useEffect(() => bindAppFocus(), []);
  useAccessibilitySync();

  // The window behind the app shows wherever the app doesn't draw — e.g. the
  // gesture-bar strip while it is revealed by a swipe. Left alone it is white;
  // paint it the colour the screen ends in, so it never flashes white.
  const edgeColor = sceneFor(scheme, "brand")?.bottomEdge ?? colors.ground;
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(edgeColor).catch(() => {});
  }, [edgeColor]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        <WebGlobalStyles />
        {/* Android navigation bar: hidden (immersive), by product decision, so the
            app always fills the screen. It slides back in when the member swipes
            up from the bottom edge, then hides again on its own. */}
        {Platform.OS === "android" ? <NavigationBar hidden style={scheme === "dark" ? "light" : "dark"} /> : null}
        <View style={{ flex: 1, backgroundColor: edgeColor }}>
          {children}
          <ToastHost />
          <PromptHost />
        </View>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
