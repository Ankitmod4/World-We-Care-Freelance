/**
 * The API returns website paths in notifications (actionUrl) and search hits
 * (href). Map the ones the app has screens for; open everything else on the
 * website in an in-app browser.
 */
import { router, type Href } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { env } from "@/config/env";

/** App route for a website path, or null when the app has no screen for it yet. */
export function appRouteFor(path: string): Href | null {
  const clean = path.split("#")[0] ?? path;
  const [pathname] = clean.split("?");
  const p = (pathname ?? "").replace(/\/+$/, "") || "/";

  const user = p.match(/^\/u\/([^/]+)$/);
  if (user?.[1]) return `/u/${user[1]}`;
  if (p === "/profile") return "/profile";
  if (p === "/blocked") return "/settings/blocked";
  if (p === "/settings" || p === "/settings/account") return "/settings";
  if (p === "/progress" || p === "/journey") return "/progress";
  if (p === "/journal") return "/journal";
  if (p === "/saved") return "/saved";
  if (p === "/members") return "/members";
  if (p === "/notifications") return "/notifications";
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
