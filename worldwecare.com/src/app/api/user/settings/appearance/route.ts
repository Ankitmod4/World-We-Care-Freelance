/**
 * GET   — the saved colour theme, tone, light/dark mode and profile background.
 * PATCH — the member's colour theme, tone, light/dark mode and profile background.
 *
 * Separate from /preferences because the two controls that call it
 * live outside the settings page: the mode toggle is in the header
 * menu and the mobile drawer, and asking those to POST to an endpoint
 * named "preferences" alongside country and anonymity would make the
 * next person reading the network tab wonder what else they changed.
 *
 * Send either key on its own. Omitting one leaves it untouched.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { setAppearance } from "@/lib/account";
import { publicError } from "@/lib/public-error";

export const dynamic = "force-dynamic";

/**
 * The values come straight off the session (getCurrentUser already
 * loads and normalises them for SSR theming), so this costs no extra
 * query. `appearanceMode` is resolved — a never-chosen mode reads as
 * the app default — and `brandTone` is clamped to 0–4.
 */
export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json({
    appearance: {
      colorThemeId: auth.colorThemeId,
      appearanceMode: auth.appearanceMode,
      brandTone: auth.brandTone,
      profileBackground: auth.profileBackground,
    },
  });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json().catch(() => ({}))) as {
    colorThemeId?: unknown;
    appearanceMode?: unknown;
    brandTone?: unknown;
    profileBackground?: unknown;
  };

  try {
    await setAppearance(auth.id, {
      colorThemeId:
        body.colorThemeId === undefined
          ? undefined
          : typeof body.colorThemeId === "string"
            ? body.colorThemeId
            : null,
      appearanceMode:
        body.appearanceMode === undefined
          ? undefined
          : typeof body.appearanceMode === "string"
            ? body.appearanceMode
            : null,
      brandTone:
        body.brandTone === undefined ? undefined : Number(body.brandTone),
      // null (or "") clears it back to the default artwork.
      profileBackground:
        body.profileBackground === undefined
          ? undefined
          : typeof body.profileBackground === "string" && body.profileBackground
            ? body.profileBackground
            : null,
    });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: publicError(err, "Couldn't save that") },
      { status: 400 },
    );
  }
}
