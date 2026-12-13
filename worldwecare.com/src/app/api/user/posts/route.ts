/**
 * POST /api/user/posts — create a post from the signed-in user.
 *
 * Body: { body: string, isAnonymous?: boolean, images?: [{url, alt?}],
 *         videoAssetId?: string, countryId?: string }
 *
 * Note `videoAssetId`, not a video URL — createPost resolves it from
 * the uploader's own VideoAsset row so a post can't be pointed at an
 * arbitrary file.
 */

import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { createPost } from "@/lib/posts-write";
import { publicError } from "@/lib/public-error";
import { tooFast } from "@/lib/spam-guard";

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "post");
  if (slow) return slow;

  const body = (await request.json().catch(() => ({}))) as {
    body?: unknown;
    isAnonymous?: unknown;
    images?: unknown;
    videoAssetId?: unknown;
    countryId?: unknown;
    sensitive?: unknown;
  };

  if (typeof body.body !== "string") {
    return NextResponse.json({ error: "Body is required" }, { status: 400 });
  }

  const images = Array.isArray(body.images)
    ? (body.images.filter(
        (i): i is { url: string; alt?: string | null } =>
          i !== null &&
          typeof i === "object" &&
          "url" in i &&
          typeof (i as { url: unknown }).url === "string",
      ))
    : undefined;

  try {
    const result = await createPost({
      authorId: auth.id,
      body: body.body,
      isAnonymous: body.isAnonymous === true,
      images,
      videoAssetId: typeof body.videoAssetId === "string" ? body.videoAssetId : null,
      countryId: typeof body.countryId === "string" ? body.countryId : null,
      sensitive: body.sensitive === true,
    });
    return NextResponse.json({ ok: true, id: result.id }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Post failed") },
      { status: 400 },
    );
  }
}
