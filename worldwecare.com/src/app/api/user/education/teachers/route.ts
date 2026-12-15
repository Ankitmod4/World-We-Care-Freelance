/**
 * GET /api/user/education/teachers?q=&subject=&country=<ISO code>&language=&children=1&cursor=
 *     → { items, nextCursor, countries? }. Public: verified teachers. The first page also lists the
 *     countries that have teachers, for the filter.
 */
import { NextRequest, NextResponse } from "next/server";
import { listTeachers, teacherCountries } from "@/lib/teachers";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const sp = request.nextUrl.searchParams;
  const cursor = sp.get("cursor");
  const [list, countries] = await Promise.all([
    listTeachers({
      q: sp.get("q"),
      subject: sp.get("subject"),
      country: sp.get("country"),
      language: sp.get("language"),
      children: sp.get("children") === "1",
      cursor,
    }),
    cursor ? Promise.resolve(undefined) : teacherCountries(),
  ]);
  return NextResponse.json(countries ? { ...list, countries } : list);
}
