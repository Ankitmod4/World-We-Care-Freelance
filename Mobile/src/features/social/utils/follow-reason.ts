import { getT, type TFunction } from "@/lib/i18n";
import type { Account } from "@/types/api-types";

/** Human line for a "who to follow" reason (strings from account.md → Who to follow). */
export function followReasonText(r: Account.AccountFollowReason, t: TFunction = getT()): string {
  switch (r.kind) {
    case "sharedRoom":
      return t("mobile.social.reasonSharedRoom", "Also in {room}", { room: r.room });
    case "sharedRooms":
      return t("mobile.social.reasonSharedRooms", "In {count} of your rooms", { count: r.n });
    case "followedByOne":
      return t("mobile.social.reasonFollowedByOne", "Inspires one of your inspirers");
    case "followedByMany":
      return t("mobile.social.reasonFollowedByMany", "Inspires {count} of your inspirers", { count: r.n });
    case "postingThisWeek":
      return t("mobile.social.reasonPostingThisWeek", "Posting this week");
    case "newHere":
      return t("mobile.social.reasonNewHere", "New here too");
  }
}
