import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

function digest(value: string): Buffer {
  return createHash("sha256").update(value, "utf8").digest();
}

/**
 * Whether an `Authorization` header carries `Bearer <secret>`, as Vercel Cron sends it. Compares
 * SHA-256 digests in constant time, so neither the secret's length nor its content leaks through
 * timing. An unset secret authorizes nothing.
 */
export function isCronAuthorized(header: string | null | undefined, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  return timingSafeEqual(digest(header), digest(`Bearer ${secret}`));
}
