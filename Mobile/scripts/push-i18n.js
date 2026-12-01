#!/usr/bin/env node
/**
 * Send i18n/strings.json to the backend's translation catalogue.
 *
 *   npm run i18n:push-mobile                 (extract, then push)
 *   npm run i18n:push-mobile -- --dry-run    (report only)
 *   npm run i18n:push-mobile -- --prune      (also delete mobile.* keys no longer in the app)
 *
 * Env (shell, or .env.local / .env in this folder — never commit real values):
 *   WWC_ADMIN_EMAIL, WWC_ADMIN_PASSWORD   an OWNER or ADMIN account
 *   WWC_API_URL                           default: EXPO_PUBLIC_API_URL, else http://localhost:3000
 *
 * Calls POST /api/admin/auth/login, then POST /api/admin/translations/mobile-strings.
 */
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");

function loadEnvFile(name) {
  const p = path.join(ROOT, name);
  if (!fs.existsSync(p)) return;
  for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line);
    if (!m || process.env[m[1]] !== undefined) continue;
    process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
}
loadEnvFile(".env.local");
loadEnvFile(".env");

const dryRun = process.argv.includes("--dry-run");
const prune = process.argv.includes("--prune");
const base = (process.env.WWC_API_URL || process.env.EXPO_PUBLIC_API_URL || "http://localhost:3000").replace(/\/+$/, "");
const email = process.env.WWC_ADMIN_EMAIL;
const password = process.env.WWC_ADMIN_PASSWORD;

async function main() {
  if (!email || !password) {
    console.error("Set WWC_ADMIN_EMAIL and WWC_ADMIN_PASSWORD (an OWNER or ADMIN account).");
    process.exit(1);
  }
  const file = path.join(ROOT, "i18n", "strings.json");
  if (!fs.existsSync(file)) {
    console.error("i18n/strings.json not found — run `npm run i18n:extract` first.");
    process.exit(1);
  }
  const strings = JSON.parse(fs.readFileSync(file, "utf8"));

  const login = await fetch(`${base}/api/admin/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  if (!login.ok) {
    console.error(`Admin sign-in failed (${login.status}): ${await login.text()}`);
    process.exit(1);
  }
  const cookie = login.headers
    .getSetCookie()
    .map((c) => c.split(";")[0])
    .join("; ");

  const res = await fetch(`${base}/api/admin/translations/mobile-strings`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: cookie },
    body: JSON.stringify({ strings, dryRun, prune }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    console.error(`Push failed (${res.status}): ${body.error ?? "unknown error"}`);
    for (const p of body.problems ?? []) console.error("  " + p);
    process.exit(1);
  }

  console.log(`${dryRun ? "[dry run] " : ""}Sent ${body.received} strings to ${base}`);
  console.log(`  new:       ${body.added.length}`);
  console.log(`  changed:   ${body.changed.length}   (their translations are now stale)`);
  console.log(`  unchanged: ${body.unchanged}`);
  console.log(`  removed:   ${body.removed.length}${body.removed.length && !prune ? "   (kept — pass --prune to delete)" : ""}`);
  for (const k of body.changed.slice(0, 20)) console.log(`    changed: ${k}`);
  for (const k of body.removed.slice(0, 20)) console.log(`    removed: ${k}`);
  if (!dryRun) console.log(`Wrote ${body.wrote}${body.pruned ? `, pruned ${body.pruned}` : ""}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
