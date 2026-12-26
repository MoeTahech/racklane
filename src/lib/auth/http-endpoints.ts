/** Where `src/app/api/auth/[...all]/route.ts` is mounted. */
export const AUTH_BASE_PATH = "/api/auth";

/**
 * The only Better Auth endpoints reachable over HTTP: the ones our pages and emails use. `:token`
 * stands for one path segment of letters, digits, `-` and `_`. The route handler answers 404 for
 * everything else; our server code still reaches the rest through `auth.api`. Some of the rest would undo our own checks: with a session and the password alone they
 * turn two-factor off, reveal its secret or hand out new codes; `/verify-password` tests passwords
 * outside `twoFactorChange`; `/update-user` changes a name without `nameSchema`. Before adding an
 * endpoint, check what it lets a session holder do (`docs/security.md`).
 */
export const AUTH_HTTP_ENDPOINTS: ReadonlySet<string> = new Set([
  "POST /sign-up/email",
  "POST /sign-in/email",
  "POST /sign-out",
  "POST /send-verification-email",
  // The link in our verification emails.
  "GET /verify-email",
  "POST /request-password-reset",
  // The link in our reset emails: checks the token without using it up, then goes on to our page.
  "GET /reset-password/:token",
  "POST /reset-password",
  "POST /two-factor/enable",
  "POST /two-factor/verify-totp",
  "POST /two-factor/verify-backup-code",
]);

const ENDPOINT_PATTERNS = [...AUTH_HTTP_ENDPOINTS].map(
  (endpoint) => new RegExp(`^${endpoint.replace(":token", "[A-Za-z0-9_-]+")}$`),
);

/** Exact match: another spelling of a listed path (trailing slash, percent-encoding, case) isn't listed. */
export function isAuthHttpEndpoint(request: Request): boolean {
  const { pathname } = new URL(request.url);
  if (!pathname.startsWith(`${AUTH_BASE_PATH}/`)) return false;
  const endpoint = `${request.method} ${pathname.slice(AUTH_BASE_PATH.length)}`;
  return ENDPOINT_PATTERNS.some((pattern) => pattern.test(endpoint));
}
