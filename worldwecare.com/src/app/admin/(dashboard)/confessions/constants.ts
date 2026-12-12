/** The queue's tabs, in order. PENDING is the queue itself. Server-safe (no "use client"). */
export const STATUS_TABS = ["PENDING", "REPORTED", "APPROVED", "REJECTED", "REMOVED", "ALL"] as const;
export type StatusTab = (typeof STATUS_TABS)[number];

/** The wall's report queue tabs. */
export const REPORT_TABS = ["OPEN", "RESOLVED", "DISMISSED"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];
