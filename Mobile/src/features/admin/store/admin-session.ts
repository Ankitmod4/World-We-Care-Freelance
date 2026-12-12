/**
 * Admin session (separate from the member session). Cookie-only; the app asks
 * GET /api/admin/auth/me who is signed in: 200 = signed in (with name, Super
 * Admin flag and the permissions their roles allow), 401 = signed out. Those
 * decide which screens and actions are shown (see utils/roles.ts); the server
 * still enforces every gate.
 */
import { create } from "zustand";
import { isApiError, queryClient } from "@/lib/api";
import type { AdminCore } from "@/types/api-types";
import { adminAuthApi } from "../api/admin-api";
import { adminMeApi } from "../api/admin-core-api";
import { adminCan, type AdminPermission } from "../utils/roles";

export type AdminStatus = "unknown" | "checking" | "signedOut" | "signedIn";
export type AdminIdentity = AdminCore.AdminMeResponse["admin"];

interface AdminSessionState {
  status: AdminStatus;
  admin: AdminIdentity | null;
  email: string | null;
  check: () => Promise<AdminStatus>;
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  /** Called when any admin request comes back 401. */
  expired: () => void;
}

export const useAdminSession = create<AdminSessionState>((set, get) => ({
  status: "unknown",
  admin: null,
  email: null,

  check: async () => {
    set({ status: "checking" });
    try {
      const { admin } = await adminMeApi.me();
      set({ status: "signedIn", admin, email: admin.email });
      return "signedIn";
    } catch (e) {
      // Network problems shouldn't look like "signed out"; only a 401 does.
      const status: AdminStatus = isApiError(e) && e.status === 401 ? "signedOut" : get().admin ? "signedIn" : "signedOut";
      set(status === "signedOut" ? { status, admin: null, email: null } : { status });
      return status;
    }
  },

  login: async (email, password) => {
    await adminAuthApi.login({ email: email.trim().toLowerCase(), password });
    try {
      const { admin } = await adminMeApi.me();
      set({ status: "signedIn", admin, email: admin.email });
    } catch {
      // Signed in, but the role couldn't be read yet; privileged actions stay hidden until a re-check.
      set({ status: "signedIn", admin: null, email: email.trim().toLowerCase() });
    }
  },

  logout: async () => {
    try {
      await adminAuthApi.logout();
    } catch {
      // Clear locally either way.
    }
    queryClient.removeQueries({ queryKey: ["admin"] });
    set({ status: "signedOut", admin: null, email: null });
  },

  expired: () => {
    queryClient.removeQueries({ queryKey: ["admin"] });
    set({ status: "signedOut", admin: null });
  },
}));

/** The signed-in admin's role, or null while unknown. */
export function useAdminRole(): AdminCore.AdminRole | null {
  return useAdminSession((s) => s.admin?.role ?? null);
}

/** Whether the signed-in admin's roles allow `perm` (false while unknown). */
export function useAdminCan(perm: AdminPermission): boolean {
  return useAdminSession((s) => adminCan(s.admin, perm));
}
