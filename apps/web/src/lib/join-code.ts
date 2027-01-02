/** The family join code: the only credential on the caregiver surface.
 *
 *  Whoever presents it reads a relative's medication escalations, so it is
 *  drawn uniformly (no modulo bias), from a read-aloud alphabet, and never
 *  logged or echoed in full. It is a 26-symbol opaque token: 26 × log2(31) =
 *  128.9 bits, because the former six-symbol code had only about 29.7 bits.
 *
 *  Legacy six-symbol codes are intentionally retired: current routes require
 *  CODE_LENGTH symbols in an Authorization: Bearer header, so existing short
 *  links must be reissued. The rows themselves are retained (and hidden from
 *  the active-circle view) rather than deleting data.
 */

export const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I/O/0/1
export const CODE_LENGTH = 26;
export const CODE_ENTROPY_BITS = CODE_LENGTH * Math.log2(CODE_ALPHABET.length);
export const CODE_RE = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`);

/** `b % 31` over a Uint32 is not uniform — 2^32 is not a multiple of the
 *  alphabet — and this string is a credential, so the tail symbols would be
 *  measurably likelier than the head. Draw from the largest multiple of the
 *  alphabet size that fits in 32 bits and re-draw anything above it. */
export function familyCode(): string {
  const universe = 2 ** 32;
  const limit = Math.floor(universe / CODE_ALPHABET.length) * CODE_ALPHABET.length;
  let out = "";
  while (out.length < CODE_LENGTH) {
    const draw = new Uint32Array(CODE_LENGTH * 4);
    crypto.getRandomValues(draw);
    for (const value of draw) {
      if (value < limit) out += CODE_ALPHABET[value % CODE_ALPHABET.length];
      if (out.length === CODE_LENGTH) break;
    }
  }
  return out;
}

/** Log a short fixed prefix to match an audit row to a link, never enough to
 *  re-use it. Fixed width keeps the UI and audit hint compact despite the
 *  longer token. */
export function codeHint(code: string): string {
  return `${code.slice(0, 2)}${"•".repeat(4)}`;
}
