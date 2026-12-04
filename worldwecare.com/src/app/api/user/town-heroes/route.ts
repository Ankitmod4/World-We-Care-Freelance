/** GET /api/user/town-heroes — the list. POST — nominate someone. */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { listTownHeroes, nominateHero, HeroRefused } from "@/lib/town-heroes";
import { validHeroCategoryId } from "@/lib/town-hero-categories";
import { pageParam, sizeParam } from "@/lib/query-params";
import { tooFast } from "@/lib/spam-guard";
import { SubmissionRefused, withEdit } from "@/lib/submissions";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const { searchParams } = new URL(request.url);
  const heroes = await listTownHeroes({
    viewerId: auth.id,
    countryId: searchParams.get("countryId"),
    categorySlug: searchParams.get("category"),
    q: searchParams.get("q"),
    take: sizeParam(searchParams, "take"),
    page: pageParam(searchParams),
  });
  return NextResponse.json({ heroes });
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  const sent = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : null);
  try {
    const { body: b, edit } = await withEdit("hero", sent, auth.id);
    const hero = await nominateHero(
      { id: auth.id, displayName: auth.displayName },
      {
        heroName: str(b.heroName) ?? "",
        // A category is required now, so an unknown or retired id is
        // refused rather than quietly nulled — silently filing a
        // nomination somewhere the member did not choose would be
        // worse than telling them to pick again.
        categoryId: (await validHeroCategoryId(b.categoryId)) ?? "",
        town: str(b.town),
        countryId: str(b.countryId),
        photoUrl: str(b.photoUrl),
        photoAlt: str(b.photoAlt),
        summary: str(b.summary),
        body: str(b.body) ?? "",
        isAnonymous: b.isAnonymous === true,
      },
      edit,
    );
    return NextResponse.json({ hero }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof HeroRefused || err instanceof SubmissionRefused ? err.message : "Couldn't send that nomination." },
      { status: 400 },
    );
  }
}
