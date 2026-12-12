/** The queue's tabs, in order. SUBMITTED is the queue itself. Server-safe (no "use client"). */
export const STATUS_TABS = ["SUBMITTED", "NEEDS_INFO", "APPROVED", "REJECTED", "SUSPENDED", "ALL"] as const;
export type StatusTab = (typeof STATUS_TABS)[number];
