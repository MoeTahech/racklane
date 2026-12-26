import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { CHANGE_UNKNOWN_MESSAGE, NEW_CODES_UNKNOWN_MESSAGE, RATE_LIMITED_MESSAGE } from "@/lib/auth/client-errors";
import { auth } from "@/lib/auth/server";
import { getSessionUser, requireRole, requireUser } from "@/lib/auth/session";
import type { CodeMethod } from "@/lib/auth/schemas";
import { keyedHash } from "@/lib/crypto";
import { db } from "@/lib/db";
import type { AuditEntry } from "@/lib/services/audit";
import { resetDatabase } from "../../../../tests/support/database";
import { createUser } from "../../../../tests/support/factories";
import {
  appSecret,
  Browser,
  confirmSetup,
  createAdminWithTwoFactor,
  currentCode,
  randomIp,
  signInWithPassword,
  startSetup,
  TEST_PASSWORD,
  wrongAppCode,
} from "../../../../tests/support/two-factor";
import { changeAppAction, newRecoveryCodesAction, turnOffAction } from "./actions";

const page = vi.hoisted(() => ({ headers: new Headers() }));
const cache = vi.hoisted(() => ({ refresh: vi.fn(), revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn() }));
const auditFailure = vi.hoisted(() => ({ action: null as string | null }));

vi.mock("next/headers", () => ({ headers: async () => page.headers }));
vi.mock("next/cache", () => ({ io: async () => {}, cacheLife: () => {}, ...cache }));

/** For `auditFailure.action` the insert itself fails (an unknown actor), so the database aborts the transaction. */
vi.mock("@/lib/services/audit", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/services/audit")>();
  return {
    ...actual,
    audit: (tx: Parameters<typeof actual.audit>[0], entry: AuditEntry) =>
      actual.audit(tx, entry.action === auditFailure.action ? { ...entry, actorId: "no-such-user" } : entry),
  };
});

const DAY = 24 * 60 * 60_000;
const WRONG_PASSWORD = "not the password";
const WRONG_RECOVERY_CODE = "AAAAA-00000";

const ACTIONS = [
  { name: "turn off", run: turnOffAction, during: "turn_off", done: "off" },
  { name: "new recovery codes", run: newRecoveryCodesAction, during: "new_codes", done: "codes" },
  { name: "change app", run: changeAppAction, during: "change_app", done: "app" },
] as const;

type Action = (typeof ACTIONS)[number]["run"];

/** Everything the server or Better Auth printed, which must hold no secret. */
let logged: unknown[][] = [];

beforeAll(async () => {
  // Better Auth starts up on first use; without this the first test pays for it.
  await auth.$context;
});

beforeEach(async () => {
  await resetDatabase();
  logged = [];
  for (const method of ["log", "info", "warn", "error"] as const) {
    vi.spyOn(console, method).mockImplementation((...args: unknown[]) => void logged.push(args));
  }
});

afterEach(() => {
  auditFailure.action = null;
  // Nothing may render the page again while a new key or new codes are on screen.
  for (const update of Object.values(cache)) expect(update).not.toHaveBeenCalled();
  vi.restoreAllMocks();
});

type Fields = { password?: string; code: string; method?: CodeMethod };

/** Submits the form from this browser. */
function submit<A extends Action>(browser: Browser, action: A, { password = TEST_PASSWORD, code, method = "app" }: Fields, ip?: string) {
  page.headers = browser.headers(ip);
  const formData = new FormData();
  formData.set("password", password);
  formData.set("code", code);
  formData.set("method", method);
  return action(formData) as ReturnType<A>;
}

async function recoveryCodesOf(userId: string): Promise<string[]> {
  return (await auth.api.viewBackupCodes({ body: { userId } })).backupCodes as string[];
}

/** All that a refused change must leave as it was. */
async function state(userId: string) {
  const [user, twoFactor, sessions, auditRows] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId } }),
    db.twoFactor.findUnique({ where: { userId } }),
    db.session.findMany({ where: { userId }, orderBy: { id: "asc" } }),
    db.auditLog.findMany({ orderBy: { id: "asc" } }),
  ]);
  return { user, twoFactor, sessions, auditRows };
}

async function auditSince(before: { auditRows: { id: string }[] }) {
  const known = new Set(before.auditRows.map(({ id }) => id));
  const rows = await db.auditLog.findMany({ orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
  return rows.filter(({ id }) => !known.has(id));
}

/** A new browser past the password step, about to enter a code. */
async function challengedBrowser(email: string): Promise<Browser> {
  const browser = new Browser();
  expect(await (await signInWithPassword(browser, email)).json()).toMatchObject({ twoFactorRedirect: true });
  return browser;
}

/** Another admin keeps the last-admin guard happy. */
async function demote(userId: string, role: "MEMBER" | "TRAINER" = "MEMBER") {
  await createUser({ role: "ADMIN" });
  await db.user.update({ where: { id: userId }, data: { role } });
}

describe.each(ACTIONS)("$name: the checks before the change", ({ run, during, done }) => {
  it("needs a session made by the code step", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const code = await currentCode(user.id);
    // Better Auth itself would accept this session, like one from a sign-in that overlapped the setup.
    await db.session.updateMany({ data: { twoFactorVerified: false } });
    const before = await state(user.id);

    expect(await submit(new Browser(), run, { code })).toEqual({ status: "reload" });
    expect(await submit(browser, run, { code })).toEqual({ status: "reload" });

    expect(await state(user.id)).toEqual(before);
  });

  it("refuses a wrong password before the code, and spends no recovery code", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const before = await state(user.id);

    for (const fields of [
      { code: recoveryCodes[0], method: "recovery" },
      { code: await currentCode(user.id), method: "app" },
      // With both wrong only the password is reported: the code was never looked at.
      { code: WRONG_RECOVERY_CODE, method: "recovery" },
    ] as const) {
      expect(await submit(browser, run, { password: WRONG_PASSWORD, ...fields })).toEqual({
        status: "error",
        fieldErrors: { password: "Incorrect password." },
      });
    }

    expect(await state(user.id)).toEqual(before);
    expect(await recoveryCodesOf(user.id)).toEqual(recoveryCodes);
  });

  it("refuses a wrong code of either kind", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const before = await state(user.id);

    expect(await submit(browser, run, { code: await wrongAppCode(user.id) })).toEqual({
      status: "error",
      fieldErrors: { code: expect.stringMatching(/isn't right/) as string },
    });
    expect(await submit(browser, run, { code: WRONG_RECOVERY_CODE, method: "recovery" })).toEqual({
      status: "error",
      fieldErrors: { code: expect.stringMatching(/already used/) as string },
    });

    expect(await state(user.id)).toEqual(before);
    expect(await recoveryCodesOf(user.id)).toEqual(recoveryCodes);
  });

  it("asks again for a missing password or a malformed code", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const before = await state(user.id);
    expect(await submit(browser, run, { password: "", code: "12345" })).toEqual({
      status: "error",
      fieldErrors: { password: "Enter your password", code: "Enter the 6 digits your app shows" },
    });
    expect(await state(user.id)).toEqual(before);
  });

  it("stops after 5 tries, even with everything right, and then spends no recovery code", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    // Starting the setup was the first of the five.
    for (let i = 0; i < 4; i++) {
      expect(await submit(browser, run, { password: WRONG_PASSWORD, code: "123456" })).toHaveProperty("fieldErrors.password");
    }
    const before = await state(user.id);

    const limited = await submit(browser, run, { code: recoveryCodes[0], method: "recovery" });

    expect(limited).toEqual({ status: "error", message: RATE_LIMITED_MESSAGE });
    // The limit comes before the password too: a wrong one isn't told apart any more.
    expect(await submit(browser, run, { password: WRONG_PASSWORD, code: "123456" })).toEqual(limited);
    expect(await state(user.id)).toEqual(before);
    expect(await recoveryCodesOf(user.id)).toEqual(recoveryCodes);
  });

  it("accepts a recovery code instead, spends it and records that first", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const before = await state(user.id);
    const ip = randomIp();

    expect(await submit(browser, run, { code: recoveryCodes[0], method: "recovery" }, ip)).toMatchObject({ status: done });

    const [used, ...changes] = await auditSince(before);
    expect(used).toMatchObject({
      action: "user.recovery_code_used",
      actorId: user.id,
      targetId: user.id,
      details: { during },
      ipHash: keyedHash("ip", ip),
    });
    expect(changes).toHaveLength(1);
  });

  it("changes nothing when the used recovery code can't be recorded; the code is spent", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const before = await state(user.id);
    auditFailure.action = "user.recovery_code_used";

    expect(await submit(browser, run, { code: recoveryCodes[0], method: "recovery" })).toEqual({
      status: "error",
      message: during === "new_codes" ? NEW_CODES_UNKNOWN_MESSAGE : CHANGE_UNKNOWN_MESSAGE,
    });

    const after = await state(user.id);
    expect(after.user).toEqual(before.user);
    expect(after.sessions).toEqual(before.sessions);
    expect(after.auditRows).toEqual(before.auditRows);
    expect(after.twoFactor).toMatchObject({ secret: before.twoFactor!.secret, verified: true });
    expect(await recoveryCodesOf(user.id)).toEqual(recoveryCodes.slice(1));
  });

  it("doesn't extend the session, whose cookie would render the page again", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    // Older than a day, so the next ordinary read extends it.
    const expiresAt = new Date(Date.now() + 5 * DAY);
    await db.session.updateMany({ data: { expiresAt } });

    expect(await submit(browser, run, { code: await currentCode(user.id) })).toMatchObject({ status: done });
    expect((await db.session.findFirstOrThrow({ where: { userId: user.id } })).expiresAt).toEqual(expiresAt);

    page.headers = browser.headers();
    expect(await getSessionUser()).toMatchObject({ id: user.id });
    expect((await db.session.findFirstOrThrow({ where: { userId: user.id } })).expiresAt.getTime()).toBeGreaterThan(expiresAt.getTime());
  });

  it("puts no key, code, password or personal data in an audit row or a log, not even when it fails", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const oldKey = await appSecret(user.id);
    const appCode = await currentCode(user.id);
    auditFailure.action = during === "new_codes" ? "user.recovery_codes_regenerated" : "user.two_factor_disabled";
    expect(await submit(browser, run, { code: appCode })).toMatchObject({ status: "error" });
    auditFailure.action = null;
    const [code] = await recoveryCodesOf(user.id);
    const ip = randomIp();
    const result = await submit(browser, run, { code, method: "recovery" }, ip);
    expect(result).toMatchObject({ status: done });

    const secrets = [TEST_PASSWORD, oldKey, appCode, code, ...recoveryCodes, user.email, user.name, ip, "otpauth"];
    if ("recoveryCodes" in result) secrets.push(...result.recoveryCodes);
    if (result.status === "app") secrets.push(await appSecret(user.id));
    const rows = await db.auditLog.findMany();
    expect(rows.length).toBeGreaterThanOrEqual(3);
    const written = JSON.stringify(rows.map(({ action, targetType, details, ipHash }) => ({ action, targetType, details, ipHash })));
    expect(logged.length).toBeGreaterThan(0);
    const printed = logged.flat().map((value) => (value instanceof Error ? `${value.stack}` : JSON.stringify(value))).join("\n");
    for (const secret of secrets) {
      expect(written).not.toContain(secret);
      expect(printed).not.toContain(secret);
    }
  });
});

describe.each(ACTIONS.filter(({ during }) => during !== "new_codes"))("$name: the user's sessions", ({ run, done }) => {
  it("ends the password-only session and keeps the current and other verified ones", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const signIn = async () => {
      const next = await challengedBrowser(user.email);
      expect((await next.post("/two-factor/verify-totp", { code: await currentCode(user.id) })).status).toBe(200);
      return next;
    };
    const passwordOnly = await signIn();
    const { id } = await db.session.findFirstOrThrow({ where: { userId: user.id }, orderBy: { createdAt: "desc" } });
    await db.session.update({ where: { id }, data: { twoFactorVerified: false } });
    const verified = await signIn();
    const userIn = (from: Browser) => {
      page.headers = from.headers();
      return getSessionUser();
    };

    expect(await submit(browser, run, { code: await currentCode(user.id) })).toMatchObject({ status: done });

    expect(await userIn(passwordOnly)).toBeNull();
    expect(await db.session.findUnique({ where: { id } })).toBeNull();
    expect(await userIn(browser)).toMatchObject({ id: user.id, twoFactorEnabled: false });
    expect(await userIn(verified)).toMatchObject({ id: user.id, twoFactorEnabled: false });
  });
});

describe("turning off", () => {
  it("removes the app and the recovery codes, records it, and the password alone signs in again", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const before = await state(user.id);
    const ip = randomIp();

    expect(await submit(browser, turnOffAction, { code: await currentCode(user.id) }, ip)).toEqual({ status: "off" });

    const after = await state(user.id);
    expect(after.user.twoFactorEnabled).toBe(false);
    expect(after.twoFactor).toBeNull();
    expect(after.sessions).toEqual(before.sessions);
    expect(await auditSince(before)).toEqual([
      expect.objectContaining({
        action: "user.two_factor_disabled",
        actorId: user.id,
        targetId: user.id,
        details: { reason: "turned_off" },
        ipHash: keyedHash("ip", ip),
      }),
    ]);
    const next = new Browser();
    expect(await (await signInWithPassword(next, user.email)).json()).not.toHaveProperty("twoFactorRedirect");
    page.headers = next.headers();
    expect(await getSessionUser()).toMatchObject({ id: user.id, twoFactorEnabled: false });
  });

  it("leaves everything on when the audit row can't be written", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const before = await state(user.id);
    auditFailure.action = "user.two_factor_disabled";

    expect(await submit(browser, turnOffAction, { code: await currentCode(user.id) })).toEqual({
      status: "error",
      message: CHANGE_UNKNOWN_MESSAGE,
    });

    expect(await state(user.id)).toEqual(before);
    expect(logged).toEqual([["[two-factor] turn_off failed", { name: expect.any(String) as string, code: "P2003" }]]);
  });

  it("loads the page again when it is off already", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const code = await currentCode(user.id);
    expect(await submit(browser, turnOffAction, { code })).toEqual({ status: "off" });
    expect(await submit(browser, turnOffAction, { code })).toEqual({ status: "reload" });
  });
});

describe("new recovery codes", () => {
  it("replaces all codes: a new one signs in, an old one doesn't", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const before = await state(user.id);

    const result = await submit(browser, newRecoveryCodesAction, { code: await currentCode(user.id) });

    if (result.status !== "codes") throw new Error(`Unexpected ${result.status}`);
    expect(new Set([...recoveryCodes, ...result.recoveryCodes]).size).toBe(20);
    expect(await auditSince(before)).toEqual([
      expect.objectContaining({ action: "user.recovery_codes_regenerated", actorId: user.id, targetId: user.id, details: {} }),
    ]);
    expect((await state(user.id)).user.twoFactorEnabled).toBe(true);
    const next = await challengedBrowser(user.email);
    expect((await next.post("/two-factor/verify-backup-code", { code: recoveryCodes[0] })).status).toBe(401);
    expect((await next.post("/two-factor/verify-backup-code", { code: result.recoveryCodes[0] })).status).toBe(200);
  });

  it("shows none when they can't be recorded, and says the old ones are gone", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    auditFailure.action = "user.recovery_codes_regenerated";

    const result = await submit(browser, newRecoveryCodesAction, { code: await currentCode(user.id) });

    expect(result).toEqual({ status: "error", message: expect.stringMatching(/^Your old recovery codes no longer work/) as string });
    const stored = await recoveryCodesOf(user.id);
    expect(stored).not.toEqual(recoveryCodes);
    expect(stored.some((code) => JSON.stringify(result).includes(code))).toBe(false);
  });
});

describe("changing the app", () => {
  it("returns a new key and leaves two-factor off until the new app is confirmed", async () => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    const before = await state(user.id);
    const oldKey = await appSecret(user.id);
    const oldCode = await currentCode(user.id);

    const result = await submit(browser, changeAppAction, { code: oldCode });

    if (result.status !== "app") throw new Error(`Unexpected ${result.status}`);
    expect(result.totpURI).toMatch(/^otpauth:\/\/totp\//);
    expect(await appSecret(user.id)).not.toBe(oldKey);
    expect(new Set([...recoveryCodes, ...result.recoveryCodes]).size).toBe(20);
    const during = await state(user.id);
    expect(during.user.twoFactorEnabled).toBe(false);
    expect(during.twoFactor?.verified).toBe(false);
    expect(await auditSince(before)).toEqual([
      expect.objectContaining({ action: "user.two_factor_disabled", actorId: user.id, details: { reason: "change_app" } }),
    ]);

    expect((await confirmSetup(browser, result.totpURI, await currentCode(user.id))).status).toBe(200);
    expect(await state(user.id)).toMatchObject({
      user: { twoFactorEnabled: true },
      twoFactor: { verified: true },
      sessions: [{ twoFactorVerified: true }],
    });
    const next = await challengedBrowser(user.email);
    expect((await next.post("/two-factor/verify-backup-code", { code: recoveryCodes[0] })).status).toBe(401);
    expect((await next.post("/two-factor/verify-backup-code", { code: result.recoveryCodes[0] })).status).toBe(200);
  });

  it("takes the admin power away until the new app is confirmed, and keeps the account open", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    page.headers = browser.headers();
    expect(await requireRole("ADMIN")).toMatchObject({ id: user.id });

    const result = await submit(browser, changeAppAction, { code: await currentCode(user.id) });
    if (result.status !== "app") throw new Error(`Unexpected ${result.status}`);
    page.headers = browser.headers();
    await expect(requireRole("ADMIN")).rejects.toMatchObject({ code: "TWO_FACTOR_REQUIRED" });
    expect(await requireUser()).toMatchObject({ id: user.id, twoFactorEnabled: false });

    expect((await confirmSetup(browser, result.totpURI, await currentCode(user.id))).status).toBe(200);
    page.headers = browser.headers();
    expect(await requireRole("ADMIN")).toMatchObject({ id: user.id });
  });

  it("says the old app is removed when the new setup can't start, and the setup can be started again", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const { adapter } = await auth.$context;
    const create = vi.spyOn(adapter, "create").mockRejectedValueOnce(new Error(`could not write ${TEST_PASSWORD}`));

    expect(await submit(browser, changeAppAction, { code: await currentCode(user.id) })).toEqual({ status: "removed" });

    expect(create).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ model: "twoFactor" }));
    expect(await state(user.id)).toMatchObject({ user: { twoFactorEnabled: false }, twoFactor: null });
    expect(JSON.stringify(logged)).not.toContain(TEST_PASSWORD);
    expect((await startSetup(browser)).recoveryCodes).toHaveLength(10);
  });

  it("keeps the old app when turning it off fails", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    const before = await state(user.id);
    auditFailure.action = "user.two_factor_disabled";
    expect(await submit(browser, changeAppAction, { code: await currentCode(user.id) })).toMatchObject({ status: "error" });
    expect(await state(user.id)).toEqual(before);
  });
});

describe("someone who lost the admin role", () => {
  it.each(["MEMBER", "TRAINER"] as const)("can't change the app as a %s, and loses no recovery code trying", async (role) => {
    const { user, browser, recoveryCodes } = await createAdminWithTwoFactor();
    await demote(user.id, role);
    const before = await state(user.id);

    expect(await submit(browser, changeAppAction, { code: recoveryCodes[0], method: "recovery" })).toEqual({
      status: "error",
      message: "Only admins can change the authenticator app.",
    });

    expect(await state(user.id)).toEqual(before);
  });

  it("can still get new recovery codes and turn it off", async () => {
    const { user, browser } = await createAdminWithTwoFactor();
    await demote(user.id);
    expect(await submit(browser, newRecoveryCodesAction, { code: await currentCode(user.id) })).toMatchObject({ status: "codes" });
    expect(await submit(browser, turnOffAction, { code: await currentCode(user.id) })).toEqual({ status: "off" });
    expect((await state(user.id)).twoFactor).toBeNull();
  });
});

describe("the limit", () => {
  it("is one budget for the three actions and for starting the setup", async () => {
    // The setup below is the first of the five.
    const { user, browser } = await createAdminWithTwoFactor();
    const wrong = { password: WRONG_PASSWORD, code: "123456" };
    expect(await submit(browser, turnOffAction, wrong)).toHaveProperty("fieldErrors");
    expect(await submit(browser, newRecoveryCodesAction, wrong)).toHaveProperty("fieldErrors");
    // Starting the new setup inside this action doesn't count a second time.
    expect(await submit(browser, changeAppAction, { code: await currentCode(user.id) })).toMatchObject({ status: "app" });
    expect((await browser.post("/two-factor/enable", { password: WRONG_PASSWORD })).status).toBe(400);

    expect((await browser.post("/two-factor/enable", { password: TEST_PASSWORD })).status).toBe(429);
  });
});
