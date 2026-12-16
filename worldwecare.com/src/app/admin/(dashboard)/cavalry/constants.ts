/** The queue's tabs, in order. PENDING is the queue itself. Server-safe (no "use client"). */
export const FILTER_TABS = ["PENDING", "REPORTED", "ACTIVE", "COMPLETED", "DONE", "REMOVED", "ALL"] as const;
export type FilterTab = (typeof FILTER_TABS)[number];

/** The two Cavalry sections an admin may moderate. */
export const SECTIONS = ["RESCUE", "FIRST_RESPONDERS"] as const;
export type SectionKey = (typeof SECTIONS)[number];

/** The Cavalry report queue tabs. */
export const REPORT_TABS = ["OPEN", "RESOLVED", "DISMISSED", "ALL"] as const;
export type ReportTab = (typeof REPORT_TABS)[number];
