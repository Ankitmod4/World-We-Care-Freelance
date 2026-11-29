/**
 * Admin session (separate from the member session). Cookie-only, and there is
 * no "who am I" endpoint (admin-core gap), so the app probes a cheap admin
 * endpoint: 200 = signed in, 401 = signed out. The admin role is unknown, so
 * owner/admin-only actions show the server's 403 message when refused.
 */
import { create } from "zustand";
import { isApiError, queryClient } from "@/lib/api";
import { adminAuthApi, categoriesAdmin } from "../api/admin-api";

export type AdminStatus = "unknown" | "checking" | "signedOut" | "signedIn";

interface AdminSessionState {
  status: AdminStatus;
  email: string | null;
  check: () => Promise<AdminStatus>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Called when any admin request comes back 401. */
  expired: () => void;
}

export const useAdminSession = create<AdminSessionState>((set, get) => ({
  status: "unknown",
  email: null,

  check: async () => {
    set({ status: "checking" });
    try {
      await categoriesAdmin.list("article");
      set({ status: "signedIn" });
      return "signedIn";
    } catch (e) {
      // Network problems shouldn't look like "signed out"; only a 401 does.
      const status: AdminStatus = isApiError(e) && e.status === 401 ? "signedOut" : get().email ? "signedIn" : "signedOut";
      set({ status });
      return status;
    }
  },

  login: async (email, password) => {
    await adminAuthApi.login({ email: email.trim().toLowerCase(), password });
    set({ status: "signedIn", email: email.trim().toLowerCase() });
  },

  logout: async () => {
    try {
      await adminAuthApi.logout();
    } catch {
      // Clear locally either way.
    }
    queryClient.removeQueries({ queryKey: ["admin"] });
    set({ status: "signedOut", email: null });
  },

  expired: () => {
    queryClient.removeQueries({ queryKey: ["admin"] });
    set({ status: "signedOut" });
  },
}));
