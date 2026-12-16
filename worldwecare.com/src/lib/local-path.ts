/**
 * Is this a path on our own site, safe to redirect to or link from member
 * content? Used for every `?next=` and every relative link a member writes.
 *
 * Checking the first characters is not enough: browsers drop tabs and
 * newlines inside URLs and read "\" as "/", so "/\tevil.com", "/%09/evil.com"
 * (once decoded) and "/\\evil.com" all mean "//evil.com", another site. So
 * the path is resolved against a dummy origin and must stay on it.
 */
const BASE = "https://local.invalid";

export function isLocalPath(raw: unknown): raw is string {
  if (typeof raw !== "string" || !raw.startsWith("/")) return false;
  // Control characters and backslashes never appear in our own paths.
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return false;
  try {
    const u = new URL(raw, BASE);
    return u.origin === BASE;
  } catch {
    return false;
  }
}

/** The path if it is local, otherwise the fallback. */
export function localPathOr(raw: unknown, fallback = "/"): string {
  return isLocalPath(raw) ? raw : fallback;
}

/**
 * A picture or file this site stored (/uploads/…), never one hosted
 * elsewhere: a member's "image" on another server would show up in other
 * members' browsers and tell that server their IP address.
 *
 * `cdnBase` is the `storage.publicBaseUrl` setting (see getUploadBase in
 * settings.ts): when it is set, uploads come back as
 * "<cdnBase>/uploads/…" and those count as ours too.
 */
export function isOwnUpload(raw: unknown, cdnBase = ""): raw is string {
  if (typeof raw !== "string" || raw.length > 500 || raw.includes("..")) return false;
  if (raw.startsWith("/uploads/")) return isLocalPath(raw);
  const base = cdnBase.replace(/\/+$/, "");
  if (!base || !raw.startsWith(`${base}/uploads/`)) return false;
  if (/[\u0000-\u001f\u007f\\]/.test(raw)) return false;
  try {
    return new URL(raw).origin === new URL(base).origin;
  } catch {
    return false;
  }
}
