/**
 * GET  — the directory, filtered. Serves both views: the list passes a
 *        page, the map passes a viewport (`lat`/`lng`/`km`).
 * POST — a member submits a place; it lands in the admin queue.
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { listPlaces, PLACE_TYPES, type PlaceTypeValue } from "@/lib/places";
import { submitPlace, type PlaceWriteInput } from "@/lib/places-admin";
import { publicError } from "@/lib/public-error";
import { pageParam, sizeParam } from "@/lib/query-params";
import { tooFast } from "@/lib/spam-guard";
import { withEdit } from "@/lib/submissions";

export const dynamic = "force-dynamic";

const VALID_TYPES = new Set(PLACE_TYPES.map((t) => t.value));

function typesFrom(raw: string | null): PlaceTypeValue[] | undefined {
  if (!raw) return undefined;
  const picked = raw
    .split(",")
    .map((t) => t.trim().toUpperCase())
    .filter((t): t is PlaceTypeValue => VALID_TYPES.has(t as PlaceTypeValue));
  return picked.length ? picked : undefined;
}

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const sp = request.nextUrl.searchParams;
  // Number(null) is 0, which is "finite" — so an absent param must stay NaN,
  // or every list without a location was measured from 0,0.
  const num = (k: string) => {
    const v = sp.get(k);
    return v === null || v.trim() === "" ? Number.NaN : Number(v);
  };
  const lat = num("lat");
  const lng = num("lng");
  const km = num("km");

  return NextResponse.json(
    await listPlaces({
      types: typesFrom(sp.get("types")),
      donorOnly: sp.get("donorOnly") === "1",
      countryId: sp.get("countryId"),
      stateId: sp.get("stateId"),
      savedOnly: sp.get("saved") === "1",
      q: sp.get("q") ?? undefined,
      // A viewport bigger than a continent is a client bug, not a
      // request worth serving — clamp rather than scan the table.
      near:
        Number.isFinite(lat) && Number.isFinite(lng) && Number.isFinite(km)
          ? { lat, lng, km: Math.min(2000, Math.max(1, km)) }
          : null,
      mappableOnly: sp.get("mappable") === "1",
      page: pageParam(sp) ?? 1,
      perPage: sizeParam(sp, "perPage") ?? 50,
      viewerId: auth.id,
    }),
  );
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;

  // Same bar as submitting an event: an unverified account shouldn't
  // be able to put an address in front of the whole community.
  const viewer = await getCurrentUser();
  if (!viewer?.emailVerifiedAt) {
    return NextResponse.json(
      { error: "Verify your email address before adding a place." },
      { status: 403 },
    );
  }

  const sent = (await request.json().catch(() => ({}))) as PlaceWriteInput;
  try {
    const { body, edit } = await withEdit("place", sent, auth.id);
    const place = await submitPlace(body, { id: auth.id, displayName: auth.displayName }, edit);
    return NextResponse.json({ ok: true, ...place }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Could not add the place") },
      { status: 400 },
    );
  }
}
