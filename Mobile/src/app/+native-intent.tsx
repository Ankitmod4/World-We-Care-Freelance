/**
 * Incoming links (universal / app links, worldwecare://…) are website paths.
 * Rewrite them through the same map the in-app links use, so e.g.
 * /events/category/<slug> or /live/<slug>/broadcast open the right screen
 * instead of "Not found". Unknown paths pass through unchanged.
 */
import { appRouteFor } from "@/lib/utils/web-path";

type Target = ReturnType<typeof appRouteFor>;

function toPath(target: NonNullable<Target>): string {
  if (typeof target === "string") return target;
  const { pathname, params } = target as { pathname: string; params?: Record<string, string | number | undefined> };
  let path = pathname;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params ?? {})) {
    if (value === undefined) continue;
    const slot = `[${key}]`;
    if (path.includes(slot)) path = path.replace(slot, encodeURIComponent(String(value)));
    else query.set(key, String(value));
  }
  const qs = query.toString();
  return qs ? `${path}?${qs}` : path;
}

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    // Strip scheme/host: "worldwecare://events/x" or "https://site/events/x" → "/events/x?…".
    // A custom scheme has no host — everything after "://" is the path.
    const custom = /^([a-z][a-z0-9+.-]*):\/\/(.*)$/i.exec(path);
    const normalised = custom && !/^https?$/i.test(custom[1] ?? "") ? `/${custom[2] ?? ""}` : path;
    const url = new URL(normalised, "https://app.local");
    const local = `${url.pathname}${url.search}`;
    const target = appRouteFor(local);
    return target ? toPath(target) : path;
  } catch {
    return path;
  }
}
