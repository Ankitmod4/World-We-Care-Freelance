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

export interface ChoiceOptions<T extends string> {
  title: string;
  message?: string;
  choices: readonly { value: T; label: string }[];
}

/**
 * Ask the user to pick one of a few actions. Cancel, Back and tapping outside
 * all resolve null, so nothing happens unless a choice was really made. Use
 * this instead of `confirmAction` when *both* answers do something.
 */
export function chooseAction<T extends string>({ title, message, choices }: ChoiceOptions<T>): Promise<T | null> {
  const t = getT();
  if (Platform.OS === "web") {
    // window.confirm only has two buttons, so offer the choices one at a time.
    const picked = typeof window === "undefined" ? undefined : choices.find((c) => window.confirm([title, message, c.label].filter(Boolean).join("\n\n")));
    return Promise.resolve(picked?.value ?? null);
  }
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: t("mobile.common.cancel", "Cancel"), style: "cancel", onPress: () => resolve(null) },
        ...choices.map((c) => ({ text: c.label, onPress: () => resolve(c.value) })),
      ],
      { cancelable: true, onDismiss: () => resolve(null) },
    );
  });
}
