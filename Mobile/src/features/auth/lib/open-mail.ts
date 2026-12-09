import { Linking, Platform } from "react-native";
import * as WebBrowser from "expo-web-browser";

/** Inboxes on the web for the big mail providers, by address domain. */
const WEBMAIL: Record<string, string> = {
  "gmail.com": "https://mail.google.com/mail/u/0/#inbox",
  "googlemail.com": "https://mail.google.com/mail/u/0/#inbox",
  "outlook.com": "https://outlook.live.com/mail/",
  "hotmail.com": "https://outlook.live.com/mail/",
  "live.com": "https://outlook.live.com/mail/",
  "msn.com": "https://outlook.live.com/mail/",
  "yahoo.com": "https://mail.yahoo.com/",
  "ymail.com": "https://mail.yahoo.com/",
  "icloud.com": "https://www.icloud.com/mail",
  "me.com": "https://www.icloud.com/mail",
  "mac.com": "https://www.icloud.com/mail",
  "proton.me": "https://mail.proton.me/",
  "protonmail.com": "https://mail.proton.me/",
  "aol.com": "https://mail.aol.com/",
};

function webmailFor(email?: string | null): string | undefined {
  const domain = email?.split("@")[1]?.trim().toLowerCase();
  return domain ? WEBMAIL[domain] : undefined;
}

/** Whether "Open email app" can do something useful here. On the web only for known providers. */
export function canOpenMail(email?: string | null): boolean {
  return Platform.OS !== "web" || !!webmailFor(email);
}

/**
 * Opens the member's inbox: the Mail app on iOS, the provider's inbox in the
 * browser for the big providers, else the phone's mail app chooser.
 */
export async function openMail(email?: string | null): Promise<void> {
  const web = webmailFor(email);
  if (Platform.OS === "ios") {
    try {
      await Linking.openURL("message://");
      return;
    } catch {
      // No Mail app: fall through.
    }
  }
  if (web) {
    await WebBrowser.openBrowserAsync(web);
    return;
  }
  if (Platform.OS !== "web") await Linking.openURL("mailto:");
}
