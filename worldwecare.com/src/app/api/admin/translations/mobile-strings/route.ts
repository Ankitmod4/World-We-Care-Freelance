/**
 * POST — put the mobile app's UI strings into the translation catalogue.
 *
 * Body: { strings: [{ key, english, context? }], dryRun?: boolean, prune?: boolean }
 *
 * Posted by `npm run i18n:push-mobile` in the Mobile project, which
 * builds `strings` from `t("mobile.…", "English")` calls in the app's
 * source. Keys must start with `mobile.`; each row's `context` is
 * stored with a `mobile:` prefix so the admin list can tell app strings
 * from web ones. Changed English marks existing translations stale,
 * exactly like the web extractor (see `src/lib/i18n-mobile.ts`).
 *
 * `prune: true` deletes `mobile.` keys the app no longer sends (and
 * their translations). Only `mobile.` keys are ever touched.
 *
 * OWNER / ADMIN only: it rewrites catalogue rows in bulk and, with
 * prune, deletes translations people typed.
 *
 * 200 { ok, received, added, changed, unchanged, removed, wrote, pruned, dryRun }
 * 400 { error, problems } — nothing was written.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-auth";
import { clearI18nCache } from "@/lib/i18n";
import { syncMobileStrings } from "@/lib/i18n-mobile";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(request: NextRequest) {
  const auth = await requireAdmin(request);
  if (auth instanceof NextResponse) return auth;
  if (auth.role !== "OWNER" && auth.role !== "ADMIN") {
    return NextResponse.json(
      { error: "Only an owner or admin can update the app's strings." },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => null)) as {
    strings?: unknown;
    dryRun?: unknown;
    prune?: unknown;
  } | null;
  if (!body) return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const dryRun = body.dryRun === true;
  try {
    const report = await syncMobileStrings(body.strings, { apply: !dryRun, prune: body.prune === true });
    if (report.problems.length) {
      return NextResponse.json(
        { error: "Some strings could not be used. Nothing has been written.", problems: report.problems },
        { status: 400 },
      );
    }
    if (report.wrote || report.pruned) clearI18nCache();
    return NextResponse.json({
      ok: true,
      dryRun,
      received: report.received,
      added: report.added,
      changed: report.changed,
      unchanged: report.unchanged,
      removed: report.removed,
      wrote: report.wrote,
      pruned: report.pruned,
    });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Could not save the strings.") },
      { status: 500 },
    );
  }
}
