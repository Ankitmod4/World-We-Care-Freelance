/**
 * The API returns website paths in notifications (actionUrl) and search hits
 * (href). Map the ones the app has screens for; open everything else on the
 * website in an in-app browser.
 */
import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { env } from "@/config/env";

/** Hosts whose links are "ours": the API origin, plus the public app-link domain. */
function ownHosts(): string[] {
  const hosts: string[] = [];
  try {
    hosts.push(new URL(env.apiUrl).host.toLowerCase());
  } catch {
    // env.apiUrl is always a URL; nothing to add otherwise.
  }
  const domain = (process.env.EXPO_PUBLIC_APP_DOMAIN ?? "").trim().toLowerCase();
  if (domain) hosts.push(domain, `www.${domain}`);
  return hosts;
}

/** `https://<our host>/post/1?x` → `/post/1?x`; anything else unchanged. */
function sitePath(path: string): string {
  if (!/^https?:\/\//i.test(path)) return path;
  try {
    const u = new URL(path);
    return ownHosts().includes(u.host.toLowerCase()) ? `${u.pathname}${u.search}${u.hash}` : path;
  } catch {
    return path;
  }
}

/**
 * App route for a website path (or a full link to this site), or null when
 * the app has no screen for it yet. Every notification actionUrl the server
 * writes (platform.md § F.1) has a mapping here.
 */
export function appRouteFor(path: string): Href | null {
  const clean = sitePath(path).split("#")[0] ?? path;
  const [pathname, search = ""] = clean.split("?");
  const p = (pathname ?? "").replace(/\/+$/, "") || "/";
  const token = new URLSearchParams(search).get("token") ?? "";

  // Emailed links (platform.md § E): handled in-app.
  if (p === "/verify") return { pathname: "/verify", params: { token } };
  if (p === "/verify-email-change") return { pathname: "/verify-email-change", params: { token } };
  if (p === "/reset-password") return { pathname: "/reset-password", params: { token } };
  // Auth pages: the root layout's session gate decides which one can show.
  if (p === "/verify-email") return "/verify-email";
  if (p === "/login") return "/login";
  if (p === "/signup") return "/signup";
  if (p === "/forgot-password") return "/forgot-password";

  const user = p.match(/^\/u\/([^/]+)$/);
  if (user?.[1]) return `/u/${user[1]}`;
  if (p === "/profile") return "/profile";
  if (p === "/blocked") return "/settings/blocked";
  if (p === "/settings" || p === "/settings/account") return "/settings";
  // Notification preferences (push / email per group).
  if (p === "/settings/notifications") return "/settings/notifications" as Href;
  // Sensitive content (content warnings: warn / show / hide).
  if (p === "/settings/sensitive-content") return "/settings/sensitive-content" as Href;
  // Verification (VERIFICATION_UPDATE notifications): /settings/verification[/responder|teacher|organization].
  if (p === "/settings/verification") return "/settings/verification" as Href;
  const verification = p.match(/^\/settings\/verification\/([^/]+)$/);
  if (verification?.[1]) return `/settings/verification/${verification[1]}` as Href;
  if (p === "/progress" || p === "/journey") return "/progress";
  if (p === "/journal") return "/journal";
  if (p === "/saved") return "/saved";
  if (p === "/submissions") return "/submissions";
  if (p === "/members") return "/members";
  if (p === "/notifications") return "/notifications";
  if (p === "/search") return "/search";
  // Places & money (places-money.md)
  if (p === "/places") return new URLSearchParams(search).get("category") ? ({ pathname: "/places", params: { category: new URLSearchParams(search).get("category") ?? "" } } as Href) : "/places";
  if (p === "/places/new" || p === "/places/submit") return "/places/new";
  // Before the slug match below, which would read "category" as a place.
  // /places/category/<slug> itself is the category match further down.
  if (p === "/places/category") return "/places";
  const place = p.match(/^\/places\/([^/]+)$/);
  if (place?.[1]) return `/places/${place[1]}`;
  if (p === "/town-heroes") return "/town-heroes";
  if (p === "/town-heroes/new" || p === "/town-heroes/nominate") return "/town-heroes/new";
  const hero = p.match(/^\/town-heroes\/([^/]+)$/);
  if (hero?.[1]) return `/town-heroes/${hero[1]}`;
  // Notification actionUrls for money use /settings/donations and /settings/payouts (platform.md § F.1).
  if (p === "/donations" || p === "/payouts" || p === "/wallet" || p === "/settings/donations" || p === "/settings/payouts") return "/money";
  // Messaging & live (messaging-live.md)
  if (p === "/chatrooms") return "/chatrooms";
  const room = p.match(/^\/chatrooms\/([^/]+)$/);
  if (room?.[1]) return `/chatrooms/${room[1]}`;
  if (p === "/messages") return "/messages";
  const dm = p.match(/^\/messages\/([^/]+)$/);
  if (dm?.[1]) return `/messages/${dm[1]}`;
  if (p === "/live") {
    const category = new URLSearchParams(search).get("category");
    return category ? ({ pathname: "/live", params: { category } } as Href) : "/live";
  }
  if (p === "/live/new") {
    const category = new URLSearchParams(search).get("category");
    return category ? ({ pathname: "/live/new", params: { category } } as Href) : "/live/new";
  }
  if (p === "/live/mine") return "/live/mine";
  // Before the slug match below, which would read "category" as a stream.
  if (p === "/live/category") return "/live";
  const liveCat = p.match(/^\/live\/category\/([^/]+)$/);
  if (liveCat?.[1]) return { pathname: "/live", params: { category: decodeURIComponent(liveCat[1]) } } as Href;
  const broadcast = p.match(/^\/live\/([^/]+)\/broadcast$/);
  if (broadcast?.[1]) return `/live/studio/${broadcast[1]}`;
  const live = p.match(/^\/live\/([^/]+)$/);
  if (live?.[1]) return `/live/${live[1]}`;
  // Cavalry: Rescue and First Responders (cavalry.md).
  if (p === "/cavalry") return "/cavalry";
  if (p === "/cavalry/rescue") return "/cavalry/rescue" as Href;
  if (p === "/cavalry/responders") return "/cavalry/responders" as Href;
  // Help requests and incident reports (AID_UPDATE notifications): /cavalry/requests[?section=], /cavalry/requests/<id>.
  if (p === "/cavalry/requests" || p === "/cavalry/requests/new") {
    // section, kind and volunteers=1 carry over (the section pages' tiles and buttons).
    const sp = new URLSearchParams(search);
    const params = Object.fromEntries(["section", "kind", "volunteers"].flatMap((k) => (sp.get(k) ? [[k, sp.get(k) as string]] : [])));
    return Object.keys(params).length ? ({ pathname: p, params } as Href) : (p as Href);
  }
  const aid = p.match(/^\/cavalry\/requests\/([^/]+)$/);
  if (aid?.[1]) return `/cavalry/requests/${aid[1]}` as Href;
  // Education (COURSE_UPDATE notifications): /education, /education/courses[/<slug>], /education/teach[/<id>],
  // /education/teachers[/<userId>], /education/learning, /education/family.
  if (p === "/education") return "/education" as Href;
  if (p === "/education/courses") {
    const category = new URLSearchParams(search).get("category");
    return category ? ({ pathname: "/education/courses", params: { category } } as Href) : ("/education/courses" as Href);
  }
  const course = p.match(/^\/education\/courses\/([^/]+)$/);
  if (course?.[1]) return { pathname: "/education/courses/[slug]", params: { slug: decodeURIComponent(course[1]) } } as Href;
  if (p === "/education/learning") return "/education/learning" as Href;
  if (p === "/education/family") return "/education/family" as Href;
  if (p === "/education/teach") return "/education/teach" as Href;
  if (p === "/education/teach/new") return "/education/teach/new" as Href;
  if (p === "/education/teach/profile") return "/education/teach/profile" as Href;
  // One-to-one requests and availability (booking notifications point at the inbox).
  if (p === "/education/teach/bookings" || p === "/education/teach/availability") return p as Href;
  const teach = p.match(/^\/education\/teach\/([^/]+)$/);
  if (teach?.[1]) return { pathname: "/education/teach/[id]", params: { id: teach[1] } } as Href;
  if (p === "/education/teachers") return "/education/teachers" as Href;
  const teacher = p.match(/^\/education\/teachers\/([^/]+)$/);
  if (teacher?.[1]) return { pathname: "/education/teachers/[userId]", params: { userId: teacher[1] } } as Href;
  // Help & support (SUPPORT_UPDATE notifications): /support, /support/new[?kind=&targetType=&targetId=], /support/<id>.
  if (p === "/support") return "/support" as Href;
  if (p === "/support/new") {
    const sp = new URLSearchParams(search);
    const params: Record<string, string> = {};
    for (const k of ["kind", "targetType", "targetId"]) {
      const v = sp.get(k);
      if (v) params[k] = v;
    }
    return Object.keys(params).length ? ({ pathname: "/support/new", params } as Href) : ("/support/new" as Href);
  }
  const ticket = p.match(/^\/support\/([^/]+)$/);
  if (ticket?.[1]) return { pathname: "/support/[id]", params: { id: decodeURIComponent(ticket[1]) } } as Href;
  // Feed module (feed.md)
  const post = p.match(/^\/post\/([^/]+)$/);
  if (post?.[1]) return `/post/${post[1]}`;
  if (p === "/gratitude") return "/gratitude";
  const grat = p.match(/^\/gratitude\/([^/]+)$/);
  if (grat?.[1] && grat[1] !== "category") return `/gratitude/${grat[1]}`;
  // Confession Wall (CONFESSION_UPDATE notifications): /confessions, /confessions/<id>.
  if (p === "/confessions" || p === "/confessions/category") return "/confessions";
  if (p === "/confessions/new") return "/confessions/new";
  const confession = p.match(/^\/confessions\/([^/]+)$/);
  if (confession?.[1]) return `/confessions/${confession[1]}`;
  // Content module (content.md)
  if (p === "/discover") return "/discover";
  if (p === "/articles") return "/articles";
  const article = p.match(/^\/articles\/([^/]+)$/);
  if (article?.[1]) return `/articles/${article[1]}`;
  if (p === "/library") return "/library";
  const clip = p.match(/^\/library\/([^/]+)\/([^/]+)$/);
  if (clip?.[1] && clip[2]) return { pathname: "/library/clip/[id]", params: { id: clip[2], theme: clip[1] } };
  const theme = p.match(/^\/library\/([^/]+)$/);
  if (theme?.[1]) return `/library/${theme[1]}`;
  if (p === "/events") return "/events";
  if (p === "/events/new" || p === "/events/submit") return "/events/new";
  const event = p.match(/^\/events\/([^/]+)$/);
  if (event?.[1]) return `/events/${event[1]}`;
  if (p === "/petitions") return "/petitions";
  if (p === "/petitions/new" || p === "/petitions/start") return "/petitions/new";
  if (p === "/petitions/mine") return "/petitions/mine";
  const petition = p.match(/^\/petitions\/([^/]+)$/);
  if (petition?.[1]) return `/petitions/${petition[1]}`;
  if (p === "/campaigns") return "/campaigns";
  if (p === "/campaigns/new" || p === "/campaigns/submit") return "/campaigns/new";
  if (p === "/campaigns/mine") return "/campaigns/mine";
  const campaign = p.match(/^\/campaigns\/([^/]+)$/);
  if (campaign?.[1]) return `/campaigns/${campaign[1]}`;
  // Category pages → the list screen with that category preselected.
  const cat = p.match(/^\/(articles|events|petitions|campaigns|town-heroes|gratitude|confessions|places)\/category\/([^/]+)$/);
  if (cat?.[1] && cat[2]) return { pathname: `/${cat[1]}`, params: { category: decodeURIComponent(cat[2]) } } as Href;
  if (p === "/donate" || p === "/donate/thanks" || p === "/donate/cancelled") return "/money";
  if (p === "/" || p === "/feed") return "/";
  return null;
}

/** Opens a website path on the World We Care site in an in-app browser. */
export function openOnWeb(path: string) {
  const url = /^https?:\/\//i.test(path) ? path : `${env.apiUrl}${path.startsWith("/") ? path : `/${path}`}`;
  void WebBrowser.openBrowserAsync(url);
}

/** Navigate to a website path: in-app when possible, otherwise on the web. */
export function openWebPath(path: string | null | undefined) {
  if (!path) return;
  const route = appRouteFor(path);
  if (route) router.push(route);
  else openOnWeb(path);
}
