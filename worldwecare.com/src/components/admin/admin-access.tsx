"use client";

/**
 * The signed-in admin's access, for client components that hide what
 * the admin can't open (the sidebar, the settings tabs, buttons). The
 * server checks every page and API call anyway; this only keeps the
 * screen honest. Provided once by the admin layout.
 */
import { createContext, useContext } from "react";
import { can, canOpenPage, type AdminAccess, type AdminPermission } from "@/lib/admin-permissions";

const AccessContext = createContext<AdminAccess>({ isSuperAdmin: false, permissions: [] });

export function AdminAccessProvider({ access, children }: { access: AdminAccess; children: React.ReactNode }) {
  return <AccessContext.Provider value={access}>{children}</AccessContext.Provider>;
}

export function useAdminAccess(): AdminAccess {
  return useContext(AccessContext);
}

/** May the admin open this /admin page? */
export function useCanOpen(): (path: string) => boolean {
  const access = useAdminAccess();
  return (path) => canOpenPage(access, path);
}

/** Does the admin have this permission? */
export function useCan(permission: AdminPermission): boolean {
  return can(useAdminAccess(), permission);
}
