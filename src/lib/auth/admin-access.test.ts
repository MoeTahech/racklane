import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { accessOf } from "../../../tests/support/session-user";
import { canActAs, hasAdminAccess } from "./admin-access";

describe("hasAdminAccess", () => {
  it.each([
    { role: "ADMIN", twoFactorEnabled: true, expected: true },
    { role: "ADMIN", twoFactorEnabled: false, expected: false },
    { role: "TRAINER", twoFactorEnabled: true, expected: false },
    { role: "MEMBER", twoFactorEnabled: true, expected: false },
    { role: "MEMBER", twoFactorEnabled: false, expected: false },
  ] as const)("is $expected for $role with two-factor $twoFactorEnabled", ({ role, twoFactorEnabled, expected }) => {
    expect(hasAdminAccess({ role, twoFactorEnabled })).toBe(expected);
  });
});

describe("canActAs", () => {
  it("asks for admin access only where the role is ADMIN", () => {
    expect(canActAs(accessOf("ADMIN", true), "ADMIN")).toBe(true);
    expect(canActAs(accessOf("ADMIN", false), "ADMIN")).toBe(false);
    expect(canActAs(accessOf("TRAINER", false), "TRAINER")).toBe(true);
    expect(canActAs(accessOf("MEMBER", true), "ADMIN")).toBe(false);
    expect(canActAs(accessOf("ADMIN", true), "TRAINER")).toBe(false);
  });
});

const SRC = resolve(__dirname, "../..");

const SETUP = "Who may set up or change two-factor, which has to work before it is on; gives no admin power.";
const LAST_ADMIN = "The last-admin rule counts admins without two-factor: they can set it up and take over.";
const BOOTSTRAP = "Creates the first admin, only while no admin exists, with or without two-factor.";

/** Every line that may name the role outside the guards, and why it gives nobody admin power. */
const ALLOWED: { file: string; line: string; reason: string }[] = [
  {
    file: "lib/auth/admin-access.ts",
    line: 'return user.role === "ADMIN" && user.twoFactorEnabled;',
    reason: "The predicate itself.",
  },
  {
    file: "lib/auth/admin-access.ts",
    line: 'return role === "ADMIN" ? hasAdminAccess(user) : user.role === role;',
    reason: "Sends the ADMIN role to the predicate.",
  },
  {
    file: "lib/auth/constants.ts",
    line: 'export const ROLES = ["MEMBER", "TRAINER", "ADMIN"] as const;',
    reason: "The list of roles.",
  },
  {
    file: "components/layout/nav.ts",
    line: '{ href: "/admin/users", label: "Admin", icon: "admin", match: "/admin", roles: ["ADMIN"], inSheet: false },',
    reason: "Menu data; navItemsFor checks it with canActAs.",
  },
  {
    file: "app/account/two-factor/page.tsx",
    line: 'if (user.role !== "ADMIN" && !user.twoFactorEnabled) notFound();',
    reason: SETUP,
  },
  {
    file: "app/account/two-factor/page.tsx",
    line: '<TwoFactorSetup enabled={user.twoFactorEnabled} isAdmin={user.role === "ADMIN"} pagePath={pagePath} next={next} />',
    reason: SETUP,
  },
  {
    file: "app/account/two-factor-card.tsx",
    line: 'if (user.role !== "ADMIN" && !user.twoFactorEnabled) return null;',
    reason: SETUP,
  },
  {
    file: "app/account/two-factor/actions.ts",
    line: 'if (change === "change_app" && user.role !== "ADMIN") throw new TwoFactorError("NOT_ADMIN");',
    reason: SETUP,
  },
  {
    file: "lib/auth/two-factor.ts",
    line: 'if (session.user.role !== "ADMIN") throw setupError("NOT_ADMIN");',
    reason: SETUP,
  },
  {
    file: "lib/services/two-factor.ts",
    line: 'if (!user || user.role !== "ADMIN" || user.anonymizedAt) throw new TwoFactorError("NOT_ADMIN");',
    reason: SETUP,
  },
  {
    file: "lib/services/two-factor.ts",
    line: 'if (reason === "change_app" && (user.role !== "ADMIN" || user.anonymizedAt)) throw new TwoFactorError("NOT_ADMIN");',
    reason: SETUP,
  },
  {
    file: "app/admin/users/role-confirm.ts",
    line: 'return isSelf && selected !== "ADMIN";',
    reason: "Whether to warn an admin who gives up their own role.",
  },
  {
    file: "lib/services/roles.ts",
    line: "WHERE role = 'ADMIN' OR id IN (${actorId}, ${targetUserId})",
    reason: LAST_ADMIN,
  },
  { file: "lib/services/roles.ts", line: 'if (from === "ADMIN") {', reason: LAST_ADMIN },
  {
    file: "lib/services/roles.ts",
    line: 'const activeAdmins = rows.filter((row) => row.role === "ADMIN" && !row.anonymizedAt).length;',
    reason: LAST_ADMIN,
  },
  {
    file: "lib/services/bootstrap-admin.ts",
    line: 'if ((await client.user.count({ where: { role: "ADMIN", anonymizedAt: null } })) > 0) {',
    reason: BOOTSTRAP,
  },
  {
    file: "lib/services/bootstrap-admin.ts",
    line: 'await tx.user.create({ data: { id: userId, name, email, emailVerified: true, role: "ADMIN" } });',
    reason: BOOTSTRAP,
  },
  {
    file: "lib/services/bootstrap-admin.ts",
    line: 'details: { from: "MEMBER", to: "ADMIN", via: "bootstrap" },',
    reason: BOOTSTRAP,
  },
  {
    file: "lib/services/trainer-invites.ts",
    line: 'const to: AppRole = from === "ADMIN" ? "ADMIN" : "TRAINER";',
    reason: "An admin who accepts a trainer invite keeps the role.",
  },
];

/** The guards take the role as an argument and check it with `canActAs`, so naming it there is the gate. */
function withoutGuardCalls(line: string): string {
  return line.replaceAll('requireRole("ADMIN")', "").replace(/\b(requirePageUser\(.*), "ADMIN"\)/, "$1)");
}

/** The lines that name the ADMIN role outside a guard call. */
function adminLines(source: string): string[] {
  return source
    .split("\n")
    .filter((line) => /(["'`])ADMIN\1|\.ADMIN\b/.test(withoutGuardCalls(line)))
    .map((line) => line.trim());
}

function sourceFiles(): string[] {
  return readdirSync(SRC, { recursive: true, encoding: "utf8" })
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file) && !file.startsWith("generated/"));
}

describe("admin power comes only from hasAdminAccess", () => {
  const found = sourceFiles().flatMap((file) => adminLines(readFileSync(join(SRC, file), "utf8")).map((line) => ({ file, line })));
  const key = ({ file, line }: { file: string; line: string }) => `${file}: ${line}`;

  it("scans the source", () => {
    expect(sourceFiles().length).toBeGreaterThan(100);
  });

  it("names the ADMIN role only on the allowed lines; use hasAdminAccess or a guard instead", () => {
    expect(found.map(key).sort()).toEqual(ALLOWED.map(key).sort());
  });

  it.each([
    'if (user.role === "ADMIN") return everything;',
    'if (actor.role !== "ADMIN") throw new Error();',
    "SELECT id FROM users WHERE role = 'ADMIN'",
    'const staff = ["TRAINER", "ADMIN"].includes(user.role);',
    'case "ADMIN":',
    "if (user.role === Role.ADMIN) return everything;",
    'const user = await requireRole("ADMIN"); if (user.role === "ADMIN") return everything;',
  ])("flags %s", (line) => {
    expect(adminLines(`const before = 1;\n  ${line}\n`)).toEqual([line]);
  });

  it.each([
    'await requireRole("ADMIN");',
    'const admin = await requirePageUser(returnTo, "ADMIN");',
    'await requirePageUser(paymentsHref(rawFilters, parseListPage(raw.page)), "ADMIN");',
    'throw new MembershipError("ACTOR_NOT_ADMIN");',
  ])("allows %s", (line) => {
    expect(adminLines(line)).toEqual([]);
  });
});
