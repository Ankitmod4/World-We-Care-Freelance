import { useEffect, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import * as SystemUI from "expo-system-ui";
import { bindAppFocus, queryClient } from "@/lib/api";
import { I18nProvider } from "@/lib/i18n";
import { palettes, useColorSchemeResolved } from "@/theme";
import { OfflineFrame, PromptHost, ToastHost, WebGlobalStyles } from "@/ui";

/** Every app-wide provider, in one place. The root layout wraps everything in this. */
export function AppProviders({ children }: { children: ReactNode }) {
  const scheme = useColorSchemeResolved();

  useEffect(() => bindAppFocus(), []);

  // What shows behind the app itself, e.g. while the keyboard slides in.
  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palettes[scheme].ground);
  }, [scheme]);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        <WebGlobalStyles />
        <I18nProvider>
          <OfflineFrame>
            {children}
            <ToastHost />
          </OfflineFrame>
          <PromptHost />
        </I18nProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
