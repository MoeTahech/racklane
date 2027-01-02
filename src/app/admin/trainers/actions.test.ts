import { randomUUID } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TWO_FACTOR_REQUIRED_MESSAGE } from "@/lib/auth/admin-access";
import { AuthError, type SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { createTrainerInvite, listTrainerInvites } from "@/lib/services/trainer-invites";
import { resetDatabase } from "../../../../tests/support/database";
import { createUser } from "../../../../tests/support/factories";
import { deleteMessages, findMessages, waitForMessages } from "../../../../tests/support/mailpit";
import { sessionUser } from "../../../../tests/support/session-user";
import { createInviteAction, resendInviteAction, revokeInviteAction, type InviteFormState } from "./actions";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));
const cache = vi.hoisted(() => ({ refresh: vi.fn() }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

vi.mock("next/cache", () => ({ refresh: cache.refresh }));

vi.mock("@/lib/request-ip", () => ({
  getRequestIp: async () => null,
  getRequestIpHash: async () => "ip-hash",
}));

const IDLE: InviteFormState = { status: "idle" };
const NO_PERMISSION = "You don't have permission to manage trainer invites.";

function form(fields: Record<string, string>): FormData {
  const formData = new FormData();
  for (const [name, value] of Object.entries(fields)) formData.set(name, value);
  return formData;
}

let email: string;

/** An invite another admin sent, which no action here emailed. */
async function pendingInvite() {
  const sender = await createUser({ role: "ADMIN" });
  return createTrainerInvite({ actorId: sender.id, email });
}

async function signIn(overrides: Parameters<typeof createUser>[0]) {
  const user = await createUser(overrides);
  session.user = sessionUser(user);
  return user;
}

/** All that a refused action must leave as it was. */
async function state() {
  const [invites, auditRows] = await Promise.all([
    db.trainerInvite.findMany({ orderBy: { id: "asc" } }),
    db.auditLog.findMany({ orderBy: { id: "asc" } }),
  ]);
  return { invites, auditRows };
}

beforeEach(async () => {
  await resetDatabase();
  email = `coach-${randomUUID()}@example.test`;
});

afterEach(async () => {
  session.user = null;
  vi.clearAllMocks();
  await deleteMessages(email);
});

describe("trainer invite actions for an admin", () => {
  it("creates an invite and emails it", async () => {
    const admin = await signIn({ role: "ADMIN" });

    expect(await createInviteAction(IDLE, form({ email }))).toEqual({ status: "success", message: "Invite sent." });

    expect(await db.trainerInvite.findFirstOrThrow()).toMatchObject({ email, status: "PENDING", invitedById: admin.id });
    expect(await waitForMessages(email)).toHaveLength(1);
    expect(cache.refresh).toHaveBeenCalledTimes(1);
  });

  it("withdraws an invite", async () => {
    const invite = await pendingInvite();
    const admin = await signIn({ role: "ADMIN" });

    expect(await revokeInviteAction(IDLE, form({ inviteId: invite.inviteId }))).toEqual({ status: "success", message: "Invite withdrawn." });

    expect(await db.trainerInvite.findUniqueOrThrow({ where: { id: invite.inviteId } })).toMatchObject({
      status: "REVOKED",
      revokedById: admin.id,
    });
  });

  it("sends an invite again as a new one", async () => {
    const invite = await pendingInvite();
    await signIn({ role: "ADMIN" });

    expect(await resendInviteAction(IDLE, form({ inviteId: invite.inviteId }))).toEqual({ status: "success", message: "Invite sent." });

    expect(await db.trainerInvite.count({ where: { email, status: "PENDING", NOT: { id: invite.inviteId } } })).toBe(1);
    expect(await waitForMessages(email)).toHaveLength(1);
  });
});

describe("trainer invites without admin access", () => {
  const cases: { who: string; user: Parameters<typeof createUser>[0] | null; message: string; stale?: boolean }[] = [
    { who: "a signed-out visitor", user: null, message: NO_PERMISSION },
    { who: "a member", user: { role: "MEMBER" }, message: NO_PERMISSION },
    { who: "a trainer", user: { role: "TRAINER" }, message: NO_PERMISSION },
    { who: "an admin without two-factor", user: { role: "ADMIN", twoFactorEnabled: false }, message: TWO_FACTOR_REQUIRED_MESSAGE },
    // The session still says it is on, so only the services' own check of the locked row can refuse.
    {
      who: "an admin whose two-factor was turned off in the meantime",
      user: { role: "ADMIN", twoFactorEnabled: false },
      stale: true,
      message: NO_PERMISSION,
    },
  ];

  it.each(cases)("refuses every action for $who, changes nothing and sends no email", async ({ user, message, stale }) => {
    const { inviteId } = await pendingInvite();
    if (user) await signIn(user);
    if (stale) session.user = { ...session.user!, twoFactorEnabled: true };
    const before = await state();

    for (const [action, fields] of [
      [createInviteAction, { email }],
      [revokeInviteAction, { inviteId }],
      [resendInviteAction, { inviteId }],
    ] as const) {
      expect(await action(IDLE, form(fields))).toEqual({ status: "error", message });
    }

    expect(await state()).toEqual(before);
    expect(cache.refresh).not.toHaveBeenCalled();
    expect(await findMessages(email)).toHaveLength(0);
  });
});

describe("listTrainerInvites", () => {
  it("finds invites by a part of the email they went to", async () => {
    const admin = await signIn({ role: "ADMIN", name: "Coach Admin" });
    const invite = (address: string) => createTrainerInvite({ actorId: admin.id, email: address });
    await invite("maya@example.test");
    await invite("omar@example.test");

    const emails = async (q: unknown) => (await listTrainerInvites({ q })).invites.map((row) => row.email);
    expect(await emails(" MAYA@ ")).toEqual(["maya@example.test"]);
    // Not by who sent it: the search is for the person invited.
    expect(await emails("coach")).toEqual([]);
    for (const ignored of ["", "  ", undefined, ["maya"], "x".repeat(101)]) expect(await emails(ignored)).toHaveLength(2);
  });

  it("lists the invites for an admin", async () => {
    const { inviteId } = await pendingInvite();
    await signIn({ role: "ADMIN" });
    expect(await listTrainerInvites()).toMatchObject({ invites: [{ id: inviteId }], total: 1, waiting: 1, page: 1, pageCount: 1 });
  });

  /** `count` invites, `coach0` the oldest, of which every second one was withdrawn. */
  async function invites(count: number) {
    const sender = await signIn({ role: "ADMIN" });
    const start = Date.now() - 60_000;
    await db.trainerInvite.createMany({
      data: Array.from({ length: count }, (_, i) => ({
        email: `coach${i}@example.test`,
        tokenHash: `hash-${i}`,
        invitedById: sender.id,
        ...(i % 2 ? { status: "REVOKED" as const, revokedAt: new Date(), revokedById: sender.id } : {}),
        createdAt: new Date(start + i * 1000),
        expiresAt: new Date(start + 24 * 60 * 60 * 1000),
      })),
    });
  }

  it("has 10 on one page, and the 11th on a second one", async () => {
    await invites(10);
    const ten = await listTrainerInvites();
    expect([ten.invites.length, ten.page, ten.pageCount]).toEqual([10, 1, 1]);

    await resetDatabase();
    await invites(11);
    const first = await listTrainerInvites();
    expect(first.invites.map((row) => row.email)).toEqual([10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map((i) => `coach${i}@example.test`));
    const second = await listTrainerInvites({ page: "2" });
    expect(second.invites.map((row) => row.email)).toEqual(["coach0@example.test"]);
    expect([second.page, second.pageCount]).toEqual([2, 2]);
  });

  it("reaches the oldest of more than 100, and counts them all on every page", async () => {
    await invites(125);
    for (const [page, length] of [["1", 10], ["13", 5]] as const) {
      const list = await listTrainerInvites({ page });
      expect([list.invites.length, list.total, list.waiting, list.pageCount]).toEqual([length, 125, 63, 13]);
    }
    expect((await listTrainerInvites({ page: "13" })).invites.at(-1)?.email).toBe("coach0@example.test");
    // 1, 10 to 19 and 100 to 124, of which the even ones wait.
    expect(await listTrainerInvites({ q: "coach1", page: "4" })).toMatchObject({ total: 36, waiting: 18, page: 4, pageCount: 4 });
  });

  it("shows the last page for one past the end, and the first for anything that is no page", async () => {
    await invites(11);
    expect((await listTrainerInvites({ page: "9" })).page).toBe(2);
    for (const page of [undefined, "", "0", "-1", "1.5", "x", ["2", "3"]]) expect((await listTrainerInvites({ page })).page, String(page)).toBe(1);
  });

  it.each([
    { who: "a trainer", user: { role: "TRAINER" }, code: "FORBIDDEN" },
    { who: "an admin without two-factor", user: { role: "ADMIN", twoFactorEnabled: false }, code: "TWO_FACTOR_REQUIRED" },
  ] as const)("is refused for $who", async ({ user, code }) => {
    await signIn(user);
    await expect(listTrainerInvites()).rejects.toSatisfy((error) => error instanceof AuthError && error.code === code);
    await expect(listTrainerInvites({ q: "maya" })).rejects.toSatisfy((error) => error instanceof AuthError && error.code === code);
  });
});
