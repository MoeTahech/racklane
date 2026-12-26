import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/generated/prisma/client";
import { TWO_FACTOR_REQUIRED_MESSAGE } from "@/lib/auth/admin-access";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { listTrainers } from "@/lib/services/users";
import { resetDatabase } from "../../../../tests/support/database";
import { createUser } from "../../../../tests/support/factories";
import { sessionUser } from "../../../../tests/support/session-user";
import { changeRoleAction, type RoleFormState } from "./actions";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));
const cache = vi.hoisted(() => ({ refresh: vi.fn(), revalidatePath: vi.fn() }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

vi.mock("next/cache", () => ({ refresh: cache.refresh, revalidatePath: cache.revalidatePath }));

vi.mock("@/lib/request-ip", () => ({
  getRequestIp: async () => null,
  getRequestIpHash: async () => null,
}));

const IDLE: RoleFormState = { status: "idle" };

function roleForm(userId: string, role: Role): FormData {
  const formData = new FormData();
  formData.set("userId", userId);
  formData.set("role", role);
  return formData;
}

async function signInAs(role: Role, overrides: { twoFactorEnabled?: boolean } = {}) {
  const user = await createUser({ role, name: `Signed-in ${role}`, ...overrides });
  session.user = sessionUser(user);
  return user;
}

async function roleOf(userId: string) {
  return (await db.user.findUniqueOrThrow({ where: { id: userId }, select: { role: true } })).role;
}

beforeEach(async () => {
  await resetDatabase();
});

afterEach(() => {
  session.user = null;
  vi.clearAllMocks();
});

describe("changeRoleAction", () => {
  it("invalidates the trainers page after promoting a member, so its list shows the new trainer", async () => {
    await signInAs("ADMIN");
    const member = await createUser({ name: "Mia Member" });

    expect(await changeRoleAction(IDLE, roleForm(member.id, "TRAINER"))).toEqual({ status: "success", message: "Role updated." });
    expect(cache.revalidatePath).toHaveBeenCalledWith("/admin/trainers");
    expect(cache.refresh).toHaveBeenCalledTimes(1);
    expect((await listTrainers()).map((trainer) => trainer.id)).toEqual([member.id]);
  });

  it("invalidates the trainers page after demoting a trainer, so its list drops them", async () => {
    await signInAs("ADMIN");
    const trainer = await createUser({ role: "TRAINER", name: "Theo Trainer" });

    expect(await changeRoleAction(IDLE, roleForm(trainer.id, "MEMBER"))).toEqual({ status: "success", message: "Role updated." });
    expect(cache.revalidatePath).toHaveBeenCalledWith("/admin/trainers");
    expect(await listTrainers()).toEqual([]);
  });

  it("invalidates nothing when the role is unchanged", async () => {
    await signInAs("ADMIN");
    const trainer = await createUser({ role: "TRAINER" });

    expect(await changeRoleAction(IDLE, roleForm(trainer.id, "TRAINER"))).toEqual({ status: "success", message: "No change." });
    expect(cache.revalidatePath).not.toHaveBeenCalled();
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it.each(["MEMBER", "TRAINER"] as const)("is refused for a %s and changes nothing", async (role) => {
    await signInAs(role);
    const member = await createUser();

    expect(await changeRoleAction(IDLE, roleForm(member.id, "TRAINER"))).toEqual({
      status: "error",
      message: "You no longer have permission to change roles.",
    });
    expect(await roleOf(member.id)).toBe("MEMBER");
    expect(cache.revalidatePath).not.toHaveBeenCalled();
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("asks an admin without two-factor to set it up, and changes nothing", async () => {
    await signInAs("ADMIN", { twoFactorEnabled: false });
    const member = await createUser();

    expect(await changeRoleAction(IDLE, roleForm(member.id, "TRAINER"))).toEqual({
      status: "error",
      message: TWO_FACTOR_REQUIRED_MESSAGE,
    });
    expect(await roleOf(member.id)).toBe("MEMBER");
    expect(cache.revalidatePath).not.toHaveBeenCalled();
    expect(cache.refresh).not.toHaveBeenCalled();
  });

  it("refuses an admin whose two-factor was turned off in the meantime", async () => {
    const admin = await signInAs("ADMIN");
    await db.user.update({ where: { id: admin.id }, data: { twoFactorEnabled: false } });
    const member = await createUser();

    expect(await changeRoleAction(IDLE, roleForm(member.id, "TRAINER"))).toMatchObject({ status: "error" });
    expect(await roleOf(member.id)).toBe("MEMBER");
    expect(await db.auditLog.count()).toBe(0);
  });
});
