/**
 * Push notifications (Expo push service).
 *
 * Contract: worldwecare.com/docs/features/account.md (Notifications → Push)
 * and platform.md § F. Every push mirrors an in-app notification; its
 * `data.url` is the notification's actionUrl (a website path).
 *
 *  - Never asks for permission on cold start. The OS prompt only follows
 *    the in-app primer card (shown once, after sign-in) or the settings row.
 *  - Skips gracefully (logs once) on web, simulators, and builds without an
 *    EAS project id (`extra.eas.projectId`, from env EAS_PROJECT_ID).
 *  - The token is stored locally so sign-out can unregister this device.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform } from "react-native";
import Constants from "expo-constants";
import * as Device from "expo-device";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { api, queryClient, queryKeys } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { getItem, removeItem, setItem } from "@/lib/utils/storage";
import { appRouteFor } from "@/lib/utils/web-path";
import type { Account } from "@/types/api-types";

const TOKEN_KEY = "push.token";
/** Set once the primer card has been answered (either way). */
const PRIMED_KEY = "push.primed";
/** This device opted out in Settings while the OS permission stays granted. */
const OPT_OUT_KEY = "push.optOut";
/** Must match ANDROID_CHANNEL_ID in worldwecare.com/src/lib/push.ts. */
const ANDROID_CHANNEL_ID = "default";

export type PushPermission = "granted" | "denied" | "undetermined" | "unsupported";

/* ── support ───────────────────────────────────────────────────── */

let loggedSkip = false;
function logSkipOnce(reason: string) {
  if (loggedSkip) return;
  loggedSkip = true;
  console.info(`[push] disabled: ${reason}`);
}

function projectId(): string | null {
  const extra = Constants.expoConfig?.extra as { eas?: { projectId?: unknown } } | undefined;
  const fromExtra = extra?.eas?.projectId;
  if (typeof fromExtra === "string" && fromExtra) return fromExtra;
  const fromEas = Constants.easConfig?.projectId;
  return typeof fromEas === "string" && fromEas ? fromEas : null;
}

/** Why push can't work in this build, or null when it can. */
export function pushUnsupportedReason(): string | null {
  const t = getT();
  if (Platform.OS === "web") return t("mobile.notifications.pushWebOnly", "Push notifications are only available in the mobile app.");
  if (!Device.isDevice) return t("mobile.notifications.pushNeedsDevice", "Push notifications need a real device (not a simulator).");
  if (!projectId()) return t("mobile.notifications.pushNotInBuild", "Push notifications aren't available in this version of the app yet.");
  return null;
}

function platformName(): Account.AccountPushPlatform {
  return Platform.OS === "ios" ? "ios" : Platform.OS === "android" ? "android" : "web";
}

/* ── permission & registration ────────────────────────────────── */

export async function getPushPermission(): Promise<PushPermission> {
  if (pushUnsupportedReason()) return "unsupported";
  try {
    const p = await Notifications.getPermissionsAsync();
    if (p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL) return "granted";
    return p.status === "undetermined" || p.canAskAgain ? "undetermined" : "denied";
  } catch {
    return "unsupported";
  }
}

let channelReady = false;
async function ensureAndroidChannel() {
  if (Platform.OS !== "android" || channelReady) return;
  // Created before the permission request so Android 13+ shows the prompt.
  const t = getT();
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: t("mobile.notifications.androidChannelName", "Notifications"),
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 200, 120, 200],
  });
  channelReady = true;
}

export type RegisterResult =
  | { ok: true; token: string }
  | { ok: false; reason: "unsupported" | "opted-out" | "denied" | "not-asked" | "error" };

/**
 * Get this device's Expo token and register it for the signed-in member.
 * `prompt: false` never shows the OS dialog (used on every launch to keep
 * the token fresh); `prompt: true` asks if the OS still allows asking.
 */
export async function registerForPush({ prompt }: { prompt: boolean }): Promise<RegisterResult> {
  const unsupported = pushUnsupportedReason();
  if (unsupported) {
    logSkipOnce(unsupported);
    return { ok: false, reason: "unsupported" };
  }
  if ((await getItem(OPT_OUT_KEY)) === "1") return { ok: false, reason: "opted-out" };
  try {
    await ensureAndroidChannel();
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) {
      if (!prompt) return { ok: false, reason: "not-asked" };
      if (!perm.canAskAgain && perm.status !== "undetermined") return { ok: false, reason: "denied" };
      perm = await Notifications.requestPermissionsAsync();
      if (!perm.granted) return { ok: false, reason: "denied" };
    }
    const id = projectId();
    if (!id) return { ok: false, reason: "unsupported" };
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: id });
    await api.post<Account.AccountRegisterPushTokenResponse>("/api/user/push-tokens", {
      token,
      platform: platformName(),
    } satisfies Account.AccountRegisterPushTokenRequest);
    await setItem(TOKEN_KEY, token);
    return { ok: true, token };
  } catch (e) {
    console.warn("[push] registration failed:", e instanceof Error ? e.message : e);
    return { ok: false, reason: "error" };
  }
}

/**
 * Unregister this device on the server (best effort) and forget the token.
 * Called by sign-out before the session cookie goes.
 */
export async function unregisterPush(): Promise<void> {
  const token = await getItem(TOKEN_KEY);
  if (!token) return;
  try {
    await api.delete<Account.AccountUnregisterPushTokenResponse>("/api/user/push-tokens", {
      token,
    } satisfies Account.AccountUnregisterPushTokenRequest);
  } catch {
    // Offline or session already gone: logout/account deletion clean up server-side.
  }
  await removeItem(TOKEN_KEY);
}

/** Forget the local token without calling the server (session already gone). */
export function forgetPushToken(): Promise<void> {
  return removeItem(TOKEN_KEY);
}

/** The token sign-out should hand to the logout endpoint as a backstop. */
export function storedPushToken(): Promise<string | null> {
  return getItem(TOKEN_KEY);
}

/* ── receiving ─────────────────────────────────────────────────── */

let handlerSet = false;
function setForegroundHandler() {
  if (handlerSet || Platform.OS === "web") return;
  handlerSet = true;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/** Responses already routed (a remount must not re-open the same tap). */
const handled = new Set<string>();

function openFromResponse(response: Notifications.NotificationResponse) {
  const id = response.notification.request.identifier;
  if (handled.has(id)) return;
  handled.add(id);
  const raw: unknown = response.notification.request.content.data?.url;
  const url = typeof raw === "string" && raw ? raw : null;
  const route = url ? appRouteFor(url) : null;
  void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
  router.push(route ?? "/notifications");
}

/**
 * Mount once in the signed-in layout. Keeps the token fresh (no prompt),
 * shows banners in the foreground, refreshes the inbox on receipt and routes
 * taps — including the tap that cold-started the app.
 */
export function usePushNotifications() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    setForegroundHandler();
    void registerForPush({ prompt: false });

    const received = Notifications.addNotificationReceivedListener(() => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.notifications.all });
    });
    const tapped = Notifications.addNotificationResponseReceivedListener(openFromResponse);

    let cancelled = false;
    void Notifications.getLastNotificationResponseAsync()
      .then((last) => {
        // Defer a tick so the navigator under this layout is ready.
        if (last && !cancelled) setTimeout(() => openFromResponse(last), 0);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      received.remove();
      tapped.remove();
    };
  }, []);
}

/* ── UI state ──────────────────────────────────────────────────── */

export interface PushStatus {
  loading: boolean;
  permission: PushPermission;
  /** Device-level opt-out from Settings. */
  optedOut: boolean;
  /** Registered with the server on this device. */
  enabled: boolean;
  busy: boolean;
  error: string | null;
  unsupportedReason: string | null;
  /** Turn push on (asks the OS if needed) or off for this device. */
  setEnabled: (on: boolean) => Promise<void>;
  openSystemSettings: () => void;
}

/** Permission + registration state for the Settings row. Re-reads when the app returns to the foreground. */
export function usePushStatus(): PushStatus {
  const [loading, setLoading] = useState(true);
  const [permission, setPermission] = useState<PushPermission>("undetermined");
  const [optedOut, setOptedOut] = useState(false);
  const [hasToken, setHasToken] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);

  const read = useCallback(async () => {
    const [perm, opt, token] = await Promise.all([getPushPermission(), getItem(OPT_OUT_KEY), getItem(TOKEN_KEY)]);
    if (!mounted.current) return;
    setPermission(perm);
    setOptedOut(opt === "1");
    setHasToken(!!token);
    setLoading(false);
  }, []);

  useEffect(() => {
    mounted.current = true;
    void read();
    const sub = AppState.addEventListener("change", (s) => {
      if (s !== "active") return;
      // Back from system settings: if permission was just granted, register.
      void getPushPermission().then(async (perm) => {
        if (perm === "granted" && (await getItem(OPT_OUT_KEY)) !== "1") await registerForPush({ prompt: false });
        await read();
      });
    });
    return () => {
      mounted.current = false;
      sub.remove();
    };
  }, [read]);

  const setEnabled = useCallback(
    async (on: boolean) => {
      setBusy(true);
      setError(null);
      try {
        if (on) {
          await removeItem(OPT_OUT_KEY);
          await setItem(PRIMED_KEY, "1");
          const r = await registerForPush({ prompt: true });
          const t = getT();
          if (!r.ok && r.reason === "error") setError(t("mobile.notifications.pushEnableFailed", "Couldn't turn on push notifications. Check your connection and try again."));
        } else {
          await setItem(OPT_OUT_KEY, "1");
          await unregisterPush();
        }
      } finally {
        await read();
        if (mounted.current) setBusy(false);
      }
    },
    [read],
  );

  const unsupportedReason = pushUnsupportedReason();
  return {
    loading,
    permission,
    optedOut,
    enabled: permission === "granted" && !optedOut && hasToken,
    busy,
    error,
    unsupportedReason,
    setEnabled,
    openSystemSettings: () => void Linking.openSettings(),
  };
}

/* ── primer ────────────────────────────────────────────────────── */

/** Delay after entering the signed-in area before the primer may appear. */
const PRIMER_DELAY_MS = 4000;

/**
 * Whether to show the one-time "Turn on notifications?" card. Only when the
 * OS hasn't been asked yet, push is supported, and the card was never answered.
 */
export function usePushPrimer() {
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pushUnsupportedReason()) return;
    let cancelled = false;
    const t = setTimeout(() => {
      void (async () => {
        const [primed, perm] = await Promise.all([getItem(PRIMED_KEY), getPushPermission()]);
        if (!cancelled && !primed && perm === "undetermined") setVisible(true);
      })();
    }, PRIMER_DELAY_MS);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, []);

  const accept = useCallback(async () => {
    setBusy(true);
    await setItem(PRIMED_KEY, "1");
    await registerForPush({ prompt: true });
    setBusy(false);
    setVisible(false);
  }, []);

  const dismiss = useCallback(() => {
    void setItem(PRIMED_KEY, "1");
    setVisible(false);
  }, []);

  return { visible, busy, accept, dismiss };
}
