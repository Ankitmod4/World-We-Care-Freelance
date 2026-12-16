/**
 * Shared admin nav config — one source of truth for the desktop
 * sidebar AND the mobile drawer. Adding a nav entry in one place
 * updates both surfaces automatically.
 *
 * ── HOW IT IS SHAPED, AND WHY ──
 *
 * There are twenty-three places to go in this admin panel, and laid
 * out flat that is 1,340px of sidebar — it scrolled on any normal
 * laptop, so the bottom third of the panel was effectively hidden.
 * Three things keep it short:
 *
 *   SECTIONS COLLAPSE. Only the section you are currently inside is
 *   open. `NavList` handles it; a section with a `null` title is
 *   pinned open with no header at all, which is what Dashboard uses.
 *
 *   EVERY SUB-PAGE IS A CHILD OF ITS PARENT. "Event categories" used
 *   to sit beside "Events" as a sibling, which was both a longer list
 *   and a bug: `/admin/events/categories` lit up BOTH rows, because
 *   an item is active when the path starts with its href.
 *
 *   SETTINGS HAS NO CHILDREN HERE. Its twelve sub-pages are already
 *   listed as pill-tabs by `SettingsShell` on every one of those
 *   pages, so repeating them in the sidebar was twelve rows to say
 *   what the page itself says better. The row links to
 *   /admin/settings, which redirects to the first tab.
 *
 * Items can optionally declare `children`, which turns them into a
 * collapsible group. The parent auto-expands whenever any child is
 * the current route.
 */

import type { ReactNode } from "react";

/** Optional slot for a live badge next to a child link. Keyed as
 *  a string rather than a ReactNode so this config module stays
 *  safe to import from server components — the sidebar renderer
 *  maps the key to the actual client component. */
export type NavChildBadge = "reports-open-count" | "other-reports-open-count" | "groups-pending-count" | "teacher-changes-count";

export interface NavItem {
  label: string;
  href: string;
  icon: ReactNode;
  /** `alsoNeeds`: a second page the admin must be able to open for the row to show. */
  children?: Array<{ label: string; href: string; badge?: NavChildBadge; alsoNeeds?: string }>;
  /**
   * Show the row when ANY of these pages can be opened, instead of
   * checking `href` itself. For Settings, whose own href only
   * redirects to the first tab the admin may open.
   */
  anyOf?: readonly string[];
}

/**
 * The /admin/settings tabs, in order. Lives here (server-safe) so the
 * settings index can redirect to the first tab the admin may open, and
 * `SettingsShell` can show only those.
 */
export const SETTINGS_TABS = [
  { label: "General", href: "/admin/settings/general" },
  { label: "Email", href: "/admin/settings/email" },
  { label: "Email templates", href: "/admin/settings/email-templates" },
  { label: "Storage", href: "/admin/settings/storage" },
  { label: "Media / ffmpeg", href: "/admin/settings/ffmpeg" },
  { label: "Live streaming", href: "/admin/settings/streaming" },
  { label: "Stripe", href: "/admin/settings/payments" },
  { label: "Payouts", href: "/admin/settings/payouts" },
  { label: "Cache", href: "/admin/settings/cache" },
] as const;

export interface NavSection {
  /**
   * `null` pins the section's items at the top of the sidebar with no
   * header and no toggle. A one-item section does not deserve a
   * heading and a chevron.
   */
  title: string | null;
  items: NavItem[];
}

export const ADMIN_NAV_SECTIONS: NavSection[] = [
  {
    title: null,
    items: [
      { label: "Dashboard", href: "/admin", icon: <IconDashboard /> },
      /* Numbers for any range, by area; each admin sees their own areas. */
      { label: "Statistics", href: "/admin/statistics", icon: <IconChart /> },
    ],
  },
  {
    title: "Community",
    items: [
      {
        /*
          Everything about people in one group: the members, the
          people who administer them, and the words none of them may
          use. Admins and Banned words were top-level rows wearing the
          same shield icon as each other.
        */
        label: "People",
        href: "/admin/users",
        icon: <IconUsers />,
        children: [
          { label: "Members", href: "/admin/users" },
          /* Members whose recent activity looks unusual. Shown to
             members.manage (the page rule for /admin/activity). */
          { label: "Unusual activity", href: "/admin/activity" },
          { label: "Admins", href: "/admin/admins" },
          { label: "Roles", href: "/admin/roles" },
          { label: "Banned words", href: "/admin/banned-words" },
        ],
      },
      /* Shown to anyone whose roles review at least one kind
         (responders.manage, education.manage or rescue.manage): the
         page rule for /admin/verifications already says so. */
      { label: "Verifications", href: "/admin/verifications", icon: <IconShieldCheck /> },
      /* Support tickets, complaints, payment disputes and appeals.
         Shown to support.manage, and to finance.donations for payment
         disputes (the page rule for /admin/support). */
      { label: "Support", href: "/admin/support", icon: <IconHeadset /> },
      /* A message from the team to a group of members. Shown to
         members.announce (the page rule for /admin/announcements). */
      { label: "Announcements", href: "/admin/announcements", icon: <IconBell /> },
      /* Rescue help requests and First Responders incident reports.
         Shown to rescue.manage or responders.manage (the page rule for
         /admin/cavalry); each admin only sees their own sections. */
      {
        label: "Cavalry",
        href: "/admin/cavalry",
        icon: <IconLifebuoy />,
        children: [
          { label: "Requests", href: "/admin/cavalry" },
          { label: "Reports", href: "/admin/cavalry/reports" },
          { label: "Reported broadcasts", href: "/admin/comment-reports?kind=LIVE_STREAM" },
          { label: "Live categories", href: "/admin/live/categories" },
        ],
      },
      /* Course review and subject categories. Shown to education.manage
         (the page rule for /admin/education). */
      {
        label: "Education",
        href: "/admin/education",
        icon: <IconGradCap />,
        children: [
          { label: "Courses", href: "/admin/education" },
          { label: "Categories", href: "/admin/education/categories" },
          { label: "Teacher profile changes", href: "/admin/education/teachers", badge: "teacher-changes-count" },
          { label: "Reported class chat", href: "/admin/comment-reports?kind=CLASS_MESSAGE", alsoNeeds: "/admin/education" },
        ],
      },
      {
        label: "Posts",
        href: "/admin/posts",
        icon: <IconPost />,
        children: [
          { label: "Feed", href: "/admin/posts" },
          { label: "Reports", href: "/admin/posts/reports", badge: "reports-open-count" },
          { label: "Other reports", href: "/admin/comment-reports", badge: "other-reports-open-count", alsoNeeds: "/admin/posts" },
        ],
      },
      {
        label: "Chatrooms",
        href: "/admin/chatrooms",
        icon: <IconChat />,
        children: [
          { label: "Rooms", href: "/admin/chatrooms" },
          { label: "Categories", href: "/admin/chatrooms/categories" },
        ],
      },
      {
        label: "Groups",
        href: "/admin/groups",
        icon: <IconUsers />,
        children: [
          { label: "Review", href: "/admin/groups", badge: "groups-pending-count" },
          { label: "Reports", href: "/admin/comment-reports?kind=GROUP", alsoNeeds: "/admin/groups" },
          { label: "Categories", href: "/admin/groups/categories" },
        ],
      },
      {
        label: "Gratitude",
        href: "/admin/gratitude",
        icon: <IconHeart />,
        children: [
          { label: "All entries", href: "/admin/gratitude" },
          { label: "Categories", href: "/admin/gratitude/categories" },
        ],
      },
      {
        label: "Confessions",
        href: "/admin/confessions",
        icon: <IconConfession />,
        children: [
          { label: "Queue", href: "/admin/confessions" },
          { label: "Reports", href: "/admin/confessions/reports" },
          { label: "Categories", href: "/admin/confessions/categories" },
        ],
      },
    ],
  },
  {
    title: "Content",
    items: [
      {
        label: "Articles",
        href: "/admin/articles",
        icon: <IconArticle />,
        children: [
          { label: "All articles", href: "/admin/articles" },
          { label: "Categories", href: "/admin/articles/categories" },
        ],
      },
      {
        label: "Events",
        href: "/admin/events",
        icon: <IconCalendar />,
        children: [
          { label: "All events", href: "/admin/events" },
          { label: "Categories", href: "/admin/events/categories" },
        ],
      },
      { label: "Petitions", href: "/admin/petitions", icon: <IconPetition /> },
      { label: "Campaigns", href: "/admin/campaigns", icon: <IconMegaphone /> },
      { label: "Places", href: "/admin/places", icon: <IconPin /> },
      {
        label: "Town Heroes",
        href: "/admin/town-heroes",
        icon: <IconStar />,
        children: [
          { label: "Nominations", href: "/admin/town-heroes" },
          { label: "Categories", href: "/admin/town-heroes/categories" },
        ],
      },
      {
        label: "Live",
        href: "/admin/live",
        icon: <IconLive />,
        children: [
          { label: "Broadcasts", href: "/admin/live" },
          { label: "Reported broadcasts", href: "/admin/comment-reports?kind=LIVE_STREAM" },
          { label: "Categories", href: "/admin/live/categories" },
        ],
      },
      { label: "Library", href: "/admin/library", icon: <IconClip /> },
      { label: "Daily reflections", href: "/admin/daily-reflections", icon: <IconQuote /> },
    ],
  },
  {
    /* Money was scattered through Community, with Payouts wearing the
       same heart as Gratitude. */
    title: "Money",
    items: [
      { label: "Donations", href: "/admin/donations", icon: <IconCard /> },
      { label: "Payouts", href: "/admin/payouts", icon: <IconWallet /> },
      /* Totals, a chart and CSV exports for any range. Shown to
         finance.donations or finance.payouts (the page rule for
         /admin/finance). */
      { label: "Finance reports", href: "/admin/finance", icon: <IconChart /> },
    ],
  },
  {
    title: "System",
    items: [
      { label: "Geography", href: "/admin/geography", icon: <IconMap /> },
      {
        label: "Translations",
        href: "/admin/translations",
        icon: <IconGlobe />,
        children: [
          { label: "Languages", href: "/admin/translations" },
          { label: "Settings", href: "/admin/translations/settings" },
        ],
      },
      {
        /* No children — see the note at the top. SettingsShell lists
           all twelve sub-pages as tabs on each of them. */
        label: "Settings",
        href: "/admin/settings",
        icon: <IconGear />,
        anyOf: SETTINGS_TABS.map((t) => t.href),
      },
      { label: "Audit log", href: "/admin/audit-log", icon: <IconLog /> },
    ],
  },
];

/* ── Inline SVG icons ─────────────────────────────────────────── */

function IconCalendar() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <rect x="3" y="4.5" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 8h14M7 3v3M13 3v3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
function IconCard() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <rect x="2.5" y="4.5" width="15" height="11" rx="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2.5 8.5h15" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
function IconHeart() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M10 16.5s-6-3.7-6-8A3.5 3.5 0 0110 5.2 3.5 3.5 0 0116 8.5c0 4.3-6 8-6 8z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
/** A speech bubble with a keyhole: things said in confidence. */
function IconConfession() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M4 4.5h12a1 1 0 011 1v8a1 1 0 01-1 1H9l-3.5 2.5v-2.5H4a1 1 0 01-1-1v-8a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="10" cy="8.5" r="1.3" stroke="currentColor" strokeWidth="1.2" />
      <path d="M10 9.8v1.7" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}
function IconDashboard() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <rect x="3" y="3" width="6" height="7" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <rect x="11" y="3" width="6" height="4" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <rect x="3" y="12" width="6" height="5" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
      <rect x="11" y="9" width="6" height="8" rx="1.5" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}
function IconUsers() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="7" cy="7" r="3" stroke="currentColor" strokeWidth="1.4" />
      <path d="M2 17c0-2.8 2.2-5 5-5s5 2.2 5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="14" cy="8" r="2.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M12 17c0-2.2 1.8-4 4-4s4 1.8 4 4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
function IconPost() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <rect x="3" y="4" width="14" height="12" rx="2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M6 8h8M6 11h6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
function IconChat() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path
        d="M4 5.5A2 2 0 016 3.5h8a2 2 0 012 2v6a2 2 0 01-2 2h-3l-3 3v-3H6a2 2 0 01-2-2v-6z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    </svg>
  );
}
function IconArticle() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M5 3h8l3 3v11a1 1 0 01-1 1H5a1 1 0 01-1-1V4a1 1 0 011-1z" stroke="currentColor" strokeWidth="1.4" />
      <path d="M13 3v3h3M7 10h6M7 13h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
function IconQuote() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path
        d="M6 8h3v3a3 3 0 01-3 3M11 8h3v3a3 3 0 01-3 3"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
function IconGlobe() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 10h14M10 3c2.2 2 3.5 4.5 3.5 7s-1.3 5-3.5 7c-2.2-2-3.5-4.5-3.5-7s1.3-5 3.5-7z" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
function IconGear() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="2.4" stroke="currentColor" strokeWidth="1.4" />
      <path
        d="M10 3v2M10 15v2M3 10h2M15 10h2M5 5l1.4 1.4M13.6 13.6L15 15M5 15l1.4-1.4M13.6 6.4L15 5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

function IconLive() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="12" cy="12" r="2.5" />
      <path d="M8.2 8.2a5.4 5.4 0 000 7.6M15.8 8.2a5.4 5.4 0 010 7.6" />
      <path d="M5.4 5.4a9.3 9.3 0 000 13.2M18.6 5.4a9.3 9.3 0 010 13.2" />
    </svg>
  );
}

function IconStar() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path
        d="M10 2.8l2.1 4.3 4.7.7-3.4 3.3.8 4.7L10 13.6l-4.2 2.2.8-4.7L3.2 7.8l4.7-.7L10 2.8z"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function IconClip() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <rect x="2.5" y="4.5" width="11" height="11" rx="2.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M13.5 8.5l4-2.25v7.5l-4-2.25" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}

function IconMegaphone() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M4 8.5v3a1.5 1.5 0 001.5 1.5H7l7 3.5V5L7 8.5H5.5A1.5 1.5 0 004 10z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M6.5 13.5V17" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

function IconPin() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M10 17.5s5.5-4.7 5.5-9a5.5 5.5 0 10-11 0c0 4.3 5.5 9 5.5 9z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <circle cx="10" cy="8.5" r="1.9" stroke="currentColor" strokeWidth="1.4" />
    </svg>
  );
}

/** A sheet with a signature on it — not the calendar Events uses. */
function IconPetition() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M5 3h7l3 3v5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12 3v3h3M7 8h5M7 11h3" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M5 17V4a1 1 0 011-1M6.5 15.5c1.5 0 1.5-2 3-2s1.5 2 3 2 1.5-2 3-2" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** Money going out, as against the card Donations uses for money in. */
function IconWallet() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M3 6.5A1.5 1.5 0 014.5 5h10A1.5 1.5 0 0116 6.5v8a1.5 1.5 0 01-1.5 1.5h-10A1.5 1.5 0 013 14.5v-8z" stroke="currentColor" strokeWidth="1.4" />
      <path d="M3 8.5h11a1.5 1.5 0 011.5 1.5v1a1.5 1.5 0 01-1.5 1.5H3" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="12.5" cy="10.5" r="0.9" fill="currentColor" />
    </svg>
  );
}

/** Rising columns on a baseline: totals over time. */
function IconChart() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M3 16.5h14" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M6 13.5v-3M10 13.5V6.5M14 13.5v-5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

/** A list with a clock: who did what, when. */
function IconLog() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M4 5h8M4 9h6M4 13h4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="14" cy="13" r="3.5" stroke="currentColor" strokeWidth="1.4" />
      <path d="M14 11.5V13l1 1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** A shield with a tick: a verified responder, teacher or organisation. */
function IconShieldCheck() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M10 2.5l6 2.3v4.6c0 3.8-2.6 6.6-6 8.1-3.4-1.5-6-4.3-6-8.1V4.8l6-2.3z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M7.3 10l1.9 1.9 3.6-3.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A bell with a ring: a message from the team to members. Campaigns already owns the megaphone. */
function IconBell() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M5.5 13.5V9a4.5 4.5 0 019 0v4.5l1.5 1.5H4l1.5-1.5z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M8.5 17a1.6 1.6 0 003 0M16.5 4.5l1-1M3.5 4.5l-1-1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** A lifebuoy: someone asking for help, or an emergency. */
/** A headset: someone on the other end answering. */
function IconHeadset() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M4 11.5V10a6 6 0 0112 0v1.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      <rect x="3" y="11" width="3" height="4.5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <rect x="14" y="11" width="3" height="4.5" rx="1.2" stroke="currentColor" strokeWidth="1.4" />
      <path d="M15.5 15.5c0 1.2-1.3 2-3.5 2h-1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
function IconLifebuoy() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.4" />
      <circle cx="10" cy="10" r="3" stroke="currentColor" strokeWidth="1.4" />
      <path d="M5 5l2.9 2.9M15 5l-2.9 2.9M5 15l2.9-2.9M15 15l-2.9-2.9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** A mortarboard: courses and the people who teach them. */
function IconGradCap() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M10 4L2.5 7.5 10 11l7.5-3.5L10 4z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M5.5 9v3.8c0 1.2 2 2.2 4.5 2.2s4.5-1 4.5-2.2V9M17.5 7.5v4" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

/** A folded map — Translations already owns the globe. */
function IconMap() {
  return (
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none">
      <path d="M7.5 4L3 5.8v10L7.5 14l5 2 4.5-1.8v-10L12.5 6l-5-2z" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
      <path d="M7.5 4v10M12.5 6v10" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
    </svg>
  );
}
