import { randomInt, randomUUID } from "node:crypto";
import { symmetricDecrypt } from "better-auth/crypto";
import { GET, POST } from "@/app/api/auth/[...all]/route";
import { auth, hashPasswordWithoutBreachCheck } from "@/lib/auth/server";
import { SETUP_KEY_HASH_HEADER, setupKeyHash } from "@/lib/auth/setup-key";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import type { Role } from "@/generated/prisma/client";
import { createUser } from "./factories";

export const TEST_PASSWORD = "correct horse battery";

/** Never matches: app codes are digits only. */
export const WRONG_CODE = "wrong!";

export function randomIp(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

let passwordHash: Promise<string> | undefined;

/** A verified user who can sign in with `TEST_PASSWORD`. Two-factor is off, for an admin too. */
export async function createUserWithPassword(overrides: { role?: Role; name?: string } = {}) {
  passwordHash ??= hashPasswordWithoutBreachCheck(TEST_PASSWORD);
  const user = await createUser({ ...overrides, twoFactorEnabled: false });
  await db.account.create({
    data: { id: randomUUID(), userId: user.id, providerId: "credential", accountId: user.id, password: await passwordHash },
  });
  return user;
}

/** Talks to the auth route handler and keeps cookies like a browser. Each request has a new IP unless one is given. */
export class Browser {
  private readonly cookies = new Map<string, string>();

  setCookie(name: string, value: string): void {
    this.cookies.set(name, value);
  }

  hasCookie(name: string): boolean {
    return this.cookies.has(name);
  }

  /** The headers `next/headers` would give a page opened in this browser. */
  headers(ip = randomIp()): Headers {
    const headers = new Headers({ origin: env.BETTER_AUTH_URL, "x-forwarded-for": ip });
    if (this.cookies.size > 0) headers.set("cookie", [...this.cookies].map(([name, value]) => `${name}=${value}`).join("; "));
    return headers;
  }

  async post(path: string, body: Record<string, unknown> = {}, ip?: string, extra: Record<string, string> = {}): Promise<Response> {
    return this.keepCookies(await POST(this.postRequest(path, body, ip, extra)));
  }

  /** `post` past the route handler, for Better Auth endpoints missing from `AUTH_HTTP_ENDPOINTS`. */
  async postToBetterAuth(path: string, body: Record<string, unknown> = {}, ip?: string): Promise<Response> {
    return this.keepCookies(await auth.handler(this.postRequest(path, body, ip)));
  }

  async get(path: string): Promise<Response> {
    return this.keepCookies(await GET(new Request(`${env.BETTER_AUTH_URL}/api/auth${path}`, { headers: this.headers() })));
  }

  private postRequest(path: string, body: Record<string, unknown>, ip?: string, extra: Record<string, string> = {}): Request {
    const headers = this.headers(ip);
    headers.set("content-type", "application/json");
    for (const [name, value] of Object.entries(extra)) headers.set(name, value);
    return new Request(`${env.BETTER_AUTH_URL}/api/auth${path}`, { method: "POST", headers, body: JSON.stringify(body) });
  }

  private keepCookies(response: Response): Response {
    for (const cookie of response.headers.getSetCookie()) {
      const [pair] = cookie.split(";");
      const separator = pair.indexOf("=");
      const name = pair.slice(0, separator);
      if (/;\s*max-age=0\b/i.test(cookie)) this.cookies.delete(name);
      else this.cookies.set(name, pair.slice(separator + 1));
    }
    return response;
  }
}

/** The password step. For a user with two-factor on, the browser then holds a challenge and no session. */
export function signInWithPassword(browser: Browser, email: string, password = TEST_PASSWORD): Promise<Response> {
  return browser.post("/sign-in/email", { email, password });
}

export async function signedInBrowser(email: string): Promise<Browser> {
  const browser = new Browser();
  const response = await signInWithPassword(browser, email);
  if (response.status !== 200) throw new Error(`Sign-in answered ${response.status}`);
  return browser;
}

/** The plain secret in the user's authenticator app, read back from the database. */
export async function appSecret(userId: string): Promise<string> {
  const { secret } = await db.twoFactor.findUniqueOrThrow({ where: { userId } });
  return symmetricDecrypt({ key: (await auth.$context).secretConfig, data: secret });
}

/** The code the user's authenticator app shows now. */
export async function currentCode(userId: string): Promise<string> {
  return (await auth.api.generateTOTP({ body: { secret: await appSecret(userId) } })).code;
}

/** Six digits the user's authenticator app doesn't show, for forms that check the format first. */
export async function wrongAppCode(userId: string): Promise<string> {
  return String((Number(await currentCode(userId)) + 500_000) % 1_000_000).padStart(6, "0");
}

/** The first half of setup: the secret and recovery codes exist, two-factor is still off. */
export async function startSetup(browser: Browser): Promise<{ totpURI: string; recoveryCodes: string[] }> {
  const response = await browser.post("/two-factor/enable", { password: TEST_PASSWORD });
  if (response.status !== 200) throw new Error(`Starting the setup answered ${response.status}`);
  const { totpURI, backupCodes } = (await response.json()) as { totpURI: string; backupCodes: string[] };
  return { totpURI, recoveryCodes: backupCodes };
}

/** What the setup screen sends with the code: the hash of the key it shows. */
export async function setupKeyHeader(totpURI: string): Promise<Record<string, string>> {
  return { [SETUP_KEY_HASH_HEADER]: await setupKeyHash(new URL(totpURI).searchParams.get("secret")!) };
}

/** The second half of setup, from the screen that shows `totpURI`. */
export async function confirmSetup(browser: Browser, totpURI: string, code: string, ip?: string): Promise<Response> {
  return browser.post("/two-factor/verify-totp", { code }, ip, await setupKeyHeader(totpURI));
}

/** An admin with two-factor on, and the browser that set it up (signed in). */
export async function createAdminWithTwoFactor() {
  const user = await createUserWithPassword({ role: "ADMIN" });
  const browser = await signedInBrowser(user.email);
  const { totpURI, recoveryCodes } = await startSetup(browser);
  const response = await confirmSetup(browser, totpURI, await currentCode(user.id));
  if (response.status !== 200) throw new Error(`Confirming the setup answered ${response.status}`);
  return { user, browser, recoveryCodes };
}
