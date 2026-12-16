/**
 * The audit log for admin changes that have no entry of their own.
 *
 * Members, money, roles and moderation log a specific action with the
 * details that matter (see logAdminAction calls). About eighty other
 * admin routes (articles, events, campaigns, places, categories, chat
 * rooms, geography, library, translations, settings…) used to leave no
 * trace. Rather than edit each one, requireAdmin calls noteAdminChange
 * for every write it lets through, and this records the ones under the
 * prefixes below as ADMIN_CHANGE with a readable "what".
 *
 * Recorded once the response has been sent (next/server `after`), so it
 * never slows the request. It records what the admin asked for: a
 * request the server then refuses (a validation error) still appears.
 */
import { after } from "next/server";
import { logAdminAction } from "./admin-action-log";

/** Longest prefix first, so "article-categories" wins over "articles". */
const AREAS: ReadonlyArray<[prefix: string, noun: string]> = (
  [
    ["/api/admin/article-categories", "article category"],
    ["/api/admin/article-comments", "article comment"],
    ["/api/admin/articles", "article"],
    ["/api/admin/banned-words", "banned word"],
    ["/api/admin/campaign-categories", "campaign category"],
    ["/api/admin/campaigns", "campaign"],
    ["/api/admin/chat/categories", "chat room category"],
    ["/api/admin/chat/rooms", "chat room"],
    ["/api/admin/confession-categories", "confession category"],
    ["/api/admin/course-categories", "course category"],
    ["/api/admin/daily-reflections", "daily reflection"],
    ["/api/admin/email-templates", "email template"],
    ["/api/admin/event-categories", "event category"],
    ["/api/admin/events", "event"],
    ["/api/admin/ffmpeg", "the video converter (ffmpeg)"],
    ["/api/admin/geography/countries", "country"],
    ["/api/admin/geography/regions", "region"],
    ["/api/admin/geography/states", "state"],
    ["/api/admin/geography/sub-regions", "sub-region"],
    ["/api/admin/gratitude-categories", "gratitude category"],
    ["/api/admin/library/clips", "library clip"],
    ["/api/admin/library/comments", "library comment"],
    ["/api/admin/library", "library theme"],
    ["/api/admin/live-categories", "live category"],
    ["/api/admin/payments/test", "Stripe connection"],
    ["/api/admin/payouts", "payout"],
    ["/api/admin/petition-categories", "petition category"],
    ["/api/admin/petitions", "petition"],
    ["/api/admin/places/reports", "place report"],
    ["/api/admin/places", "place"],
    ["/api/admin/settings/cache", "settings cache"],
    ["/api/admin/settings/stream", "streaming server settings"],
    ["/api/admin/town-hero-categories", "Town Hero category"],
    ["/api/admin/town-heroes", "Town Hero nomination"],
    ["/api/admin/translations", "translations"],
  ] as Array<[string, string]>
).sort((a, b) => b[0].length - a[0].length);

/** POST to a named sub-action reads better as that action. */
const POST_VERBS: Record<string, string> = {
  review: "Reviewed",
  reorder: "Reordered",
  test: "Tested",
  geocode: "Looked up the address of",
  install: "Installed",
  extract: "Collected the website text for",
  translate: "Machine-translated",
  attachments: "Changed the attachments of",
  members: "Changed the members of",
  strings: "Edited",
  locales: "Changed the languages of",
  "mobile-strings": "Updated the app text in",
};

export function describeAdminChange(path: string, method: string): { what: string; targetId: string | null } | null {
  const area = AREAS.find(([prefix]) => path === prefix || path.startsWith(prefix + "/"));
  if (!area) return null;
  const [prefix, noun] = area;
  const rest = path.slice(prefix.length).split("/").filter(Boolean);
  const targetId = rest[0] && !POST_VERBS[rest[0]] ? rest[0].slice(0, 64) : null;
  const last = rest[rest.length - 1];
  let verb: string;
  if (method === "DELETE") verb = "Deleted";
  else if (method === "PATCH" || method === "PUT") verb = "Edited";
  else if (last && POST_VERBS[last]) verb = POST_VERBS[last];
  else if (!rest.length) verb = "Created";
  else verb = "Changed";
  return { what: `${verb} ${noun}`, targetId };
}

/** Called by requireAdmin for every write it allows. */
export function noteAdminChange(adminId: string, path: string, method: string): void {
  const d = describeAdminChange(path, method.toUpperCase());
  if (!d) return;
  try {
    after(() =>
      logAdminAction({
        adminId,
        action: "ADMIN_CHANGE",
        meta: { what: d.what, path, method: method.toUpperCase(), ...(d.targetId ? { id: d.targetId } : {}) },
      }),
    );
  } catch {
    // Outside a request (a script): log straight away instead.
    void logAdminAction({ adminId, action: "ADMIN_CHANGE", meta: { what: d.what, path, method: method.toUpperCase() } });
  }
}
