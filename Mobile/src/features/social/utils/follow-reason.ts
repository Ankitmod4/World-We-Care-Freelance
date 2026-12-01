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
      return t("mobile.social.reasonFollowedByOne", "Followed by someone you follow");
    case "followedByMany":
      return t("mobile.social.reasonFollowedByMany", "Followed by {count} people you follow", { count: r.n });
    case "postingThisWeek":
      return t("mobile.social.reasonPostingThisWeek", "Posting this week");
    case "newHere":
      return t("mobile.social.reasonNewHere", "New here too");
  }
}
