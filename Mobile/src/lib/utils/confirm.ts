import { Alert, Platform } from "react-native";
import { getT } from "@/lib/i18n/current";

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
}

/**
 * Ask the user to confirm an action. Native shows Alert.alert; on the web
 * (where react-native-web's Alert is a no-op) it falls back to window.confirm.
 * Resolves true when the user confirms.
 */
export function confirmAction(opts: ConfirmOptions): Promise<boolean> {
  const t = getT();
  const {
    title,
    message,
    confirmText = t("mobile.common.ok", "OK"),
    cancelText = t("mobile.common.cancel", "Cancel"),
    destructive = false,
  } = opts;
  if (Platform.OS === "web") {
    const text = message ? `${title}\n\n${message}` : title;
    return Promise.resolve(typeof window !== "undefined" && window.confirm(text));
  }
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: cancelText, style: "cancel", onPress: () => resolve(false) },
      { text: confirmText, style: destructive ? "destructive" : "default", onPress: () => resolve(true) },
    ], { cancelable: true, onDismiss: () => resolve(false) });
  });
}
