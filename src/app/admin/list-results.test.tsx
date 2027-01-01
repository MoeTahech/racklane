import type { ComponentProps, ReactElement } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../tests/support/database";
import { createUser } from "../../../tests/support/factories";
import { byAttr, find, renderServerMarkup } from "../../../tests/support/markup";
import { sessionUser } from "../../../tests/support/session-user";
import AdminMembershipsPage from "./memberships/page";
import { EndingSoon } from "./today/ending-soon";
import { FreezeRequests } from "./today/freeze-requests";
import AdminTrainersPage from "./trainers/page";
import AdminUsersPage from "./users/page";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../tests/support/navigation")).withTestRouter(importOriginal));

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

vi.mock("@/components/action-results", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/components/action-results")>();
  const ActionResultsProvider = (props: ComponentProps<typeof original.ActionResultsProvider>) => (
    <div data-results={props.address ?? "none"}>
      <original.ActionResultsProvider {...props} />
    </div>
  );
  return { ...original, ActionResultsProvider };
});

vi.mock("./trainers/invite-forms", async (importOriginal) => {
  const original = await importOriginal<typeof import("./trainers/invite-forms")>();
  const InviteActionsProvider = (props: ComponentProps<typeof original.InviteActionsProvider>) => (
    <div data-results={props.address ?? "none"}>
      <original.InviteActionsProvider {...props} />
    </div>
  );
  return { ...original, InviteActionsProvider };
});

beforeAll(async () => {
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: "Asia/Beirut", capacity: 50 } });
  session.user = sessionUser(await createUser({ role: "ADMIN", name: "Rana Front" }));
});

type Params = Record<string, string>;
type Page = (props: { params: Promise<object>; searchParams: Promise<Params> }) => ReactElement;

/** The address that a list's results belong to. */
async function addressOf(element: ReactElement): Promise<string | undefined> {
  return find(await renderServerMarkup(element), byAttr("data-results"))?.attrs["data-results"];
}

const addressOn = (page: unknown, searchParams: Params) =>
  addressOf((page as Page)({ params: Promise.resolve({}), searchParams: Promise.resolve(searchParams) }));

describe("the results above an admin list belong to the list's address", () => {
  const plan = "01980000-0000-7000-8000-000000000001";

  it.each<[string, Params]>([
    ["/admin/memberships", {}],
    ["/admin/memberships?status=ended", { status: "ended" }],
    [`/admin/memberships?planId=${plan}`, { planId: plan }],
    ["/admin/memberships?source=MANUAL", { source: "MANUAL" }],
    ["/admin/memberships?q=gina", { q: "gina" }],
    // The page in the address, not the last one there is: a refresh that shortens the list keeps the result.
    ["/admin/memberships?page=3", { page: "3" }],
  ])("%s", async (address, params) => {
    expect(await addressOn(AdminMembershipsPage, params)).toBe(address);
  });

  it.each<[string, Params]>([
    ["/admin/users", {}],
    ["/admin/users?role=TRAINER", { role: "TRAINER" }],
    ["/admin/users?q=gina&page=2", { q: "gina", page: "2" }],
  ])("%s", async (address, params) => {
    expect(await addressOn(AdminUsersPage, params)).toBe(address);
  });

  it.each<[string, Params]>([
    ["/admin/trainers", {}],
    ["/admin/trainers?q=sam", { q: "sam" }],
  ])("%s", async (address, params) => {
    expect(await addressOn(AdminTrainersPage, params)).toBe(address);
  });

  it("the freeze requests on Today, but not the list beside them, which stays the same", async () => {
    const requests = (params: Params) => addressOf(<FreezeRequests searchParams={Promise.resolve(params)} />);
    expect(await requests({})).toBe("/admin/today");
    expect(await requests({ freezes: "all" })).toBe("/admin/today?freezes=all");
    expect(await addressOf(<EndingSoon />)).toBe("none");
  });
});
