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
    case "EVENT_CANCELLED":
      return { icon: "event-busy", color: statusColors.warning };
    case "DONATION_RECEIVED":
      return { icon: "volunteer-activism", color: areas.progress.color };
    case "PAYOUT_APPROVED":
    case "PAYOUT_PAID":
      return { icon: "payments", color: statusColors.success };
    case "SYSTEM":
      return { icon: "campaign", color: areas.notifications.color };
  }
}

/** "Today" / "This week" / "Earlier" bucket for grouping the inbox. */
export function notificationBucket(iso: string, now = new Date()): "Today" | "This week" | "Earlier" {
  const d = new Date(iso);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (d.getTime() >= startOfToday) return "Today";
  if (d.getTime() >= startOfToday - 6 * 86_400_000) return "This week";
  return "Earlier";
}
