/**
 * Private files: identity papers, certificates, background checks.
 *
 * Everything else members upload is public by design and lives in
 * public/uploads, where nginx serves it to anyone with the address.
 * These must never be reachable that way, so:
 *
 *  • They live OUTSIDE public/, in PRIVATE_STORAGE_DIR (default
 *    <app>/storage/private). Nothing serves that folder.
 *  • They are encrypted on disk (AES-256-GCM, a fresh nonce per file),
 *    so a copied backup or a misconfigured server shows nothing.
 *  • The only way to read one is a signed link that names the file,
 *    who it was minted for and when it stops working (a few minutes).
 *    The routes that mint links decide who may see what, and log it.
 *
 * KEYS. DOCUMENTS_SECRET when set; otherwise derived from
 * USER_SESSION_SECRET with a domain string. Each file records which of
 * the two sealed it, so setting DOCUMENTS_SECRET later doesn't lock the
 * older files: they keep opening with the session key. Changing either
 * secret after files exist makes those files unreadable. Set
 * DOCUMENTS_SECRET once, before the first real document, and keep it.
 *
 * Server-only.
 */

import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

const MAGIC = Buffer.from("WWCD1");
const KEY_DOCS = 1; // DOCUMENTS_SECRET
const KEY_SESSION = 0; // derived from USER_SESSION_SECRET

/** Where the files live. Outside public/, always. */
export function privateRoot(): string {
  return path.resolve(process.env.PRIVATE_STORAGE_DIR?.trim() || path.join(process.cwd(), "storage", "private"));
}

function keyFor(id: number): Buffer | null {
  const raw = id === KEY_DOCS ? process.env.DOCUMENTS_SECRET?.trim() : process.env.USER_SESSION_SECRET?.trim();
  if (!raw) return null;
  return createHash("sha256").update(`wwc-documents-v1:${id}:${raw}`).digest();
}

function currentKey(): { id: number; key: Buffer } {
  const docs = keyFor(KEY_DOCS);
  if (docs) return { id: KEY_DOCS, key: docs };
  const session = keyFor(KEY_SESSION);
  if (session) return { id: KEY_SESSION, key: session };
  throw new Error("Set DOCUMENTS_SECRET on the server before storing documents.");
}

/** False when no key is configured at all: uploads are refused with a clear message. */
export function privateStorageReady(): boolean {
  return !!(keyFor(KEY_DOCS) || keyFor(KEY_SESSION));
}

/** The absolute path for a storage key, refusing anything that would leave the root. */
function resolveKey(storageKey: string): string {
  if (!/^[a-z0-9][a-z0-9/_-]*$/i.test(storageKey) || storageKey.includes("..")) {
    throw new Error("Bad storage key.");
  }
  const root = privateRoot();
  const full = path.resolve(root, storageKey);
  if (!full.startsWith(root + path.sep)) throw new Error("Bad storage key.");
  return full;
}

/** Encrypt and store. Returns the storage key to keep in the database. */
export async function writePrivateFile(folder: string, plain: Buffer): Promise<string> {
  const { id, key } = currentKey();
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, nonce);
  const body = Buffer.concat([cipher.update(plain), cipher.final()]);
  const sealed = Buffer.concat([MAGIC, Buffer.from([id]), nonce, body, cipher.getAuthTag()]);

  const storageKey = `${folder}/${new Date().getUTCFullYear()}/${randomBytes(16).toString("hex")}`;
  const full = resolveKey(storageKey);
  await fs.mkdir(path.dirname(full), { recursive: true });
  // Write beside it, then rename: a crash never leaves half a file under the real name.
  const tmp = `${full}.tmp`;
  await fs.writeFile(tmp, sealed, { mode: 0o600 });
  await fs.rename(tmp, full);
  return storageKey;
}

/** Decrypt a stored file. null when it is missing, tampered with, or sealed with a key we no longer have. */
export async function readPrivateFile(storageKey: string): Promise<Buffer | null> {
  let sealed: Buffer;
  try {
    sealed = await fs.readFile(resolveKey(storageKey));
  } catch {
    return null;
  }
  const head = MAGIC.length + 1 + 12;
  if (sealed.length < head + 16 || !sealed.subarray(0, MAGIC.length).equals(MAGIC)) return null;
  const key = keyFor(sealed[MAGIC.length]);
  if (!key) return null;
  try {
    const nonce = sealed.subarray(MAGIC.length + 1, head);
    const decipher = createDecipheriv("aes-256-gcm", key, nonce);
    decipher.setAuthTag(sealed.subarray(sealed.length - 16));
    return Buffer.concat([decipher.update(sealed.subarray(head, sealed.length - 16)), decipher.final()]);
  } catch {
    return null;
  }
}

/** Best effort: a file that is already gone is not an error. */
export async function deletePrivateFile(storageKey: string): Promise<void> {
  try {
    await fs.unlink(resolveKey(storageKey));
  } catch {
    /* already gone */
  }
}

// ── File types ─────────────────────────────────────────────────────

export const PRIVATE_FILE_MAX_MB = 10;
export const PRIVATE_FILE_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"] as const;
export type PrivateFileMime = (typeof PRIVATE_FILE_MIME_TYPES)[number];

/**
 * What the bytes really are. The browser's or phone's own claim is
 * ignored: a "PDF" that is really an HTML page would otherwise be
 * served back as one.
 */
export function sniffPrivateMime(buf: Buffer): PrivateFileMime | null {
  if (buf.length >= 5 && buf.subarray(0, 5).toString("latin1") === "%PDF-") return "application/pdf";
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.length >= 12 && buf.subarray(0, 4).toString("latin1") === "RIFF" && buf.subarray(8, 12).toString("latin1") === "WEBP") return "image/webp";
  return null;
}

// ── Signed links ───────────────────────────────────────────────────

/** Long enough to tap and load, short enough that a copied link is soon useless. */
export const PRIVATE_LINK_TTL_SECONDS = 5 * 60;

function linkKey(): Buffer {
  const { key } = currentKey();
  return createHash("sha256").update(Buffer.concat([Buffer.from("wwc-private-link-v1:"), key])).digest();
}

function signature(fileId: string, exp: number, viewer: string): string {
  return createHmac("sha256", linkKey()).update(`${fileId}.${exp}.${viewer}`).digest("base64url");
}

/**
 * A link to one private file, for one viewer ("u:<userId>" or
 * "a:<adminId>"), valid for a few minutes. The caller has already
 * decided the viewer may see it.
 */
export function privateFileLink(fileId: string, viewer: string): { url: string; expiresAt: string } {
  const exp = Math.floor(Date.now() / 1000) + PRIVATE_LINK_TTL_SECONDS;
  const q = new URLSearchParams({ exp: String(exp), v: viewer, sig: signature(fileId, exp, viewer) });
  return { url: `/api/files/private/${encodeURIComponent(fileId)}?${q}`, expiresAt: new Date(exp * 1000).toISOString() };
}

/** True when the link is genuine and not yet expired. */
export function checkPrivateFileLink(fileId: string, exp: string | null, viewer: string | null, sig: string | null): boolean {
  if (!exp || !viewer || !sig || !/^\d{1,12}$/.test(exp)) return false;
  const expN = Number(exp);
  if (expN < Date.now() / 1000) return false;
  let want: Buffer;
  try {
    want = Buffer.from(signature(fileId, expN, viewer));
  } catch {
    return false;
  }
  const got = Buffer.from(sig);
  return got.length === want.length && timingSafeEqual(got, want);
}
