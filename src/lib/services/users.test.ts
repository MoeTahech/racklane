import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/generated/prisma/client";
import { AuthError, type SessionUser } from "@/lib/auth/guards";
import { resetDatabase } from "../../../tests/support/database";
import { createUser } from "../../../tests/support/factories";
import { sessionUser } from "../../../tests/support/session-user";
import { isMyEmailConfirmed, listTrainers, listUsers } from "./users";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const { createGuards } = await import("@/lib/auth/guards");
  return createGuards(async () => session.user);
});

async function signInAs(role: Role, overrides: { twoFactorEnabled?: boolean } = {}) {
  const user = await createUser({ role, name: `Signed-in ${role}`, ...overrides });
  session.user = sessionUser(user);
  return user;
}

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  session.user = null;
});

describe("listTrainers", () => {
  it("lists only users with the trainer role, with only id, name, email and the day they joined", async () => {
    await signInAs("ADMIN");
    const trainer = await createUser({ role: "TRAINER", name: "Tara Trainer", email: "tara@example.test" });
    await createUser({ role: "MEMBER", name: "Milo Member" });
    await createUser({ role: "ADMIN", name: "Ada Admin" });

    expect(await listTrainers()).toEqual([
      { id: trainer.id, name: "Tara Trainer", email: "tara@example.test", createdAt: trainer.createdAt },
    ]);
  });

  it("leaves out anonymized trainers", async () => {
    await signInAs("ADMIN");
    await createUser({ role: "TRAINER", name: "Gone Trainer", anonymizedAt: new Date() });
    const active = await createUser({ role: "TRAINER", name: "Active Trainer" });

    expect((await listTrainers()).map((trainer) => trainer.id)).toEqual([active.id]);
  });

  it("sorts by name, ignoring case, then by id", async () => {
    await signInAs("ADMIN");
    for (const name of ["carol", "Bob", "Alice", "Dan 10", "Dan 9"]) await createUser({ role: "TRAINER", name });
    const twins = await Promise.all([1, 2].map(() => createUser({ role: "TRAINER", name: "Eve" })));

    const trainers = await listTrainers();
    expect(trainers.map((trainer) => trainer.name)).toEqual(["Alice", "Bob", "carol", "Dan 9", "Dan 10", "Eve", "Eve"]);
    expect(trainers.slice(-2).map((trainer) => trainer.id)).toEqual(twins.map((twin) => twin.id).sort());
  });

  it("finds trainers by name or email, and nobody else", async () => {
    await signInAs("ADMIN");
    await createUser({ role: "TRAINER", name: "Tara Trainer", email: "coach.one@example.test" });
    await createUser({ role: "TRAINER", name: "Theo Coach", email: "theo@example.test" });
    await createUser({ role: "TRAINER", name: "Gone Coach", anonymizedAt: new Date() });
    await createUser({ role: "MEMBER", name: "Member Coach" });

    const names = async (q: unknown) => (await listTrainers({ q })).map((trainer) => trainer.name);
    expect(await names(" COACH ")).toEqual(["Tara Trainer", "Theo Coach"]);
    expect(await names("theo@")).toEqual(["Theo Coach"]);
    expect(await names("maya")).toEqual([]);
    for (const ignored of ["", "  ", undefined, ["theo"], "x".repeat(101)]) expect(await names(ignored)).toHaveLength(2);
  });

  it("returns an empty list when there are no trainers", async () => {
    await signInAs("ADMIN");
    expect(await listTrainers()).toEqual([]);
  });

  it.each(["MEMBER", "TRAINER"] as const)("is refused for a %s", async (role) => {
    await signInAs(role);
    await createUser({ role: "TRAINER", name: "Tara Trainer" });

    await expect(listTrainers()).rejects.toSatisfy((error) => error instanceof AuthError && error.code === "FORBIDDEN");
    await expect(listTrainers({ q: "tara" })).rejects.toSatisfy((error) => error instanceof AuthError && error.code === "FORBIDDEN");
  });

  it("is refused when signed out", async () => {
    await expect(listTrainers()).rejects.toSatisfy((error) => error instanceof AuthError && error.code === "UNAUTHENTICATED");
  });

  it("is refused for an admin without two-factor", async () => {
    await signInAs("ADMIN", { twoFactorEnabled: false });
    await expect(listTrainers()).rejects.toSatisfy((error) => error instanceof AuthError && error.code === "TWO_FACTOR_REQUIRED");
  });
});

describe("isMyEmailConfirmed", () => {
  it.each(["MEMBER", "TRAINER", "ADMIN"] as const)("tells a %s about their own email only", async (role) => {
    await createUser({ emailVerified: true });
    session.user = sessionUser(await createUser({ role, emailVerified: false }));
    expect(await isMyEmailConfirmed()).toBe(false);
    session.user = sessionUser(await createUser({ role, emailVerified: true }));
    expect(await isMyEmailConfirmed()).toBe(true);
  });

  it("is refused for a signed-out visitor", async () => {
    await expect(isMyEmailConfirmed()).rejects.toSatisfy((error) => error instanceof AuthError && error.code === "UNAUTHENTICATED");
  });
});

describe("listUsers", () => {
  it("lists users for an admin", async () => {
    const admin = await signInAs("ADMIN");
    expect(await listUsers({})).toMatchObject({ counts: { all: 1 }, users: [{ id: admin.id }], role: null });
  });

  it("filters by role, counts each role as its list shows it, and keeps the search in both", async () => {
    await signInAs("ADMIN");
    for (const name of ["Mia One", "Milo Two", "Mona Two"]) await createUser({ name });
    for (const name of ["Tara Two", "Theo One"]) await createUser({ role: "TRAINER", name });
    await createUser({ role: "TRAINER", name: "Gone Two", anonymizedAt: new Date() });

    expect((await listUsers({})).counts).toEqual({ all: 6, MEMBER: 3, TRAINER: 2, ADMIN: 1 });
    for (const q of [undefined, "two"]) {
      const { counts } = await listUsers({ q });
      for (const role of ["MEMBER", "TRAINER", "ADMIN"] as const) {
        const list = await listUsers({ q, role });
        expect(list.users, `${role} ${q}`).toHaveLength(counts[role]);
        expect(list.users.every((user) => user.role === role)).toBe(true);
        expect(list).toMatchObject({ role, counts });
      }
    }
    expect((await listUsers({ q: "two" })).counts).toEqual({ all: 3, MEMBER: 2, TRAINER: 1, ADMIN: 0 });
    expect(await listUsers({ role: "OWNER" })).toMatchObject({ role: null, counts: { all: 6 } });
  });

  it("counts the pages of the chosen role, not of everyone", async () => {
    await signInAs("ADMIN");
    for (let i = 0; i < 26; i++) await createUser();
    expect((await listUsers({ role: "MEMBER" })).pageCount).toBe(2);
    expect((await listUsers({ role: "ADMIN" })).pageCount).toBe(1);
    expect((await listUsers({ role: "MEMBER", page: "2" })).users).toHaveLength(1);
  });

  it.each([
    { who: "a member", role: "MEMBER", code: "FORBIDDEN" },
    { who: "a trainer", role: "TRAINER", code: "FORBIDDEN" },
    { who: "an admin without two-factor", role: "ADMIN", code: "TWO_FACTOR_REQUIRED" },
  ] as const)("is refused for $who", async ({ role, code }) => {
    await signInAs(role, { twoFactorEnabled: false });
    await expect(listUsers({})).rejects.toSatisfy((error) => error instanceof AuthError && error.code === code);
  });
});
