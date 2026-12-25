import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/generated/prisma/client";
import { AuthError, type SessionUser } from "@/lib/auth/guards";
import { resetDatabase } from "../../../tests/support/database";
import { createUser } from "../../../tests/support/factories";
import { sessionUser } from "../../../tests/support/session-user";
import { listTrainers, listUsers } from "./users";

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
  it("lists only users with the trainer role, with only id, name and email", async () => {
    await signInAs("ADMIN");
    const trainer = await createUser({ role: "TRAINER", name: "Tara Trainer", email: "tara@example.test" });
    await createUser({ role: "MEMBER", name: "Milo Member" });
    await createUser({ role: "ADMIN", name: "Ada Admin" });

    expect(await listTrainers()).toEqual([{ id: trainer.id, name: "Tara Trainer", email: "tara@example.test" }]);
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

  it("returns an empty list when there are no trainers", async () => {
    await signInAs("ADMIN");
    expect(await listTrainers()).toEqual([]);
  });

  it.each(["MEMBER", "TRAINER"] as const)("is refused for a %s", async (role) => {
    await signInAs(role);
    await createUser({ role: "TRAINER", name: "Tara Trainer" });

    await expect(listTrainers()).rejects.toSatisfy((error) => error instanceof AuthError && error.code === "FORBIDDEN");
  });

  it("is refused when signed out", async () => {
    await expect(listTrainers()).rejects.toSatisfy((error) => error instanceof AuthError && error.code === "UNAUTHENTICATED");
  });

  it("is refused for an admin without two-factor", async () => {
    await signInAs("ADMIN", { twoFactorEnabled: false });
    await expect(listTrainers()).rejects.toSatisfy((error) => error instanceof AuthError && error.code === "TWO_FACTOR_REQUIRED");
  });
});

describe("listUsers", () => {
  it("lists users for an admin", async () => {
    const admin = await signInAs("ADMIN");
    expect(await listUsers({})).toMatchObject({ total: 1, users: [{ id: admin.id }] });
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
