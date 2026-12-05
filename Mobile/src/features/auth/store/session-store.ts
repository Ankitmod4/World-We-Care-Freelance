/**
 * Session state machine. The root layout routes on `status`:
 *
 *   loading     → splash screen stays up
 *   offline     → "can't connect" screen; only at start-up, when the server
 *                 couldn't be asked at all (no signal, server down)
 *   signedOut   → (auth) stack: login / signup / forgot password
 *   unverified  → verify-email gate (backend middleware blocks most APIs with 403)
 *   signedIn    → (app) stack: tabs and everything else
 *
 * The session itself lives in HttpOnly cookies held by the native networking
 * layer, so this store only keeps what the UI needs: the status and the profile.
 */
import { create } from "zustand";
import { isApiError, queryClient, setUnauthorizedHandler } from "@/lib/api";
import type { Account } from "@/types/api-types";
import { forgetPushToken, storedPushToken, unregisterPush } from "@/features/notifications/push";
import { authApi } from "../api/auth-api";

export type SessionStatus = "loading" | "offline" | "signedOut" | "unverified" | "signedIn";

/**
 * No answer about the session at all: no connection, the server is down or
 * restarting, or it's asking us to slow down. Only a real answer (401, or a
 * profile of null) means signed out.
 */
function noAnswer(e: unknown): boolean {
  if (!isApiError(e)) return true;
  return e.isNetworkError || e.status >= 500 || e.status === 408 || e.status === 429;
}

interface SessionState {
  status: SessionStatus;
  user: Account.AccountMyProfile | null;
  /** While unverified: where the confirmation link went (pending address first). */
  unverifiedEmail: string | null;
  /** Asks the backend who we are and sets the status. Safe to call any time. */
  refresh: () => Promise<SessionStatus>;
  /** Call after a successful login or signup. */
  afterSignIn: () => Promise<SessionStatus>;
  /** Signs out on the server (best effort) and wipes local state. */
  signOut: () => Promise<void>;
  /** Wipes local state only (used when the server already said 401). */
  clearLocal: () => void;
}

export const useSession = create<SessionState>((set, get) => ({
  status: "loading",
  user: null,
  unverifiedEmail: null,

  refresh: async () => {
    try {
      return await loadProfile(set);
    } catch (e) {
      if (noAnswer(e)) {
        // Already in: stay in (screens show their own errors and the offline
        // strip). At start-up: wait for the connection, not the login screen.
        const current = get().status;
        if (current === "signedIn" || current === "unverified") return current;
        set({ status: "offline" });
        return "offline";
      }
      if (!(isApiError(e) && e.needsVerification)) {
        set({ status: "signedOut", user: null, unverifiedEmail: null });
        return "signedOut";
      }
      // The middleware decides from cookies alone: a verified account whose
      // "verified" cookie is missing (app start, cleared jar) also gets 403.
      // Re-mint it once and retry before showing the gate.
      const check = await authApi.refreshVerified().catch(() => null);
      if (check?.verified) {
        try {
          return await loadProfile(set);
        } catch {
          // Fall through to the gate; its polling will retry.
        }
      }
      set({ status: "unverified", user: null, unverifiedEmail: check?.pendingEmail ?? check?.email ?? null });
      return "unverified";
    }
  },

  // refresh() re-mints the wwc-user-verified cookie (POST refresh-verified)
  // whenever the profile call answers 403 needsVerification.
  afterSignIn: () => get().refresh(),

  signOut: async () => {
    // Stop pushes to this device first, while the session still exists.
    // The token also goes to logout as a backstop if the DELETE failed.
    const pushToken = await storedPushToken();
    await unregisterPush();
    try {
      await authApi.logout(pushToken);
    } catch {
      // Offline: still sign out locally. The cookie expires on its own.
    }
    get().clearLocal();
  },

  clearLocal: () => {
    // Session gone (401, deactivate, delete): the server already dropped or
    // will move this device's token; just forget it locally.
    void forgetPushToken();
    queryClient.clear();
    set({ status: "signedOut", user: null, unverifiedEmail: null });
  },
}));

type SetSession = (patch: Partial<SessionState>) => void;

/** GET /api/user/profile → signedIn / signedOut. Throws the API error (403 needsVerification included). */
async function loadProfile(set: SetSession): Promise<SessionStatus> {
  const { profile } = await authApi.me();
  const status: SessionStatus = profile ? "signedIn" : "signedOut";
  set({ status, user: profile, unverifiedEmail: null });
  return status;
}

// Any 401 from any endpoint means the session is gone (expired, revoked, banned).
setUnauthorizedHandler(() => {
  if (useSession.getState().status === "signedIn") useSession.getState().clearLocal();
});
