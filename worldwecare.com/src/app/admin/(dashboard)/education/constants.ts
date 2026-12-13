/** The course queue's tabs, in order. PENDING is the review queue itself. Server-safe (no "use client"). */
export const FILTER_TABS = ["PENDING", "PUBLISHED", "REJECTED", "ARCHIVED", "REMOVED", "DRAFT", "ALL"] as const;
export type FilterTab = (typeof FILTER_TABS)[number];

/** Audiences that need a teacher verified to work with children. */
export const CHILD_AUDIENCES = ["TEENS", "CHILDREN", "ALL_AGES"] as const;
