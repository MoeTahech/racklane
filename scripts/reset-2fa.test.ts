import { beforeEach, describe, expect, it } from "vitest";
import { createGuards } from "@/lib/auth/guards";
import { auth } from "@/lib/auth/server";
import { db } from "@/lib/db";
import { resetTwoFactor } from "@/lib/services/two-factor";
import { resetDatabase } from "../tests/support/database";
import { createUser } from "../tests/support/factories";
import { sessionUser } from "../tests/support/session-user";
import {
  Browser,
  createAdminWithTwoFactor,
  currentCode,
  signedInBrowser,
  signInWithPassword,
} from "../tests/support/two-factor";
import { databaseTarget, NEXT_STEPS, runResetTwoFactor } from "./reset-2fa-flow";

const DATABASE_URL = "postgresql://owner:s3cret-password@db.example.com:5432/ignored?sslmode=require";

beforeEach(async () => {
  await resetDatabase();
});

/** Answers the questions in order and keeps what was asked and printed. */
async function run(...answers: string[]) {
  const printed: string[] = [];
  const asked: string[] = [];
  const reset = await runResetTwoFactor(
    {
      ask: async (question) => {
        asked.push(question);
        const answer = answers.shift();
        if (answer === undefined) throw new Error(`Unexpected question: ${question}`);
        return answer;
      },
      print: (line) => printed.push(line),
    },
    DATABASE_URL,
  );
  return { reset, printed, asked };
}

async function databaseName() {
  const [{ name }] = await db.$queryRaw<{ name: string }[]>`SELECT current_database()::text AS name`;
  return name;
}

async function state(userId: string) {
  const [user, secrets, sessions, verifications, auditRows] = await Promise.all([
    db.user.findUniqueOrThrow({ where: { id: userId } }),
    db.twoFactor.count({ where: { userId } }),
    db.session.count({ where: { userId } }),
    db.verification.count({ where: { value: userId } }),
    db.auditLog.count({ where: { action: "user.two_factor_reset" } }),
  ]);
  return { enabled: user.twoFactorEnabled, secrets, sessions, verifications, auditRows };
}

/** An admin with two-factor on, signed in, with a code-step challenge and a password-reset link open. */
async function lockedOutAdmin() {
  const admin = await createAdminWithTwoFactor();
  const pending = new Browser();
  expect((await signInWithPassword(pending, admin.user.email)).status).toBe(200);
  expect((await new Browser().post("/request-password-reset", { email: admin.user.email })).status).toBe(200);
  return { ...admin, pending };
}

describe("databaseTarget", () => {
  it.each([
    ["postgresql://owner:s3cret@ep-x.neon.tech/fitgate?sslmode=require", "fitgate on ep-x.neon.tech"],
    ["postgres://owner:s3cret@localhost:5433/fitgate", "fitgate on localhost:5433"],
    ["postgresql://owner:s3cret@ignored/fitgate?host=db.internal", "fitgate on db.internal"],
  ])("names only the host and database of %s", (url, target) => {
    expect(databaseTarget(url, "fitgate")).toBe(target);
  });
});

describe("auth:reset-2fa", () => {
  it("names the database first, then the user, and resets only that user", async () => {
    const bystander = await lockedOutAdmin();
    const { user, pending } = await lockedOutAdmin();
    const before = await state(user.id);
    expect(before).toMatchObject({ enabled: true, secrets: 1, sessions: 1, verifications: 2, auditRows: 0 });
    const bystanderBefore = await state(bystander.user.id);

    const { reset, printed, asked } = await run(`  ${user.email.toUpperCase()} `, user.email);

    expect(reset).toBe(true);
    expect(printed[0]).toBe(`Database: ${await databaseName()} on db.example.com:5432`);
    expect(printed.join("\n")).not.toMatch(/owner|s3cret/);
    expect(asked).toEqual(["Email: ", "Type the email again to reset: "]);
    expect(printed).toEqual(expect.arrayContaining([`Name: ${user.name}`, "Role: ADMIN"]));
    expect(printed.slice(-2)).toEqual([...NEXT_STEPS]);

    expect(await state(user.id)).toEqual({ enabled: false, secrets: 0, sessions: 0, verifications: 0, auditRows: 1 });
    expect(await state(bystander.user.id)).toEqual({ ...bystanderBefore, auditRows: 1 });

    const row = await db.auditLog.findFirstOrThrow({ where: { action: "user.two_factor_reset" } });
    expect(row).toMatchObject({ actorId: null, targetType: "user", targetId: user.id, details: { via: "script" }, ipHash: null });

    const refused = await pending.post("/two-factor/verify-totp", { code: "000000" });
    expect(refused.status).toBe(401);
    expect(await refused.json()).toMatchObject({ code: "INVALID_TWO_FACTOR_COOKIE" });
  });

  it("leaves password sign-in without a code, and without admin power", async () => {
    const { user } = await lockedOutAdmin();
    await run(user.email, user.email);

    const browser = await signedInBrowser(user.email);
    const session = await auth.api.getSession({ headers: browser.headers() });
    expect(session?.user.id).toBe(user.id);
    const row = await db.user.findUniqueOrThrow({ where: { id: user.id } });
    const { requireRole } = createGuards(async () => sessionUser(row));
    await expect(requireRole("ADMIN")).rejects.toMatchObject({ code: "TWO_FACTOR_REQUIRED" });
  });

  it("works when the secret can't be read, as after a change of BETTER_AUTH_SECRET", async () => {
    const { user } = await createAdminWithTwoFactor();
    await db.twoFactor.update({ where: { userId: user.id }, data: { secret: "unreadable", backupCodes: "unreadable" } });
    await expect(currentCode(user.id)).rejects.toThrow();

    expect((await run(user.email, user.email)).reset).toBe(true);
    expect(await state(user.id)).toMatchObject({ enabled: false, secrets: 0, sessions: 0 });
  });

  it("changes nothing when the second email doesn't match", async () => {
    const { user } = await lockedOutAdmin();
    const before = await state(user.id);

    const { reset, printed } = await run(user.email, "someone@example.com");

    expect(reset).toBe(false);
    expect(printed.at(-1)).toBe("The emails don't match. Nothing was changed.");
    expect(await state(user.id)).toEqual(before);
  });

  it("changes nothing for an unknown email, and asks only once", async () => {
    const { user } = await lockedOutAdmin();
    const before = await state(user.id);

    const { reset, printed, asked } = await run("nobody@example.com");

    expect(reset).toBe(false);
    expect(asked).toHaveLength(1);
    expect(printed.at(-1)).toBe("No user has that email. Nothing was changed.");
    expect(await state(user.id)).toEqual(before);
  });

  it("changes nothing when two-factor is off", async () => {
    const user = await createUser({ role: "ADMIN", twoFactorEnabled: false });
    await db.session.create({
      data: { id: "open-session", token: "open-token", userId: user.id, expiresAt: new Date(Date.now() + 60_000) },
    });

    const { reset, printed, asked } = await run(user.email);

    expect(reset).toBe(false);
    expect(asked).toHaveLength(1);
    expect(printed.at(-1)).toBe("Two-factor sign-in is not on for that user. Nothing was changed.");
    expect(await state(user.id)).toEqual({ enabled: false, secrets: 0, sessions: 1, verifications: 0, auditRows: 0 });
  });

  it("resets once when two runs overlap", async () => {
    const { user } = await createAdminWithTwoFactor();
    const reset = () => resetTwoFactor({ userId: user.id, now: new Date() });

    const results = await Promise.allSettled([reset(), reset()]);

    expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await state(user.id)).toMatchObject({ enabled: false, auditRows: 1 });
  });

  it("keeps everything when the audit row can't be written", async () => {
    const { user } = await lockedOutAdmin();
    const before = await state(user.id);
    await db.$executeRaw`ALTER TABLE audit_logs ADD CONSTRAINT no_reset CHECK (action <> 'user.two_factor_reset') NOT VALID`;
    try {
      await expect(run(user.email, user.email)).rejects.toThrow();
      expect(await state(user.id)).toEqual(before);
    } finally {
      await db.$executeRaw`ALTER TABLE audit_logs DROP CONSTRAINT no_reset`;
    }
  });
});
