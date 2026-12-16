/**
 * Password hashing wrappers.
 *
 * bcrypt cost 12 for new passwords (older hashes at cost 10 still
 * verify; bcrypt reads the cost from the hash). Kept in one file so
 * tuning the cost is a one-line change.
 */

import bcrypt from "bcryptjs";

const COST = 12;

/**
 * A real hash of a random password, made once at start-up, for "no such
 * account": comparing against it takes as long as a real sign-in, so the
 * answer's timing doesn't say whether the email is registered.
 */
let decoy: Promise<string> | null = null;
export function decoyHash(): Promise<string> {
  decoy ??= bcrypt.hash(`decoy-${Math.random()}-${Date.now()}`, COST);
  return decoy;
}

export async function hashPassword(plain: string): Promise<string> {
  return bcrypt.hash(plain, COST);
}

export async function verifyPassword(
  plain: string,
  hash: string,
): Promise<boolean> {
  try {
    return await bcrypt.compare(plain, hash);
  } catch {
    return false;
  }
}
