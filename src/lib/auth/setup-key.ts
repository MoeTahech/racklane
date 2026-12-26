/** Says which key the setup screen shows, so a code can turn on only that one. Carries a hash, never the key. */
export const SETUP_KEY_HASH_HEADER = "x-two-factor-key-hash";

/** `key` in Base32, as in the `otpauth:` address. Shared by the browser and the server. */
export async function setupKeyHash(key: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
