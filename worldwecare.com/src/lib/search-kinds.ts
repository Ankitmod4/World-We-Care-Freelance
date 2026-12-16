/**
 * Site-wide search: the shapes and labels, with no server code.
 *
 * Split out of search.ts so the search page (a client component) can
 * import them without dragging the database queries, and everything
 * they import, into the browser bundle.
 */

export const SEARCH_MIN = 2;

export type SearchKind = "member" | "article" | "place" | "event" | "campaign" | "room" | "petition" | "hero" | "live" | "post";

export interface SearchHit {
  kind: SearchKind;
  id: string;
  href: string;
  title: string;
  subtitle: string | null;
  /**
   * Events only: the subtitle is the word "Online" rather than a city.
   *
   * The flag travels instead of the word because the word was being
   * chosen in this file — on the server, with no reader — so every
   * online event read "Online" in the middle of a translated results
   * list. A city is a place name and stays as it is; "Online" is
   * interface text and belongs to `t()` in the component.
   */
  onlineLabel?: boolean;
  emoji: string;
  /** Members only — the list shows a face instead of the emoji tile. */
  avatarUrl?: string | null;
  /** Posts only: an anonymous post (subtitle is null; show "Anonymous member"). */
  anonymous?: boolean;
}

export interface SearchResults {
  q: string;
  hits: SearchHit[];
  counts: Record<SearchKind, number>;
  truncated: boolean;
}

export const SEARCH_KIND_LABELS: Record<SearchKind, string> = {
  member: "Member",
  article: "Article",
  place: "Place",
  event: "Event",
  campaign: "Campaign",
  room: "Chatroom",
  petition: "Petition",
  hero: "Town hero",
  live: "Live",
  post: "Post",
};
