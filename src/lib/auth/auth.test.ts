import { createHash, randomInt, randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/auth/[...all]/route";
import { CLIENT_IP_HEADER } from "@/lib/client-ip";
import { db } from "@/lib/db";
import { env } from "@/lib/env";
import { verificationCallbackURL } from "./redirect";
import { auth } from "./server";
import { resetDatabase } from "../../../tests/support/database";
import { deleteMessages, findMessages, readMessageText, waitForMessages } from "../../../tests/support/mailpit";
import { pwned } from "../../../tests/support/outbound-fetch";

const PASSWORD = "correct horse battery";
const createdEmails: string[] = [];

function randomIp(): string {
  return `10.${randomInt(256)}.${randomInt(256)}.${randomInt(1, 255)}`;
}

function uniqueEmail(): string {
  const email = `auth-${randomUUID()}@example.test`;
  createdEmails.push(email);
  return email;
}

function postRequest(path: string, body: Record<string, unknown>, ip = randomIp(), cookie?: string): Request {
  return new Request(`${env.BETTER_AUTH_URL}/api/auth${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: env.BETTER_AUTH_URL,
      "x-forwarded-for": ip,
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify(body),
  });
}

function post(path: string, body: Record<string, unknown>, ip?: string): Promise<Response> {
  return POST(postRequest(path, body, ip));
}

async function signUpVerified(email: string, password = PASSWORD): Promise<void> {
  expect((await post("/sign-up/email", { name: "Sam", email, password })).status).toBe(200);
  await db.user.update({ where: { email }, data: { emailVerified: true } });
}

/** Every http(s) link in the email's text. */
async function linksIn(messageId: string): Promise<string[]> {
  return (await readMessageText(messageId)).match(/https?:\/\/\S+/g) ?? [];
}

/** Requests a reset for a user who already has `earlierEmails` and returns the only link in the reset email. */
async function requestResetLink(email: string, { earlierEmails = 1, ...extra }: { earlierEmails?: number; redirectTo?: string } = {}) {
  const requested = await post("/request-password-reset", { email, ...extra });
  expect(requested.status).toBe(200);
  const messages = await waitForMessages(email, earlierEmails + 1);
  const reset = messages.find((m) => /reset your/i.test(m.Subject));
  expect(reset).toBeDefined();
  const links = await linksIn(reset!.ID);
  expect(links).toHaveLength(1);
  return links[0];
}

/** The token in a reset email's link, which must have exactly the form we build. */
function resetTokenIn(link: string): string {
  const [base, rest] = link.split("/api/auth/reset-password/");
  expect(base).toBe(env.BETTER_AUTH_URL);
  expect(rest).toMatch(/^[A-Za-z0-9_-]+\?callbackURL=%2Freset-password$/);
  return rest.split("?")[0];
}

async function requestResetToken(email: string, earlierEmails = 1): Promise<string> {
  return resetTokenIn(await requestResetLink(email, { earlierEmails }));
}

/** Follows a link from an email as a browser without cookies would. */
function open(link: string): Promise<Response> {
  return GET(new Request(link, { headers: { "x-forwarded-for": randomIp() } }));
}

/** The redirect target, from either a relative or an absolute `Location`. */
function target(response: Response): URL {
  return new URL(response.headers.get("location")!, env.BETTER_AUTH_URL);
}

async function errorCode(response: Response): Promise<unknown> {
  return ((await response.json()) as { code?: unknown }).code;
}

function sha1Prefix(password: string): string {
  return createHash("sha1").update(password, "utf8").digest("hex").slice(0, 5).toUpperCase();
}

beforeAll(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await Promise.all(createdEmails.map((email) => deleteMessages(email)));
});

describe("sign-up", () => {
  it("creates an unverified MEMBER with a lowercase email and emails a verification link", async () => {
    const email = uniqueEmail();
    const response = await post("/sign-up/email", { name: "Sam", email: email.toUpperCase(), password: PASSWORD });
    expect(response.status).toBe(200);

    const user = await db.user.findUniqueOrThrow({ where: { email } });
    expect(user).toMatchObject({ role: "MEMBER", emailVerified: false });
    expect(await db.session.count({ where: { userId: user.id } })).toBe(0);

    const [message] = await waitForMessages(email);
    expect(message?.Subject).toMatch(/verify/i);
    expect(await readMessageText(message.ID)).toMatch(/\/api\/auth\/verify-email\?token=/);
  });

  it("refuses any other field, and spaces around the name, the same way for a new and an existing email", async () => {
    const existing = uniqueEmail();
    await signUpVerified(existing);
    const before = await db.user.findUniqueOrThrow({ where: { email: existing } });
    const fresh = uniqueEmail();

    for (const change of [
      { image: "https://evil.example/x.png" },
      { image: null },
      { role: "ADMIN" },
      { rememberMe: true },
      { redirectTo: "/account" },
      { name: " Sam" },
      { name: "Sam " },
      { callbackURL: 1 },
    ]) {
      const [known, unknown] = await Promise.all(
        [existing, fresh].map(async (email) => {
          const response = await post("/sign-up/email", { name: "Sam", email, password: PASSWORD, ...change });
          return { status: response.status, body: await response.json() };
        }),
      );
      expect(known, JSON.stringify(change)).toEqual(unknown);
      expect(unknown.status, JSON.stringify(change)).toBe(400);
    }
    expect(await db.user.findUnique({ where: { email: fresh } })).toBeNull();
    expect(await db.user.findUniqueOrThrow({ where: { email: existing } })).toEqual(before);
  });

  it("answers an existing email like a new one and notifies the owner", async () => {
    const email = uniqueEmail();
    const first = await post("/sign-up/email", { name: "Sam", email, password: PASSWORD });
    await waitForMessages(email, 1);

    const second = await post("/sign-up/email", { name: "Other", email, password: `${PASSWORD}!` });
    expect(second.status).toBe(first.status);
    const shape = (body: unknown) => Object.keys((body as { user?: object }).user ?? {}).sort();
    expect(shape(await second.json())).toEqual(shape(await first.json()));

    const messages = await waitForMessages(email, 2);
    expect(messages.map((m) => m.Subject)).toEqual(
      expect.arrayContaining([expect.stringMatching(/already have/i)]),
    );
    expect(await db.user.count({ where: { email } })).toBe(1);
  });

  it("rejects names that are empty or too long", async () => {
    for (const name of ["   ", "x".repeat(101)]) {
      const email = uniqueEmail();
      expect((await post("/sign-up/email", { name, email, password: PASSWORD })).status).toBe(400);
      expect(await db.user.findUnique({ where: { email } })).toBeNull();
    }
  });

  it("refuses a link in the name, for a new and an existing email, and sends no email", async () => {
    const existing = uniqueEmail();
    await signUpVerified(existing);
    await waitForMessages(existing, 1);
    const fresh = uniqueEmail();

    for (const email of [fresh, existing]) {
      const refused = await post("/sign-up/email", { name: "Claim your prize https://evil.example/win", email, password: PASSWORD });
      expect(refused.status).toBe(400);
    }
    expect(await db.user.findUnique({ where: { email: fresh } })).toBeNull();

    // An accepted sign-up afterwards: once its email is there, one from the refused tries would be too.
    const marker = uniqueEmail();
    expect((await post("/sign-up/email", { name: "Sam", email: marker, password: PASSWORD })).status).toBe(200);
    expect(await waitForMessages(marker, 1)).toHaveLength(1);
    expect(await findMessages(fresh)).toEqual([]);
    expect((await findMessages(existing)).map((m) => m.Subject)).toEqual([expect.stringMatching(/verify/i)]);
  });

  it("rejects passwords shorter than 10 characters", async () => {
    const response = await post("/sign-up/email", { name: "Sam", email: uniqueEmail(), password: "short-pw" });
    expect(response.status).toBe(400);
  });
});

describe("sign-in", () => {
  it("refuses unverified users", async () => {
    const email = uniqueEmail();
    await post("/sign-up/email", { name: "Sam", email, password: PASSWORD });
    const response = await post("/sign-in/email", { email, password: PASSWORD });
    expect(response.status).toBe(403);
  });

  it("limits attempts per IP and email with a Retry-After header", async () => {
    const ip = randomIp();
    const email = uniqueEmail();
    const statuses: number[] = [];
    let limited: Response | undefined;
    for (let i = 0; i < 6; i++) {
      const response = await post("/sign-in/email", { email, password: "wrong password!" }, ip);
      statuses.push(response.status);
      if (response.status === 429) limited = response;
    }
    expect(statuses.slice(0, 5).every((status) => status === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
    expect(Number(limited?.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
});

describe("password reset", () => {
  it("stores the token hashed, revokes sessions, and is single use", async () => {
    const email = uniqueEmail();
    await signUpVerified(email);
    expect((await post("/sign-in/email", { email, password: PASSWORD })).status).toBe(200);
    const { id: userId } = await db.user.findUniqueOrThrow({ where: { email } });
    expect(await db.session.count({ where: { userId } })).toBe(1);

    const token = await requestResetToken(email);

    const rows = await db.verification.findMany();
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.identifier).not.toContain(token);
      expect(row.value).not.toContain(token);
    }

    const newPassword = `${PASSWORD} renewed`;
    expect((await post("/reset-password", { token, newPassword })).status).toBe(200);
    expect(await db.session.count({ where: { userId } })).toBe(0);
    expect((await post("/reset-password", { token, newPassword: `${newPassword}!` })).status).toBe(400);
    expect((await post("/sign-in/email", { email, password: newPassword })).status).toBe(200);
  });

  it.each([undefined, "https://evil.example/steal", "/account?next=x"])(
    "opens our reset page without using up the token, whatever redirectTo is (%s)",
    async (redirectTo) => {
      const email = uniqueEmail();
      await signUpVerified(email);
      const link = await requestResetLink(email, { redirectTo });
      const token = resetTokenIn(link);

      for (let i = 0; i < 2; i++) {
        const opened = await open(link);
        expect(opened.status).toBe(302);
        expect(target(opened).href).toBe(`${env.BETTER_AUTH_URL}/reset-password?token=${token}`);
      }
      expect((await post("/reset-password", { token, newPassword: `${PASSWORD} renewed` })).status).toBe(200);
    },
  );

  it("opens our reset page with an error for an unknown, expired or used link", async () => {
    const expired = `${env.BETTER_AUTH_URL}/reset-password?error=INVALID_TOKEN`;
    const email = uniqueEmail();
    await signUpVerified(email);
    const { id: userId } = await db.user.findUniqueOrThrow({ where: { email } });

    const link = await requestResetLink(email);
    expect(target(await open(link.replace("?", "x?"))).href).toBe(expired);
    expect(target(await open(link)).searchParams.has("error")).toBe(false);

    const { count } = await db.verification.updateMany({ where: { value: userId }, data: { expiresAt: new Date(Date.now() - 1000) } });
    expect(count).toBe(1);
    expect(target(await open(link)).href).toBe(expired);

    await deleteMessages(email);
    const usedLink = await requestResetLink(email, { earlierEmails: 0 });
    const used = await post("/reset-password", { token: resetTokenIn(usedLink), newPassword: `${PASSWORD} renewed` });
    expect(used.status).toBe(200);
    expect(target(await open(usedLink)).href).toBe(expired);
  });

  it("refuses a link changed to go on to another site", async () => {
    const context = await auth.$context;
    // Better Auth skips its origin check when NODE_ENV is "test".
    const { skipOriginCheck } = context;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    context.skipOriginCheck = false;
    try {
      const response = await open(`${env.BETTER_AUTH_URL}/api/auth/reset-password/abc?callbackURL=https%3A%2F%2Fevil.example`);
      expect(response.status).toBe(403);
      expect(response.headers.get("location")).toBeNull();
    } finally {
      context.skipOriginCheck = skipOriginCheck;
      error.mockRestore();
    }
  });

  it("sends 3 emails an hour per address, whose links all still work after the 4th request is refused", async () => {
    const email = uniqueEmail();
    await signUpVerified(email);
    await waitForMessages(email, 1);
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) statuses.push((await post("/request-password-reset", { email })).status);
    expect(statuses).toEqual([200, 200, 200, 429]);

    const resets = (await waitForMessages(email, 4)).filter((m) => /reset your/i.test(m.Subject));
    expect(resets).toHaveLength(3);
    for (const [index, { ID }] of resets.entries()) {
      const token = resetTokenIn((await linksIn(ID))[0]);
      expect((await post("/reset-password", { token, newPassword: `${PASSWORD} ${index}` })).status).toBe(200);
    }
  });

  it("limits an address without an account the same way", async () => {
    const email = uniqueEmail();
    const responses: Response[] = [];
    for (let i = 0; i < 4; i++) responses.push(await post("/request-password-reset", { email }));
    expect(responses.map(({ status }) => status)).toEqual([200, 200, 200, 429]);
  });
});

describe("email verification", () => {
  async function verificationLinkSentTo(email: string): Promise<string> {
    const message = (await waitForMessages(email, 1)).find((m) => /verify/i.test(m.Subject));
    const [link] = await linksIn(message!.ID);
    return link;
  }

  it("gives someone who signed up first with another person's email nothing after the owner resets", async () => {
    const email = uniqueEmail();
    const attackerPassword = "attacker chose this one";
    const ownerPassword = `${PASSWORD} of the owner`;
    const signIn = (password: string) => post("/sign-in/email", { email, password });

    expect((await post("/sign-up/email", { name: "Mallory", email, password: attackerPassword })).status).toBe(200);
    const link = await verificationLinkSentTo(email);
    expect((await post("/sign-up/email", { name: "Olive", email, password: ownerPassword })).status).toBe(200);
    await waitForMessages(email, 2);

    const verified = await open(link);
    const { id: userId, emailVerified } = await db.user.findUniqueOrThrow({ where: { email } });
    expect(emailVerified).toBe(true);
    expect(verified.headers.getSetCookie()).toEqual([]);
    expect(await db.session.count({ where: { userId } })).toBe(0);

    // The owner notices, since their own password is refused. Until they reset it, the attacker's works.
    expect((await signIn(ownerPassword)).status).toBe(401);
    const attacker = await signIn(attackerPassword);
    expect(attacker.status).toBe(200);
    const cookie = attacker.headers.getSetCookie().find((c) => c.startsWith("fitgate.session_token="))!.split(";")[0];
    const attackerSession = () => auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(await attackerSession()).toMatchObject({ user: { email } });

    const token = await requestResetToken(email, 2);
    expect((await post("/reset-password", { token, newPassword: ownerPassword })).status).toBe(200);

    expect(await attackerSession()).toBeNull();
    expect(await db.session.count({ where: { userId } })).toBe(0);
    expect((await signIn(attackerPassword)).status).toBe(401);
    expect((await signIn(ownerPassword)).status).toBe(200);
  });

  it("returns to /verify-email with `next`, and with an error for a bad link", async () => {
    const email = uniqueEmail();
    const callbackURL = verificationCallbackURL("/invite/membership/abc");
    await post("/sign-up/email", { name: "Sam", email, password: PASSWORD, callbackURL });
    const link = await verificationLinkSentTo(email);

    const failed = target(await open(link.replace("token=", "token=x")));
    expect(failed.pathname).toBe("/verify-email");
    expect(failed.searchParams.get("error")).toBe("INVALID_TOKEN");

    const verified = target(await open(link));
    expect(verified.pathname + verified.search).toBe(callbackURL);
  });

  it("returns to /verify-email from the email a refused sign-in sends", async () => {
    const email = uniqueEmail();
    await post("/sign-up/email", { name: "Sam", email, password: PASSWORD });
    await waitForMessages(email, 1);
    await deleteMessages(email);

    expect((await post("/sign-in/email", { email, password: PASSWORD })).status).toBe(403);

    const verified = target(await open(await verificationLinkSentTo(email)));
    expect(verified.pathname + verified.search).toBe(verificationCallbackURL("/account"));
  });
});

describe("sign-out", () => {
  it("deletes the database session and expires the session cookie", async () => {
    const email = uniqueEmail();
    await post("/sign-up/email", { name: "Sam", email, password: PASSWORD });
    await db.user.update({ where: { email }, data: { emailVerified: true } });
    const signIn = await post("/sign-in/email", { email, password: PASSWORD });
    const sessionCookie = signIn.headers.getSetCookie().find((c) => c.startsWith("fitgate.session_token="));
    expect(sessionCookie).toBeDefined();
    const { id: userId } = await db.user.findUniqueOrThrow({ where: { email } });
    expect(await db.session.count({ where: { userId } })).toBe(1);

    const response = await POST(
      new Request(`${env.BETTER_AUTH_URL}/api/auth/sign-out`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          origin: env.BETTER_AUTH_URL,
          "x-forwarded-for": randomIp(),
          cookie: sessionCookie!.split(";")[0],
        },
        body: "{}",
      }),
    );

    expect(response.status).toBe(200);
    expect(await db.session.count({ where: { userId } })).toBe(0);
    const cleared = response.headers.getSetCookie().find((c) => c.startsWith("fitgate.session_token="));
    expect(cleared).toMatch(/Max-Age=0/i);
  });
});

describe("per-IP limits", () => {
  it("reads the client IP from the same header as our helpers", () => {
    expect(auth.options.advanced?.ipAddress?.ipAddressHeaders).toEqual([CLIENT_IP_HEADER]);
  });

  it("limits sign-ups per IP and adds Retry-After", async () => {
    const ip = randomIp();
    const statuses: number[] = [];
    let limited: Response | undefined;
    for (let i = 0; i < 6; i++) {
      const response = await post("/sign-up/email", { name: "Sam", email: uniqueEmail(), password: PASSWORD }, ip);
      statuses.push(response.status);
      if (response.status === 429) limited = response;
    }
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
    expect(Number(limited?.headers.get("Retry-After"))).toBeGreaterThan(0);
  });
});

describe("breached passwords", () => {
  const BREACHED = "password1234";

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("refuses a breached password on sign-up without creating the user or sending email", async () => {
    pwned.breached(BREACHED, 250_000);
    const email = uniqueEmail();

    const refused = await post("/sign-up/email", { name: "Sam", email, password: BREACHED });
    expect(refused.status).toBe(400);
    expect(await errorCode(refused)).toBe("PASSWORD_COMPROMISED");
    expect(await db.user.findUnique({ where: { email } })).toBeNull();

    expect((await post("/sign-up/email", { name: "Sam", email, password: PASSWORD })).status).toBe(200);
    const messages = await waitForMessages(email, 1);
    expect(messages.map((m) => m.Subject)).toEqual([expect.stringMatching(/verify/i)]);
  });

  it("refuses it the same way for an existing email and sends no 'already registered' email", async () => {
    pwned.breached(BREACHED);
    const fresh = await post("/sign-up/email", { name: "Sam", email: uniqueEmail(), password: BREACHED });
    const email = uniqueEmail();
    await signUpVerified(email);
    await waitForMessages(email, 1);

    const existing = await post("/sign-up/email", { name: "Other", email, password: BREACHED });
    expect(existing.status).toBe(fresh.status);
    expect(await errorCode(existing)).toBe("PASSWORD_COMPROMISED");
    expect(await errorCode(fresh)).toBe("PASSWORD_COMPROMISED");

    await requestResetToken(email);
    const subjects = (await waitForMessages(email, 2)).map((m) => m.Subject);
    expect(subjects).toHaveLength(2);
    expect(subjects).not.toEqual(expect.arrayContaining([expect.stringMatching(/already have/i)]));
  });

  it("refuses a breached password on reset and keeps the link usable", async () => {
    const email = uniqueEmail();
    await signUpVerified(email);
    const token = await requestResetToken(email);
    pwned.breached(BREACHED);

    const refused = await post("/reset-password", { token, newPassword: BREACHED });
    expect(refused.status).toBe(400);
    expect(await errorCode(refused)).toBe("PASSWORD_COMPROMISED");
    expect((await post("/sign-in/email", { email, password: BREACHED })).status).toBe(401);

    const newPassword = `${PASSWORD} renewed`;
    expect((await post("/reset-password", { token, newPassword })).status).toBe(200);
    expect((await post("/sign-in/email", { email, password: newPassword })).status).toBe(200);
  });

  it("refuses a breached new password on change password", async () => {
    const email = uniqueEmail();
    await signUpVerified(email);
    const signIn = await post("/sign-in/email", { email, password: PASSWORD });
    const cookie = signIn.headers
      .getSetCookie()
      .find((c) => c.startsWith("fitgate.session_token="))
      ?.split(";")[0];
    expect(cookie).toBeDefined();
    pwned.breached(BREACHED);

    // Not in `AUTH_HTTP_ENDPOINTS` until it has a page, so past the route handler.
    const refused = await auth.handler(
      postRequest("/change-password", { currentPassword: PASSWORD, newPassword: BREACHED }, randomIp(), cookie),
    );
    expect(refused.status).toBe(400);
    expect(await errorCode(refused)).toBe("PASSWORD_COMPROMISED");
    expect((await post("/sign-in/email", { email, password: PASSWORD })).status).toBe(200);
  });

  it("accepts a clean password after one range request with only the hash prefix", async () => {
    const email = uniqueEmail();
    expect((await post("/sign-up/email", { name: "Sam", email, password: PASSWORD })).status).toBe(200);
    expect(pwned.requests()).toEqual([sha1Prefix(PASSWORD)]);
  });

  it.each([
    ["HIBP answers 500", "unreachable", () => pwned.unavailable(500)],
    ["HIBP answers 503", "unreachable", () => pwned.unavailable(503)],
    ["the network fails", "unreachable", () => pwned.unavailable("network")],
    ["the body is malformed", "unreachable", () => pwned.malformed(PASSWORD)],
    ["HIBP doesn't answer in time", "timeout", () => pwned.unavailable("hang")],
  ])(
    "accepts the password and logs one line when %s",
    async (_label, reason, arrange) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      arrange();
      const email = uniqueEmail();

      expect((await post("/sign-up/email", { name: "Sam", email, password: PASSWORD })).status).toBe(200);
      expect(await db.user.findUnique({ where: { email } })).not.toBeNull();
      expect(warn).toHaveBeenCalledExactlyOnceWith(
        `[auth] breached-password check unavailable (${reason}); password accepted`,
      );
      const logged = JSON.stringify(warn.mock.calls);
      expect(logged).not.toContain(email);
      expect(logged).not.toContain(PASSWORD);
    },
    10_000,
  );

  it("never checks on sign-in", async () => {
    const response = await post("/sign-in/email", { email: uniqueEmail(), password: PASSWORD });
    expect(response.status).toBe(401);
    expect(pwned.requests()).toEqual([]);
  });
});
