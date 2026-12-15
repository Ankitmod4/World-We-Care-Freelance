/**
 * GET — one stream, for the watch page.
 *
 * WATCHING REQUIRES AN ACCOUNT. Most of this site is readable signed
 * out on purpose, and broadcasts are the exception: a link was enough
 * to watch anybody's stream, including an unlisted one, and a link
 * travels further than the person who shared it meant it to.
 *
 * The gate is here and not only on the page because this route is
 * what hands out the manifest URL. A page that refuses to render
 * while its API still returns the address of the video is not a gate.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/user-auth";
import { classStreamRefusal, CLASS_ONLY } from "@/lib/course-access";
import { getBySlug, maybeSweepStreams, noteView } from "@/lib/live-streams";
import { getMediamtxConfig, isConfigured } from "@/lib/mediamtx";
import { watchUrlFor } from "@/lib/live-streams";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const viewer = await getCurrentUser();
  if (!viewer) {
    return NextResponse.json({ error: "Sign in to watch." }, { status: 401 });
  }
  maybeSweepStreams();
  const stream = await getBySlug(slug, viewer.id);
  if (!stream) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const classOnly = await classStreamRefusal(stream, viewer.id);
  if (classOnly) return NextResponse.json({ error: CLASS_ONLY, code: "CLASS_ONLY", course: classOnly }, { status: 403 });
  // Same view counter as the web watch page (deduped per member per
  // 30 min), so people watching in the app are counted too.
  void noteView(slug, viewer.id);

  const c = await getMediamtxConfig();
  return NextResponse.json({
    stream,
    // Only handed out while the stream is actually live — a manifest
    // URL for an ended stream is a 404 that looks like a bug.
    watchUrl:
      // Signed out and the broadcast carries a content warning: members only (18+).
      isConfigured(c) && stream.status === "LIVE" && stream.contentGate !== "SIGN_IN"
        ? await watchUrlFor(c, stream)
        : null,
  });
}
