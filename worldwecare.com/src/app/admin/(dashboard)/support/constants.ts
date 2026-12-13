/** The support queue's tabs and filters, in order. Server-safe (no "use client"). */
export const FILTER_TABS = ["ACTIVE", "OPEN", "WAITING_MEMBER", "RESOLVED", "CLOSED", "ALL"] as const;
export type FilterTab = (typeof FILTER_TABS)[number];

export const KINDS = ["SUPPORT", "COMPLAINT", "DISPUTE", "APPEAL"] as const;
export type KindKey = (typeof KINDS)[number];

/** "" is everyone's. */
export const ASSIGNED = ["", "me", "none"] as const;
export type AssignedKey = (typeof ASSIGNED)[number];

export const STATUSES = ["OPEN", "WAITING_MEMBER", "RESOLVED", "CLOSED"] as const;
export const PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;
