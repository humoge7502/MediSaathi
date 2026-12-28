/**
 * Password hashing for the web tier (SEC-001).
 *
 * WHY scrypt AND WHY NO NEW DEPENDENCY. The register asks for Argon2id or bcrypt.
 * Argon2id needs a native module (`argon2`, `@node-rs/argon2`) and bcrypt needs
 * either a native module or a pure-JS reimplementation that is either slow or
 * unmaintained. This build has one hard constraint that outranks the algorithm
 * preference: the deterministic safety plane must start with **no network
 * dependency and no native build step**, because an identity outage must never
 * stop a pharmacist verifying a prescription (register, SEC-001 item 5). Adding a
 * native module that fails to compile in a container is exactly that outage.
 *
 * `node:crypto`'s `scrypt` is memory-hard, is in the standard library, needs no
 * build step, and is OWASP-acceptable with the parameters below (N=2^15, r=8,
 * p=1 → 32 MiB per hash). The trade-off versus Argon2id is real but small, and it
 * is documented rather than hidden. If a native Argon2id is approved later, the
 * encoded format carries its algorithm prefix — `scrypt$…` — so a verifier can
 * dispatch on it and re-hash on next successful login without invalidating any
 * existing row.
 *
 * ENCODED FORMAT: `scrypt$<N>$<r>$<p>$<saltBase64>$<hashBase64>`
 *
 * Every parameter needed to re-derive the hash travels WITH the hash. A stored
 * password that cannot be re-derived from its own row is a password that stops
 * working the day the defaults change — so the defaults are read from the row,
 * never from a constant at verify time.
 *
 * TIMING. `timingSafeEqual` is used for the final compare. It throws on unequal
 * buffer lengths, so the length is checked first — which leaks only the hash
 * length, which is a constant (32 bytes) for every row this module writes.
 */
import { randomBytes, scrypt as scryptCallback, timingSafeEqual, type ScryptOptions } from "node:crypto";

/** `promisify` picks the 3-argument overload of `scrypt`, which drops the
 *  options bag — so the N/r/p/maxmem that make this memory-hard silently vanish
 *  and the hash is derived at Node's defaults. Wrapping by hand keeps the
 *  options in the call. */
function scrypt(
  password: string,
  salt: Buffer,
  keylen: number,
  options: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scryptCallback(password, salt, keylen, options, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

/** 2^15 = 32768. ~32 MiB per hash at r=8. Chosen so one hash costs ~100 ms on a
 *  laptop and an offline attacker pays the same memory cost per guess. */
const DEFAULT_N = 32768;
const DEFAULT_R = 8;
const DEFAULT_P = 1;
const KEY_LEN = 32;
const SALT_LEN = 16;

/** Node's scrypt rejects N > 2^(16·r/8) without an explicit maxmem, and its
 *  default maxmem (32 MiB) sits exactly at N=2^15·r=8. One byte more and every
 *  hash throws at runtime with a message no user can act on. Stated here rather
 *  than left to the default so a future parameter bump fails loudly in review. */
const MAXMEM = 64 * 1024 * 1024;

export const PASSWORD_MIN_LENGTH = 12;

export interface HashOptions {
  N?: number;
  r?: number;
  p?: number;
}

/** Derive the encoded hash for a new password. Never returns the plaintext. */
export async function hashPassword(plain: string, opts: HashOptions = {}): Promise<string> {
  const N = opts.N ?? DEFAULT_N;
  const r = opts.r ?? DEFAULT_R;
  const p = opts.p ?? DEFAULT_P;
  const salt = randomBytes(SALT_LEN);
  const derived = (await scrypt(plain.normalize("NFKC"), salt, KEY_LEN, { N, r, p, maxmem: MAXMEM })) as Buffer;
  return `scrypt$${N}$${r}$${p}$${salt.toString("base64")}$${derived.toString("base64")}`;
}

/**
 * Verify a password against an encoded hash.
 *
 * Returns false — never throws — for a malformed or unrecognised row. A thrown
 * parse error at the login boundary would answer 500, which tells an attacker
 * the account exists and the row is corrupt; `false` is the only answer that
 * distinguishes nothing.
 */
export async function verifyPassword(plain: string, encoded: string): Promise<boolean> {
  const parsed = parseEncoded(encoded);
  if (!parsed) return false;

  let derived: Buffer;
  try {
    derived = (await scrypt(plain.normalize("NFKC"), parsed.salt, parsed.hash.length, {
      N: parsed.N,
      r: parsed.r,
      p: parsed.p,
      maxmem: MAXMEM,
    })) as Buffer;
  } catch {
    // A row carrying parameters Node refuses (a hand-edited database, or a
    // future default this build predates) must not authenticate anybody.
    return false;
  }

  if (derived.length !== parsed.hash.length) return false;
  return timingSafeEqual(derived, parsed.hash);
}

interface ParsedHash {
  N: number;
  r: number;
  p: number;
  salt: Buffer;
  hash: Buffer;
}

function parseEncoded(encoded: string): ParsedHash | null {
  const parts = encoded.split("$");
  if (parts.length !== 6) return null;
  const [algo, nRaw, rRaw, pRaw, saltB64, hashB64] = parts;
  if (algo !== "scrypt") return null;

  const N = Number.parseInt(nRaw, 10);
  const r = Number.parseInt(rRaw, 10);
  const p = Number.parseInt(pRaw, 10);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return null;
  // Bounds matter: N is fed to scrypt as an iteration count, so a row claiming
  // N = 2^30 is a denial-of-service primitive if this function trusts it.
  if (N < 16384 || N > 1048576 || r < 1 || r > 32 || p < 1 || p > 16) return null;

  let salt: Buffer;
  let hash: Buffer;
  try {
    salt = Buffer.from(saltB64, "base64");
    hash = Buffer.from(hashB64, "base64");
  } catch {
    return null;
  }
  if (salt.length < 8 || hash.length < 16) return null;

  return { N, r, p, salt, hash };
}

/**
 * Why a password was refused, or null when it is acceptable.
 *
 * Deliberately minimal: length is the property that actually matters against an
 * offline attack on a 32 MiB KDF, and composition rules ("one symbol") are known
 * to push users toward predictable substitutions. The check that a password is
 * not the account's own email lives at the call site, because this module does
 * not know the email.
 */
export function passwordProblem(plain: string): string | null {
  if (plain.length < PASSWORD_MIN_LENGTH) {
    return `Password must be at least ${PASSWORD_MIN_LENGTH} characters`;
  }
  // A single repeated character or a trivial sequence is long but not strong.
  if (new Set(plain).size < 4) return "Password is too repetitive";
  return null;
}

/** Password policy plus the account-specific rule that the email itself is
 *  not a password. Shared by staff invitation acceptance, password change and
 *  password reset so the three paths cannot drift. */
export function passwordProblemForEmail(plain: string, email: string): string | null {
  const problem = passwordProblem(plain);
  if (problem) return problem;
  if (plain.trim().toLowerCase() === email.trim().toLowerCase()) {
    return "Password must not be the account's email";
  }
  return null;
}
