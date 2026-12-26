const FALLBACK = "/";

/**
 * Returns `value` if it is a same-origin relative path (e.g. `/account?tab=1`), otherwise `fallback`.
 * Rejects absolute and protocol-relative URLs, backslashes, and control characters.
 */
export function safeRedirectPath(value: string | null | undefined, fallback = FALLBACK): string {
  if (!value || value.length > 2048) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;
  if (/[\\\u0000-\u001f\u007f]/.test(value)) return fallback;

  try {
    const base = "http://fitgate.invalid";
    const url = new URL(value, base);
    if (url.origin !== base) return fallback;
    const path = `${url.pathname}${url.search}${url.hash}`;
    // Resolving dot segments can leave a protocol-relative URL: "/.//evil.example" becomes "//evil.example".
    return path.startsWith("//") ? fallback : path;
  } catch {
    return fallback;
  }
}

/** Pages only a signed-out visitor needs; a signed-in one is sent on, never back to them. */
export const GUEST_ONLY_PATHS: readonly string[] = ["/sign-in", "/sign-up"];

/**
 * Where a signed-in visitor goes: the safe `next` path, or `/account` when `next` is missing, unsafe
 * or itself a guest-only page. Takes the first value of a repeated `next`, like `URLSearchParams.get`.
 * Shared by the sign-in and sign-up forms and the server gate so they always agree.
 */
export function afterSignInPath(next: string | string[] | null | undefined): string {
  const path = safeRedirectPath(Array.isArray(next) ? next[0] : next, "/account");
  const pathname = path.split(/[?#]/, 1)[0].replace(/\/+$/, "");
  return GUEST_ONLY_PATHS.includes(pathname) ? "/account" : path;
}

const VERIFY_EMAIL_PATH = "/verify-email";

/**
 * Where Better Auth sends the user after an email verification link. `verified` only tells the page
 * from a visit without a link; when the link fails, Better Auth adds `error`, which wins.
 */
export function verificationCallbackURL(next: string | null): string {
  return `${VERIFY_EMAIL_PATH}?verified=1&next=${encodeURIComponent(afterSignInPath(next))}`;
}

/**
 * Better Auth's verification link, always coming back to `/verify-email`. Its own `callbackURL` is
 * whatever the request asked for, or `/` when a sign-in sent the email, which would show no result.
 * Only the `next` of our own callback is kept.
 */
export function verificationLink(betterAuthUrl: string): string {
  const link = new URL(betterAuthUrl);
  const [path, query] = (link.searchParams.get("callbackURL") ?? "").split("?");
  const next = path === VERIFY_EMAIL_PATH ? new URLSearchParams(query).get("next") : null;
  link.searchParams.set("callbackURL", verificationCallbackURL(next));
  return link.href;
}

export const TWO_FACTOR_PATH = "/account/two-factor";

/** The two-factor setup page, which goes on to `next` when the setup is done. */
export function twoFactorPath(next: string): string {
  return `${TWO_FACTOR_PATH}?${new URLSearchParams({ next })}`;
}

/** Link to the sign-in or sign-up page that returns to `next`. Carries nothing else, never an email address. */
export function authPageHref(path: "/sign-in" | "/sign-up", next: string): string {
  return `${path}?${new URLSearchParams({ next })}`;
}
