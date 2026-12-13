import { msg } from "@/lib/i18n";
import { areas, statusColors } from "@/theme";
import type { IconName } from "@/ui";
import type { Account } from "@/types/api-types";

export interface NotificationMeta {
  icon: IconName;
  /** #RRGGBB tint for the icon circle. */
  color: string;
}

/** Icon + colour per notification type (account.md → Notifications → Inbox). */
export function notificationMeta(type: Account.AccountNotificationType): NotificationMeta {
  switch (type) {
    case "CRISIS_ALERT":
      return { icon: "sos", color: statusColors.danger };
    case "CHAT_REPLY":
    case "COMMENT_REPLY":
      return { icon: "reply", color: areas.search.color };
    case "CHAT_MENTION":
      return { icon: "alternate-email", color: areas.search.color };
    case "CHAT_REACTION":
      return { icon: "add-reaction", color: areas.saved.color };
    case "DIRECT_MESSAGE":
      return { icon: "mail-outline", color: areas.profile.color };
    case "POST_LIKE":
      return { icon: "favorite", color: areas.saved.color };
    case "POST_COMMENT":
      return { icon: "chat-bubble-outline", color: areas.profile.color };
    case "FOLLOW":
      return { icon: "person-add-alt", color: areas.social.color };
    case "EVENT_APPROVED":
    case "PLACE_APPROVED":
    case "PETITION_APPROVED":
    case "CAMPAIGN_APPROVED":
    case "TOWN_HERO_APPROVED":
      return { icon: "check-circle", color: statusColors.success };
    case "EVENT_REJECTED":
    case "PLACE_REJECTED":
    case "PETITION_REJECTED":
    case "CAMPAIGN_REJECTED":
    case "TOWN_HERO_REJECTED":
    case "PAYOUT_REJECTED":
      return { icon: "highlight-off", color: statusColors.danger };
    case "EVENT_REMINDER":
      return { icon: "event", color: areas.events.color };
    case "EVENT_UPDATED":
    case "EVENT_CANCELLED":
      return { icon: "event-busy", color: statusColors.warning };
    case "DONATION_RECEIVED":
      return { icon: "volunteer-activism", color: areas.progress.color };
    case "PAYOUT_APPROVED":
    case "PAYOUT_PAID":
      return { icon: "payments", color: statusColors.success };
    case "VERIFICATION_UPDATE":
      return { icon: "verified-user", color: areas.profile.color };
    case "CONFESSION_UPDATE":
      return { icon: "format-quote", color: areas.journal.color };
    case "AID_UPDATE":
      return { icon: "volunteer-activism", color: areas.live.color };
    case "COURSE_UPDATE":
      return { icon: "menu-book", color: areas.library.color };
    case "SUPPORT_UPDATE":
      return { icon: "support-agent", color: areas.profile.color };
    case "ANNOUNCEMENT":
      return { icon: "campaign", color: areas.admin.color };
    case "CLASS_REMINDER":
      return { icon: "schedule", color: areas.library.color };
    case "SYSTEM":
    // A type newer than this version of the app.
    default:
      return { icon: "campaign", color: areas.notifications.color };
  }
}

export type NotificationBucket = "today" | "week" | "earlier";

/** Heading per bucket; translate at render time with `t.msg(...)`. */
export const NOTIFICATION_BUCKET_LABEL = {
  today: msg("mobile.notifications.bucketToday", "Today"),
  week: msg("mobile.notifications.bucketThisWeek", "This week"),
  earlier: msg("mobile.notifications.bucketEarlier", "Earlier"),
} as const;

/** Today / this week / earlier bucket for grouping the inbox. */
export function notificationBucket(iso: string, now = new Date()): NotificationBucket {
  const d = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= startOfToday) return "today";
  if (d.getTime() >= startOfToday - 6 * 86_400_000) return "week";
  return "earlier";
}
