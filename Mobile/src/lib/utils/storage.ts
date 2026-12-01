/**
 * Tiny key-value storage for non-sensitive preferences (appearance, digest).
 * Native: expo-secure-store. Web: localStorage. Failures are ignored, so the
 * app still works in private browsing / when storage is unavailable.
 */
import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const PREFIX = "wwc.";

export async function getItem(key: string): Promise<string | null> {
  try {
    if (Platform.OS === "web") return typeof localStorage === "undefined" ? null : localStorage.getItem(PREFIX + key);
    return await SecureStore.getItemAsync(PREFIX + key);
  } catch {
    return null;
  }
}

export async function setItem(key: string, value: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.setItem(PREFIX + key, value);
      return;
    }
    await SecureStore.setItemAsync(PREFIX + key, value);
  } catch {
    // Not fatal: the preference just won't survive a restart.
  }
}

export async function getJson<T>(key: string, isValid: (v: unknown) => v is T): Promise<T | null> {
  const raw = await getItem(key);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    return isValid(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function setJson(key: string, value: unknown): Promise<void> {
  return setItem(key, JSON.stringify(value));
}

export async function removeItem(key: string): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (typeof localStorage !== "undefined") localStorage.removeItem(PREFIX + key);
      return;
    }
    await SecureStore.deleteItemAsync(PREFIX + key);
  } catch {
    // Not fatal.
  }
}
