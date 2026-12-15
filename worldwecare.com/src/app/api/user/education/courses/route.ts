/**
 * GET  /api/user/education/courses?category=<slug>&language=&level=&audience=&teacherId=&format=one-to-one|group&free=1
 *      &q=&sort=new|soon|popular|rating&cursor=
 *      → { items, nextCursor }. Public: published courses by verified teachers.
 * POST /api/user/education/courses — verified teachers: { title, summary, description, language, categoryId?, level?,
 *      audience?, coverUrl?, maxStudents?, timezone?, outcomes?, priceCents?, acceptsDonations? } → 201 { item } (a DRAFT).
 */
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser, requireUser } from "@/lib/user-auth";
import { createCourse, listCourses } from "@/lib/courses";
import { courseCategoryIdForSlug } from "@/lib/course-categories";
import { bodyOf, eduError } from "@/lib/education-route";
import { tooFast } from "@/lib/spam-guard";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const viewer = await getCurrentUser();
  const sp = request.nextUrl.searchParams;
  const slug = sp.get("category");
  const categoryId = slug ? await courseCategoryIdForSlug(slug) : null;
  if (slug && !categoryId) return NextResponse.json({ items: [], nextCursor: null, unknownCategory: true });
  const sort = sp.get("sort");
  return NextResponse.json(
    await listCourses({
      viewerId: viewer?.id ?? null,
      categoryId,
      language: sp.get("language"),
      level: sp.get("level"),
      audience: sp.get("audience"),
      teacherId: sp.get("teacherId"),
      format: sp.get("format"),
      free: sp.get("free") === "1",
      q: sp.get("q"),
      sort: sort === "soon" || sort === "popular" || sort === "rating" ? sort : "new",
      cursor: sp.get("cursor"),
    }),
  );
}

export async function POST(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const slow = tooFast(auth.id, "submission");
  if (slow) return slow;
  try {
    return NextResponse.json({ item: await createCourse(auth, await bodyOf(request)) }, { status: 201 });
  } catch (err) {
    return eduError(err);
  }
}
