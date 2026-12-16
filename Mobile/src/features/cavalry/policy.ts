/**
 * The Cavalry participation and safety policy (PDF 3.2). Members accept it
 * once before volunteering, responding to an incident or going live in a
 * Cavalry category; the server answers 428 with code CAVALRY_POLICY until
 * they have. The text is on the website (/cavalry/policy), like the Terms.
 */
import { api, isApiError } from "@/lib/api";
import { getT } from "@/lib/i18n";
import { confirmAction } from "@/lib/utils/confirm";
import { openOnWeb } from "@/lib/utils/web-path";

export const CAVALRY_POLICY_PATH = "/cavalry/policy";

/** Is this the server saying the policy must be accepted first? */
export function needsCavalryPolicy(err: unknown): boolean {
  return isApiError(err) && err.status === 428 && err.body?.code === "CAVALRY_POLICY";
}

/**
 * Ask the member to accept the policy (they can read it first). Resolves
 * true once accepted, so the caller can try again; false if they didn't.
 */
export async function acceptCavalryPolicy(): Promise<boolean> {
  const t = getT();
  for (;;) {
    const read = await confirmAction({
      title: t("mobile.cavalry.policy.title", "Cavalry participation and safety policy"),
      message: t(
        "mobile.cavalry.policy.message",
        "Before you volunteer, respond to an incident or go live in Cavalry, please read and accept the policy once. In short: we are not an emergency service, your safety comes first, never confront anyone dangerous, respect the people you help, and you take part at your own risk.",
      ),
      confirmText: t("mobile.cavalry.policy.accept", "I accept"),
      cancelText: t("mobile.cavalry.policy.read", "Read it first"),
    });
    if (read) {
      try {
        await api.post<{ accepted: true }>("/api/user/cavalry/policy", {});
        return true;
      } catch {
        return false;
      }
    }
    openOnWeb(CAVALRY_POLICY_PATH);
    return false;
  }
}
