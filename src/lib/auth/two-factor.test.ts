import { createHmac, randomUUID } from "node:crypto";
import { createEmailVerificationToken } from "better-auth/api";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuditEntry } from "@/lib/services/audit";
import { keyedHash } from "@/lib/crypto";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { rateLimit } from "@/lib/rate-limit";
import { resetDatabase } from "../../../tests/support/database";
import { createSession, createUser } from "../../../tests/support/factories";
import {
  appSecret,
  Browser,
  confirmSetup,
  createAdminWithTwoFactor,
  createUserWithPassword,
  currentCode,
  randomIp,
  setupKeyHeader,
  signedInBrowser,
  signInWithPassword,
  startSetup,
  TEST_PASSWORD,
  WRONG_CODE,
} from "../../../tests/support/two-factor";
import { auth } from "./server";
import { getSessionUser } from "./session";
import { twoFactorDatabaseHooks } from "./two-factor";

const page = vi.hoisted(() => ({ headers: new Headers() }));
const auditFailure = vi.hoisted(() => ({ action: null as string | null }));

vi.mock("next/headers", () => ({ headers: async () => page.headers }));
vi.mock("next/cache", () => ({ io: async () => {}, cacheLife: () => {} }));

/** For `auditFailure.action` the insert itself fails (an unknown actor), so the database aborts the transaction. */
vi.mock("@/lib/services/audit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/services/audit")>();
  return {
    ...actual,
    audit: (tx: Parameters<typeof actual.audit>[0], entry: AuditEntry) =>
      actual.audit(tx, entry.action === auditFailure.action ? { ...entry, actorId: "no-such-user" } : entry),
  };
});

const SESSION_COOKIE = "fitgate.session_token";
const CHALLENGE_COOKIE = "fitgate.two_factor";
const TRUST_COOKIE = "fitgate.trust_device";
const MINUTE = 60_000;

beforeAll(async () => {
  // Better Auth starts up on first use; without this the first test pays for it.
  await auth.$context;
});

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  auditFailure.action = null;
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Who our guards see in this browser. */
async function userIn(browser: Browser) {
  page.headers = browser.headers();
  return getSessionUser();
}

async function codeOf(response: Response): Promise<unknown> {
  return ((await response.json()) as { code?: unknown }).code;
}

function sessionsOf(userId: string) {
  return db.session.findMany({ where: { userId }, orderBy: { createdAt: "asc" } });
}

async function isEnabled(userId: string): Promise<boolean> {
  return (await db.user.findUniqueOrThrow({ where: { id: userId } })).twoFactorEnabled;
}

function auditRows(action: string) {
  return db.auditLog.findMany({ where: { action } });
}

/** A new browser past the password step of a user with two-factor on. */
async function challengedBrowser(email: string): Promise<Browser> {
  const browser = new Browser();
  expect((await signInWithPassword(browser, email)).status).toBe(200);
  expect(browser.hasCookie(CHALLENGE_COOKIE)).toBe(true);
  return browser;
}

/** A browser holding a real session row that the code step did not make. */
async function browserWithUnmarkedSession(userId: string) {
  const session = await createSession(userId);
  const browser = new Browser();
  browser.setCookie(SESSION_COOKIE, signedCookieValue(session.token));
  return { browser, session };
}

function hmac(value: string, secret: string) {
  return createHmac("sha256", secret).update(value, "utf8");
}

/** A cookie value signed the way Better Auth signs its own. */
function signedCookieValue(value: string, secret = env.BETTER_AUTH_SECRET): string {
  return encodeURIComponent(`${value}.${hmac(value, secret).digest("base64")}`);
}

/** Silences and returns what Better Auth logs for an unexpected server error. */
function muteServerErrors() {
  return vi.spyOn(console, "error").mockImplementation(() => {});
}

describe("setting up two-factor", () => {
  it("replaces the current session with a marked one, ends the others and records it", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const other = await signedInBrowser(admin.email);
    const browser = await signedInBrowser(admin.email);
    const { totpURI, recoveryCodes } = await startSetup(browser);
    expect(recoveryCodes).toHaveLength(10);
    expect(await isEnabled(admin.id)).toBe(false);
    const oldIds = (await sessionsOf(admin.id)).map(({ id }) => id);
    expect(oldIds).toHaveLength(2);

    const ip = randomIp();
    const confirmed = await confirmSetup(browser, totpURI, await currentCode(admin.id), ip);

    expect(confirmed.status).toBe(200);
    expect(await isEnabled(admin.id)).toBe(true);
    expect((await db.twoFactor.findUniqueOrThrow({ where: { userId: admin.id } })).verified).toBe(true);
    const sessions = await sessionsOf(admin.id);
    expect(sessions).toEqual([expect.objectContaining({ twoFactorVerified: true })]);
    expect(oldIds).not.toContain(sessions[0].id);
    expect(await userIn(browser)).toEqual({
      id: admin.id,
      name: admin.name,
      email: admin.email,
      role: "ADMIN",
      twoFactorEnabled: true,
    });
    expect(await userIn(other)).toBeNull();
    expect(await auditRows("user.two_factor_enabled")).toEqual([
      expect.objectContaining({ actorId: admin.id, targetId: admin.id, details: {}, ipHash: keyedHash("ip", ip) }),
    ]);
  });

  it("saves nothing when the audit row can't be written, and the other session still works", async () => {
    const errors = muteServerErrors();
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const other = await signedInBrowser(admin.email);
    const browser = await signedInBrowser(admin.email);
    const { totpURI } = await startSetup(browser);
    const before = await sessionsOf(admin.id);
    auditFailure.action = "user.two_factor_enabled";

    const failed = await confirmSetup(browser, totpURI, await currentCode(admin.id));

    expect(failed.status).toBe(500);
    expect(errors).toHaveBeenCalled();
    expect(await isEnabled(admin.id)).toBe(false);
    expect((await db.twoFactor.findUniqueOrThrow({ where: { userId: admin.id } })).verified).toBe(false);
    expect(await sessionsOf(admin.id)).toEqual(before);
    expect(await db.auditLog.count()).toBe(0);
    expect(await userIn(other)).toMatchObject({ id: admin.id, twoFactorEnabled: false });

    auditFailure.action = null;
    expect((await confirmSetup(browser, totpURI, await currentCode(admin.id))).status).toBe(200);
    expect(await userIn(other)).toBeNull();
  });

  it("is already committed when the plugin's first own write fails: two-factor is on and a code signs in", async () => {
    muteServerErrors();
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const browser = await signedInBrowser(admin.email);
    const { totpURI } = await startSetup(browser);
    const { adapter } = await auth.$context;
    const pluginWrite = vi.spyOn(adapter, "update").mockRejectedValueOnce(new Error("user update failed"));

    expect((await confirmSetup(browser, totpURI, await currentCode(admin.id))).status).toBe(500);

    expect(pluginWrite).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ model: "user", update: expect.objectContaining({ twoFactorEnabled: true }) }),
    );

    expect(await isEnabled(admin.id)).toBe(true);
    expect((await db.twoFactor.findUniqueOrThrow({ where: { userId: admin.id } })).verified).toBe(true);
    expect(await auditRows("user.two_factor_enabled")).toHaveLength(1);
    expect(await userIn(browser)).toBeNull();
    const again = await challengedBrowser(admin.email);
    expect((await again.post("/two-factor/verify-totp", { code: await currentCode(admin.id) })).status).toBe(200);
    expect(await userIn(again)).toMatchObject({ id: admin.id });
  });

  /** A refused confirmation: two-factor stays off, and the other sessions and this one stay. */
  async function expectSetupRefused(refused: Response, userId: string, sessionsBefore: unknown) {
    expect(refused.status).toBe(400);
    expect(await codeOf(refused)).toBe("SETUP_NOT_STARTED");
    expect(await isEnabled(userId)).toBe(false);
    expect((await db.twoFactor.findUniqueOrThrow({ where: { userId } })).verified).toBe(false);
    expect(await sessionsOf(userId)).toEqual(sessionsBefore);
    expect(await db.auditLog.count()).toBe(0);
  }

  it("refuses a later setup's code on the first screen, whose recovery codes no longer work", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const browser = await signedInBrowser(admin.email);
    const first = await startSetup(browser);
    const second = await startSetup(browser);
    const before = await sessionsOf(admin.id);
    const secondCode = await currentCode(admin.id);

    await expectSetupRefused(await confirmSetup(browser, first.totpURI, secondCode), admin.id, before);
    // Without the hash of a key there is nothing to compare.
    await expectSetupRefused(await browser.post("/two-factor/verify-totp", { code: secondCode }), admin.id, before);

    expect((await confirmSetup(browser, second.totpURI, secondCode)).status).toBe(200);
  });

  it("refuses when another setup replaces the key between the code check and the lock", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const other = await signedInBrowser(admin.email);
    const browser = await signedInBrowser(admin.email);
    const { totpURI } = await startSetup(browser);
    const before = await sessionsOf(admin.id);
    const code = await currentCode(admin.id);
    const { internalAdapter } = await auth.$context;
    // The plugin's first call after the code was right; our transaction runs inside it.
    const updateUser = internalAdapter.updateUser.bind(internalAdapter);
    const swapped = vi.spyOn(internalAdapter, "updateUser").mockImplementationOnce(async (...args) => {
      await startSetup(other);
      return updateUser(...args);
    });

    const refused = await confirmSetup(browser, totpURI, code);

    expect(swapped).toHaveBeenCalledOnce();
    await expectSetupRefused(refused, admin.id, before);
  });

  it("refuses an admin demoted before confirming, and creates no session", async () => {
    await createUser({ role: "ADMIN" });
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const browser = await signedInBrowser(admin.email);
    await startSetup(browser);
    const code = await currentCode(admin.id);
    const before = await sessionsOf(admin.id);
    await db.user.update({ where: { id: admin.id }, data: { role: "MEMBER" } });

    const refused = await browser.post("/two-factor/verify-totp", { code });

    expect(refused.status).toBe(403);
    expect(await codeOf(refused)).toBe("NOT_ADMIN");
    expect(await isEnabled(admin.id)).toBe(false);
    expect(await sessionsOf(admin.id)).toEqual(before);
    expect(await db.auditLog.count()).toBe(0);
  });

  it.each(["MEMBER", "TRAINER"] as const)("can't be started by a %s", async (role) => {
    const user = await createUserWithPassword({ role });
    const browser = await signedInBrowser(user.email);
    const refused = await browser.post("/two-factor/enable", { password: TEST_PASSWORD });
    expect(refused.status).toBe(403);
    expect(await codeOf(refused)).toBe("NOT_ADMIN");
    expect(await db.twoFactor.count()).toBe(0);
  });

  it("can't be started signed out, or again while it is on", async () => {
    expect((await new Browser().post("/two-factor/enable", { password: TEST_PASSWORD })).status).toBe(401);

    const { user, browser } = await createAdminWithTwoFactor();
    const secret = await appSecret(user.id);
    // Without our check the plugin would tell the password right from wrong here.
    for (const password of [TEST_PASSWORD, "not the password"]) {
      const refused = await browser.post("/two-factor/enable", { password });
      expect(refused.status).toBe(400);
      expect(await codeOf(refused)).toBe("ALREADY_ENABLED");
    }
    expect(await appSecret(user.id)).toBe(secret);
  });
});

describe("turning the flag on anywhere else", () => {
  it("is refused outside a request", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const { internalAdapter } = await auth.$context;
    await expect(internalAdapter.updateUser(admin.id, { twoFactorEnabled: true })).rejects.toMatchObject({
      body: { code: "TWO_FACTOR_SETUP_REFUSED" },
    });
    expect(await isEnabled(admin.id)).toBe(false);
    await expect(internalAdapter.updateUser(admin.id, { name: "New Name" })).resolves.toMatchObject({ name: "New Name" });
  });

  it("is refused on every other path, and without a session on the right one", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const { totpURI } = await startSetup(await signedInBrowser(admin.email));
    const [session] = await sessionsOf(admin.id);
    const { before } = twoFactorDatabaseHooks.user.update;
    type HookContext = NonNullable<Parameters<typeof before>[1]>;
    const headers = new Headers(await setupKeyHeader(totpURI));
    const { secretConfig } = await auth.$context;
    const context = (path: string, signedIn: boolean) =>
      ({ path, headers, context: { secretConfig, session: signedIn ? { user: admin, session } : null } }) as unknown as HookContext;

    const refused = [
      context("/two-factor/enable", true),
      context("/two-factor/verify-otp", true),
      context("/two-factor/verify-backup-code", true),
      context("/update-user", true),
      context("/two-factor/verify-totp", false),
    ];
    for (const ctx of refused) {
      await expect(before({ twoFactorEnabled: true }, ctx), ctx.path).rejects.toMatchObject({
        body: { code: "TWO_FACTOR_SETUP_REFUSED" },
      });
    }
    expect(await isEnabled(admin.id)).toBe(false);

    await before({ twoFactorEnabled: true }, context("/two-factor/verify-totp", true));
    expect(await isEnabled(admin.id)).toBe(true);
  });

  it("is refused through /update-user", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const browser = await signedInBrowser(admin.email);
    const body = { twoFactorEnabled: true };
    expect((await browser.post("/update-user", body)).status).toBe(404);
    // Past the 404, the plugin still takes no such field from a caller.
    await expect(auth.api.updateUser({ headers: browser.headers(), body })).rejects.toMatchObject({ statusCode: 400 });
    expect(await isEnabled(admin.id)).toBe(false);
  });
});

describe("signing in with two-factor on", () => {
  it("gives no session for the password alone, and a marked one for a right code", async () => {
    const { user } = await createAdminWithTwoFactor();
    await db.session.deleteMany();
    const browser = new Browser();

    const password = await signInWithPassword(browser, user.email);

    expect(password.status).toBe(200);
    expect(await password.json()).toEqual({ twoFactorRedirect: true, twoFactorMethods: ["totp"] });
    expect(browser.hasCookie(SESSION_COOKIE)).toBe(false);
    expect(await sessionsOf(user.id)).toEqual([]);
    expect(await userIn(browser)).toBeNull();

    expect((await browser.post("/two-factor/verify-totp", { code: WRONG_CODE })).status).toBe(401);
    expect(await sessionsOf(user.id)).toEqual([]);

    expect((await browser.post("/two-factor/verify-totp", { code: await currentCode(user.id) })).status).toBe(200);
    expect(await sessionsOf(user.id)).toEqual([expect.objectContaining({ twoFactorVerified: true })]);
    expect(await userIn(browser)).toMatchObject({ id: user.id, twoFactorEnabled: true });
  });

  it("asks nothing more of a user without two-factor, whose session stays unmarked", async () => {
    const user = await createUserWithPassword();
    const browser = await signedInBrowser(user.email);
    expect(await sessionsOf(user.id)).toEqual([expect.objectContaining({ twoFactorVerified: false })]);
    expect(await userIn(browser)).toMatchObject({ id: user.id, twoFactorEnabled: false });
  });

  it("accepts a recovery code once and records it", async () => {
    const { user, recoveryCodes } = await createAdminWithTwoFactor();
    const [code] = recoveryCodes;
    const ip = randomIp();
    const first = await challengedBrowser(user.email);

    expect((await first.post("/two-factor/verify-backup-code", { code }, ip)).status).toBe(200);

    expect(await userIn(first)).toMatchObject({ id: user.id });
    expect(await auditRows("user.recovery_code_used")).toEqual([
      expect.objectContaining({ actorId: user.id, targetId: user.id, details: { during: "sign_in" }, ipHash: keyedHash("ip", ip) }),
    ]);

    const second = await challengedBrowser(user.email);
    expect((await second.post("/two-factor/verify-backup-code", { code })).status).toBe(401);
    expect(await userIn(second)).toBeNull();
    expect(await auditRows("user.recovery_code_used")).toHaveLength(1);
  });

  it("lets nobody in with a recovery code that can't be recorded; the code is spent", async () => {
    muteServerErrors();
    const { user, recoveryCodes } = await createAdminWithTwoFactor();
    await db.session.deleteMany();
    const [code] = recoveryCodes;
    auditFailure.action = "user.recovery_code_used";
    const browser = await challengedBrowser(user.email);

    expect((await browser.post("/two-factor/verify-backup-code", { code })).status).toBe(500);
    expect(await sessionsOf(user.id)).toEqual([]);
    expect(browser.hasCookie(SESSION_COOKIE)).toBe(false);

    auditFailure.action = null;
    const again = await challengedBrowser(user.email);
    expect((await again.post("/two-factor/verify-backup-code", { code })).status).toBe(401);
  });

  it.each(["trustDevice", "disableSession"])("refuses %s on both verify endpoints and spends nothing", async (option) => {
    const { user, recoveryCodes } = await createAdminWithTwoFactor();
    await db.session.deleteMany();
    const browser = await challengedBrowser(user.email);
    const attempts = [
      { path: "/two-factor/verify-totp", code: await currentCode(user.id) },
      { path: "/two-factor/verify-backup-code", code: recoveryCodes[0] },
    ];

    for (const { path, code } of attempts) {
      for (const value of [true, "true", 1, null]) {
        const refused = await browser.post(path, { code, [option]: value });
        expect(refused.status, `${path} ${String(value)}`).toBe(400);
        expect(await codeOf(refused)).toBe("OPTION_NOT_ALLOWED");
      }
    }
    expect(await sessionsOf(user.id)).toEqual([]);
    expect(browser.hasCookie(TRUST_COOKIE)).toBe(false);

    const accepted = await browser.post("/two-factor/verify-backup-code", { code: recoveryCodes[0], [option]: false });
    expect(accepted.status).toBe(200);
  });

  it("doesn't skip the code for a trust cookie signed with another secret", async () => {
    const { user } = await createAdminWithTwoFactor();
    const browser = new Browser();
    browser.setCookie(TRUST_COOKIE, await trustCookie(user.id, "x".repeat(32)));

    expect(await (await signInWithPassword(browser, user.email)).json()).toMatchObject({ twoFactorRedirect: true });
    expect(await userIn(browser)).toBeNull();
  });

  it("treats a sign-in by a genuine trust cookie as signed out", async () => {
    const { user } = await createAdminWithTwoFactor();
    await db.session.deleteMany();
    const browser = new Browser();
    browser.setCookie(TRUST_COOKIE, await trustCookie(user.id, env.BETTER_AUTH_SECRET));

    expect((await signInWithPassword(browser, user.email)).status).toBe(200);

    expect(await sessionsOf(user.id)).toEqual([expect.objectContaining({ twoFactorVerified: false })]);
    expect(await userIn(browser)).toBeNull();
    expect(browser.hasCookie(TRUST_COOKIE)).toBe(false);
  });

  it("ends a challenge after 5 wrong codes", async () => {
    const { user } = await createAdminWithTwoFactor();
    const browser = await challengedBrowser(user.email);
    for (let i = 0; i < 5; i++) {
      const wrong = await browser.post("/two-factor/verify-totp", { code: WRONG_CODE });
      expect(wrong.status).toBe(401);
      expect(await codeOf(wrong)).toBe("INVALID_CODE");
    }
    const right = await browser.post("/two-factor/verify-totp", { code: await currentCode(user.id) });
    expect(right.status).toBe(400);
    expect(await codeOf(right)).toBe("TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE");
    expect(await userIn(browser)).toBeNull();
  });

  it("locks the account for 15 minutes after 10 wrong codes across challenges", async () => {
    const { user, recoveryCodes } = await createAdminWithTwoFactor();
    const start = Date.now();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(start);
    for (const path of ["/two-factor/verify-totp", "/two-factor/verify-backup-code"]) {
      const browser = await challengedBrowser(user.email);
      for (let i = 0; i < 5; i++) expect((await browser.post(path, { code: WRONG_CODE })).status).toBe(401);
    }

    for (const elapsed of [0, 14 * MINUTE]) {
      vi.setSystemTime(start + elapsed);
      const browser = await challengedBrowser(user.email);
      const locked = await browser.post("/two-factor/verify-totp", { code: await currentCode(user.id) });
      expect(locked.status).toBe(429);
      expect(await codeOf(locked)).toBe("ACCOUNT_TEMPORARILY_LOCKED");
      const recovery = await browser.post("/two-factor/verify-backup-code", { code: recoveryCodes[0] });
      expect(recovery.status).toBe(429);
    }

    vi.setSystemTime(start + 15 * MINUTE + 1000);
    const browser = await challengedBrowser(user.email);
    expect((await browser.post("/two-factor/verify-totp", { code: await currentCode(user.id) })).status).toBe(200);
  });
});

/** A trust cookie as the plugin makes it, with its live record in the database. */
async function trustCookie(userId: string, secret: string): Promise<string> {
  const identifier = `trust-device-${randomUUID()}`;
  await (await auth.$context).internalAdapter.createVerificationValue({
    value: userId,
    identifier,
    expiresAt: new Date(Date.now() + 60 * MINUTE),
  });
  const token = hmac(`${userId}!${identifier}`, secret).digest("base64url");
  return signedCookieValue(`${token}!${identifier}`, secret);
}

describe("sessions the code step did not make", () => {
  it("read as signed out while two-factor is on", async () => {
    const { user } = await createAdminWithTwoFactor();
    const { browser, session } = await browserWithUnmarkedSession(user.id);
    expect(await userIn(browser)).toBeNull();

    await db.session.update({ where: { id: session.id }, data: { twoFactorVerified: true } });
    expect(await userIn(browser)).toMatchObject({ id: user.id });
  });

  it("can be created outside a request, unmarked", async () => {
    const user = await createUser();
    const { internalAdapter } = await auth.$context;
    await expect(internalAdapter.createSession(user.id)).resolves.toMatchObject({ userId: user.id });
    expect(await sessionsOf(user.id)).toEqual([expect.objectContaining({ twoFactorVerified: false })]);
  });

  it("can't mark themselves through /update-session", async () => {
    const { user } = await createAdminWithTwoFactor();
    const { browser, session } = await browserWithUnmarkedSession(user.id);
    expect((await browser.post("/update-session", { twoFactorVerified: true })).status).toBe(404);
    // Past the 404, the field still can't come from a caller.
    expect((await browser.postToBetterAuth("/update-session", { twoFactorVerified: true })).status).toBe(400);
    expect((await db.session.findUniqueOrThrow({ where: { id: session.id } })).twoFactorVerified).toBe(false);
  });

  it("come from a password change that ends the other sessions", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const changed = await browser.postToBetterAuth("/change-password", {
      currentPassword: TEST_PASSWORD,
      newPassword: `${TEST_PASSWORD} renewed`,
      revokeOtherSessions: true,
    });
    expect(changed.status).toBe(200);
    expect(await sessionsOf(user.id)).toEqual([expect.objectContaining({ twoFactorVerified: false })]);
    expect(await userIn(browser)).toBeNull();
  });

  it("aren't made by confirming an email, with or without two-factor", async () => {
    const { user } = await createAdminWithTwoFactor();
    const member = await createUser();
    await db.session.deleteMany();
    await db.user.updateMany({ data: { emailVerified: false } });

    for (const { id, email } of [user, member]) {
      const token = await createEmailVerificationToken(env.BETTER_AUTH_SECRET, email, undefined, 3600, { userId: id });
      const browser = new Browser();
      expect((await browser.get(`/verify-email?token=${token}`)).status).toBe(200);
      expect((await db.user.findUniqueOrThrow({ where: { id } })).emailVerified).toBe(true);
      expect(browser.hasCookie(SESSION_COOKIE)).toBe(false);
      expect(await sessionsOf(id)).toEqual([]);
    }
  });

  it("aren't made by a password reset, which leaves two-factor on", async () => {
    const { user } = await createAdminWithTwoFactor();
    const token = randomUUID();
    await (await auth.$context).internalAdapter.createVerificationValue({
      value: user.id,
      identifier: `reset-password:${token}`,
      expiresAt: new Date(Date.now() + 60 * MINUTE),
    });
    const newPassword = `${TEST_PASSWORD} renewed`;

    const browser = new Browser();
    expect((await browser.post("/reset-password", { token, newPassword })).status).toBe(200);

    expect(browser.hasCookie(SESSION_COOKIE)).toBe(false);
    expect(await sessionsOf(user.id)).toEqual([]);
    expect(await isEnabled(user.id)).toBe(true);
    expect(await (await signInWithPassword(browser, user.email, newPassword)).json()).toMatchObject({ twoFactorRedirect: true });
  });
});

describe("endpoints refused over HTTP", () => {
  it.each([
    "/two-factor/disable",
    "/two-factor/get-totp-uri",
    "/two-factor/generate-backup-codes",
    "/two-factor/send-otp",
    "/two-factor/verify-otp",
    "/verify-password",
  ])("answers 404 on %s, with the right and the wrong password", async (path) => {
    const { user, browser } = await createAdminWithTwoFactor();
    const before = await db.twoFactor.findUniqueOrThrow({ where: { userId: user.id } });
    for (const password of [TEST_PASSWORD, "not the password"]) {
      expect((await browser.post(path, { password, code: WRONG_CODE })).status).toBe(404);
    }
    expect(await isEnabled(user.id)).toBe(true);
    expect(await db.twoFactor.findUniqueOrThrow({ where: { userId: user.id } })).toEqual(before);
  });

  it("answers 404 on /update-user with a live session and changes nothing, while auth.api still works", async () => {
    const { id, email } = await createUserWithPassword();
    const browser = await signedInBrowser(email);
    const readUser = () => db.user.findUniqueOrThrow({ where: { id } });
    const before = await readUser();

    for (const body of [{ name: "Win at https://evil.example" }, { name: "Plain Name" }, { image: "https://evil.example/x.png" }]) {
      expect((await browser.post("/update-user", body)).status).toBe(404);
    }
    expect(await readUser()).toEqual(before);
    expect(await userIn(browser)).toMatchObject({ id });

    await expect(auth.api.updateUser({ headers: browser.headers(), body: { name: "Plain Name" } })).resolves.toEqual({ status: true });
    expect((await readUser()).name).toBe("Plain Name");
  });

  it("still work through auth.api, and so do the verify endpoints for a signed-in user", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const headers = browser.headers();
    const password = TEST_PASSWORD;

    await expect(auth.api.verifyPassword({ headers, body: { password } })).resolves.toEqual({ status: true });
    await expect(auth.api.verifyPassword({ headers, body: { password: "not the password" } })).rejects.toMatchObject({
      body: { code: "INVALID_PASSWORD" },
    });
    await expect(auth.api.verifyTOTP({ headers, body: { code: await currentCode(user.id) } })).resolves.toBeDefined();
    await expect(auth.api.verifyTOTP({ headers, body: { code: WRONG_CODE } })).rejects.toMatchObject({ body: { code: "INVALID_CODE" } });
    await expect(auth.api.verifyBackupCode({ headers, body: { code: recoveryCodes[0] } })).resolves.toBeDefined();
    await expect(auth.api.getTOTPURI({ headers, body: { password } })).resolves.toMatchObject({
      totpURI: expect.stringContaining("otpauth://totp/"),
    });
    const { backupCodes } = await auth.api.generateBackupCodes({ headers, body: { password } });
    expect(backupCodes).toHaveLength(10);
    expect(await sessionsOf(user.id)).toHaveLength(1);

    await expect(auth.api.disableTwoFactor({ headers, body: { password } })).resolves.toEqual({ status: true });
    expect(await isEnabled(user.id)).toBe(false);
  });
});

describe("the verify endpoints for a signed-in browser", () => {
  it("are refused while two-factor is on, so codes can't be guessed without a limit", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const before = await db.twoFactor.findUniqueOrThrow({ where: { userId: user.id } });
    for (const code of [await currentCode(user.id), WRONG_CODE]) {
      const refused = await browser.post("/two-factor/verify-totp", { code });
      expect(refused.status).toBe(403);
      expect(await codeOf(refused)).toBe("ALREADY_SIGNED_IN");
    }
    expect((await browser.post("/two-factor/verify-backup-code", { code: recoveryCodes[0] })).status).toBe(403);
    expect(await db.twoFactor.findUniqueOrThrow({ where: { userId: user.id } })).toEqual(before);
  });

  it("allow only the app code during setup", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const browser = await signedInBrowser(admin.email);
    const { recoveryCodes } = await startSetup(browser);
    const before = await db.twoFactor.findUniqueOrThrow({ where: { userId: admin.id } });

    expect((await browser.post("/two-factor/verify-backup-code", { code: recoveryCodes[0] })).status).toBe(403);
    expect(await db.twoFactor.findUniqueOrThrow({ where: { userId: admin.id } })).toEqual(before);

    const wrong = await browser.post("/two-factor/verify-totp", { code: WRONG_CODE });
    expect(wrong.status).toBe(401);
    expect(await codeOf(wrong)).toBe("INVALID_CODE");
  });
});

describe("limits", () => {
  async function statuses(count: number, request: () => Promise<Response>) {
    const responses: Response[] = [];
    for (let i = 0; i < count; i++) responses.push(await request());
    return { statuses: responses.map(({ status }) => status), last: responses[count - 1] };
  }

  it.each([
    ["/two-factor/enable", 10],
    ["/two-factor/verify-totp", 20],
    ["/two-factor/verify-backup-code", 20],
  ])("allows %s %i times per IP in 15 minutes", async (path, max) => {
    const ip = randomIp();
    const browser = new Browser();
    const result = await statuses(max + 1, () => browser.post(path, { password: TEST_PASSWORD, code: WRONG_CODE }, ip));
    expect(result.statuses).toEqual([...Array<number>(max).fill(401), 429]);
    // The rules these replace count over 10 seconds.
    expect(Number(result.last.headers.get("Retry-After"))).toBeGreaterThan(10);
  });

  it("allows /change-password 10 times per IP in 15 minutes", async () => {
    const user = await createUserWithPassword();
    const browser = await signedInBrowser(user.email);
    const ip = randomIp();
    const guess = (currentPassword: string) => ({ currentPassword, newPassword: `${TEST_PASSWORD} renewed` });
    // Signed out, so the first nine cost no password hashing.
    const signedOut = await statuses(9, () => new Browser().postToBetterAuth("/change-password", guess("not the password"), ip));
    expect(signedOut.statuses).toEqual(Array<number>(9).fill(401));
    const tenth = await browser.postToBetterAuth("/change-password", guess("not the password"), ip);
    expect([tenth.status, await codeOf(tenth)]).toEqual([400, "INVALID_PASSWORD"]);

    const limited = await browser.postToBetterAuth("/change-password", guess(TEST_PASSWORD), ip);

    expect(limited.status).toBe(429);
    // The route handler, not used here, would add the standard header.
    expect(Number(limited.headers.get("X-Retry-After"))).toBeGreaterThan(10);
  });

  it("allows starting the setup 5 times per user from any IP, right or wrong password", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const browser = await signedInBrowser(admin.email);
    const wrong = await statuses(5, () => browser.post("/two-factor/enable", { password: "not the password" }));
    expect(wrong.statuses).toEqual([400, 400, 400, 400, 400]);

    const limited = await browser.post("/two-factor/enable", { password: TEST_PASSWORD });

    expect(limited.status).toBe(429);
    expect(Number(limited.headers.get("Retry-After"))).toBeGreaterThan(10);
    expect(await db.twoFactor.count()).toBe(0);
  });

  it("shares that limit with our own actions, whose auth.api call doesn't count a second time", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN" });
    const browser = await signedInBrowser(admin.email);
    for (let i = 0; i < 5; i++) expect((await rateLimit("twoFactorChange", admin.id)).success).toBe(true);

    expect((await browser.post("/two-factor/enable", { password: TEST_PASSWORD })).status).toBe(429);
    await expect(
      auth.api.enableTwoFactor({ headers: browser.headers(), body: { password: TEST_PASSWORD } }),
    ).resolves.toMatchObject({ method: "totp" });
  });
});

describe("audit rows", () => {
  it("hold no secret, code, email, name or address", async () => {
    const admin = await createUserWithPassword({ role: "ADMIN", name: "Ada Auditable" });
    const setupBrowser = await signedInBrowser(admin.email);
    const { totpURI, recoveryCodes } = await startSetup(setupBrowser);
    const ip = randomIp();
    expect((await confirmSetup(setupBrowser, totpURI, await currentCode(admin.id), ip)).status).toBe(200);
    const browser = await challengedBrowser(admin.email);
    expect((await browser.post("/two-factor/verify-backup-code", { code: recoveryCodes[0] }, ip)).status).toBe(200);

    const rows = await db.auditLog.findMany({ orderBy: { createdAt: "asc" } });
    expect(rows.map(({ action }) => action)).toEqual(["user.two_factor_enabled", "user.recovery_code_used"]);
    expect(rows.map(({ details }) => details)).toEqual([{}, { during: "sign_in" }]);
    const written = JSON.stringify(rows.map(({ action, targetType, details, ipHash }) => ({ action, targetType, details, ipHash })));
    const stored = await db.twoFactor.findUniqueOrThrow({ where: { userId: admin.id } });
    for (const secret of [await appSecret(admin.id), stored.secret, ...recoveryCodes, admin.email, admin.name, ip]) {
      expect(written).not.toContain(secret);
    }
  });
});
