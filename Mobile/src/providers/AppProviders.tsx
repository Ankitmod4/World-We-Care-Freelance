import { useEffect, type ReactNode } from "react";
import { QueryClientProvider } from "@tanstack/react-query";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { bindAppFocus, queryClient } from "@/lib/api";
import { I18nProvider } from "@/lib/i18n";
import { useColorSchemeResolved } from "@/theme";
import { PromptHost, ToastHost, WebGlobalStyles } from "@/ui";

/** Every app-wide provider, in one place. The root layout wraps everything in this. */
export function AppProviders({ children }: { children: ReactNode }) {
  const scheme = useColorSchemeResolved();

  useEffect(() => bindAppFocus(), []);

  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style={scheme === "dark" ? "light" : "dark"} />
        <WebGlobalStyles />
        <I18nProvider>
          {children}
          <ToastHost />
          <PromptHost />
        </I18nProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
