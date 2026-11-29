import type { Account } from "@/types/api-types";

/** Human line for a "who to follow" reason (strings from account.md → Who to follow). */
export function followReasonText(r: Account.AccountFollowReason): string {
  switch (r.kind) {
    case "sharedRoom":
      return `Also in ${r.room}`;
    case "sharedRooms":
      return `In ${r.n} of your rooms`;
    case "followedByOne":
      return "Followed by someone you follow";
    case "followedByMany":
      return `Followed by ${r.n} people you follow`;
    case "postingThisWeek":
      return "Posting this week";
    case "newHere":
      return "New here too";
  }
}
