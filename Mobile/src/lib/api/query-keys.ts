/**
 * All TanStack Query keys in one place, so invalidation is never a typo.
 * Add a block per feature module as it is built.
 */
export const queryKeys = {
  auth: {
    captcha: ["auth", "captcha"] as const,
  },
  profile: {
    me: ["profile", "me"] as const,
    stats: ["profile", "stats"] as const,
    myPosts: ["profile", "posts"] as const,
    sidebar: ["profile", "sidebar"] as const,
    settings: ["profile", "settings"] as const,
    user: (id: string) => ["profile", "user", id] as const,
    userPosts: (id: string) => ["profile", "user", id, "posts"] as const,
  },
  social: {
    all: ["social"] as const,
    followers: (id: string) => ["social", "followers", id] as const,
    following: (id: string) => ["social", "following", id] as const,
    suggestions: ["social", "suggestions"] as const,
    members: (q: string, country: string) => ["social", "members", q, country] as const,
    blocks: ["social", "blocks"] as const,
  },
  notifications: {
    all: ["notifications"] as const,
    list: ["notifications", "list"] as const,
  },
  search: (q: string, countryId: string) => ["search", q, countryId] as const,
  saved: {
    posts: ["saved", "posts"] as const,
    articles: ["saved", "articles"] as const,
    clips: ["saved", "clips"] as const,
  },
  progress: {
    all: ["progress"] as const,
  },
  journal: {
    all: ["journal"] as const,
    list: ["journal", "list"] as const,
    reflection: ["journal", "reflection"] as const,
  },
  settings: {
    all: ["settings"] as const,
  },
  feed: {
    all: ["feed"] as const,
    list: (countryId?: string) => ["feed", "list", countryId ?? "all"] as const,
    comments: (postId: string) => ["feed", "comments", postId] as const,
  },
} as const;
