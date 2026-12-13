/**
 * Announcements to members: one title and message, sent to everyone or to one
 * audience (teachers, responders, organisations, parents, students) as an
 * ANNOUNCEMENT notification. Needs members.announce.
 * Contract: the NotificationSettings namespace in @/types/api-types and
 * worldwecare.com/src/lib/announcements.ts.
 */
import { api } from "@/lib/api";
import type { NotificationSettings as N } from "@/types/api-types";

export const announcementsAdmin = {
  /** Sent announcements, newest first, plus how many members each audience reaches right now. */
  list: (page = 1) => api.get<N.AnnouncementsResponse>("/api/admin/announcements", { page }),
  /** title 3–120, body 3–1000, actionUrl "/path" or https. 201 with how many members it went to. */
  send: (b: N.AnnouncementInput) => api.post<N.AnnouncementSent>("/api/admin/announcements", b),
};
