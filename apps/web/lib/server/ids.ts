const ALPHABET = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

/** Random URL-safe ID: 16 characters is about 95 bits. Uses the Web Crypto API. */
export function randomId(length = 16): string {
  let out = "";
  while (out.length < length) {
    for (const b of crypto.getRandomValues(new Uint8Array(length))) {
      // 62 * 4 = 248: bytes 248..255 are skipped so every character is equally likely.
      if (b < 248 && out.length < length) out += ALPHABET[b % 62];
    }
  }
  return out;
}

export const newId = (prefix: string) => `${prefix}_${randomId()}`;
/** Site IDs appear in the script tag, so they carry no prefix. */
export const newSiteId = () => randomId();
