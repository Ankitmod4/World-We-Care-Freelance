/**
 * Settings a live server can't run without. Checked once at start-up.
 *
 * Several of these have development fallbacks so a fresh clone boots with no
 * setup (src/lib/session.ts). On a live server a fallback is a hole: with the
 * built-in session key anyone can sign their own admin cookie. So in
 * production a missing or placeholder value stops the server instead.
 */

const FALLBACK_MARK = "do-not-use-in-production";
const MIN_SECRET = 32;

/** Problems with the environment, as sentences. Empty when all is well. */
export function productionConfigProblems(env: Record<string, string | undefined> = process.env): string[] {
  const problems: string[] = [];
  const secret = (name: string, required = true) => {
    const v = env[name]?.trim();
    if (!v) {
      if (required) problems.push(`${name} is not set.`);
    } else if (v.includes(FALLBACK_MARK) || v.length < MIN_SECRET) problems.push(`${name} must be a random value of at least ${MIN_SECRET} characters.`);
    return v;
  };

  const user = secret("USER_SESSION_SECRET");
  const admin = secret("ADMIN_SESSION_SECRET");
  // These two fall back to USER_SESSION_SECRET when unset (secret-box.ts,
  // captcha.ts), so they're checked only if present. Don't make them
  // required: on a server that has saved Stripe keys under the fallback,
  // adding PAYMENTS_SECRET now would make those keys unreadable.
  secret("PAYMENTS_SECRET", false);
  secret("CAPTCHA_SECRET", false);
  // Encrypts verification documents (lib/private-files). Optional for the
  // same reason: files sealed under the fallback must stay readable.
  secret("DOCUMENTS_SECRET", false);
  if (user && admin && user === admin) problems.push("USER_SESSION_SECRET and ADMIN_SESSION_SECRET must be different.");

  if (!env.DATABASE_URL?.trim()) problems.push("DATABASE_URL is not set.");
  const appUrl = env.APP_URL?.trim();
  if (!appUrl) problems.push("APP_URL is not set (the site's public address, e.g. https://worldwecare.com).");
  else if (!appUrl.startsWith("https://")) problems.push("APP_URL must start with https://.");
  return problems;
}
