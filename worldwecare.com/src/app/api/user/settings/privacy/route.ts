/**
 * Settings → Privacy (src/lib/privacy.ts).
 *
 * GET   → { privacy: { privateProfile, messagePolicy } }
 * PATCH { privateProfile?: boolean, messagePolicy?: "EVERYONE" | "FOLLOWING" | "NOBODY" }
 *       → { privacy } (the saved values)
 *
 * privateProfile: people who aren't mutual followers see only the name,
 * the photo and a "This profile is private" notice.
 * messagePolicy: who can START a conversation; existing ones carry on.
 */
import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/user-auth";
import { getPrivacySettings, isMessagePolicy, savePrivacySettings } from "@/lib/privacy";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const privacy = await getPrivacySettings(auth.id);
  if (!privacy) return NextResponse.json({ error: "Account not found" }, { status: 404 });
  return NextResponse.json({ privacy }, { headers: { "Cache-Control": "no-store" } });
}

export async function PATCH(request: NextRequest) {
  const auth = await requireUser(request);
  if (auth instanceof NextResponse) return auth;
  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  if (b.privateProfile !== undefined && typeof b.privateProfile !== "boolean") {
    return NextResponse.json({ error: "Invalid privateProfile" }, { status: 400 });
  }
  if (b.messagePolicy !== undefined && !isMessagePolicy(b.messagePolicy)) {
    return NextResponse.json({ error: "Invalid messagePolicy" }, { status: 400 });
  }
  const privacy = await savePrivacySettings(auth.id, {
    privateProfile: typeof b.privateProfile === "boolean" ? b.privateProfile : undefined,
    messagePolicy: isMessagePolicy(b.messagePolicy) ? b.messagePolicy : undefined,
  });
  return NextResponse.json({ privacy });
}
