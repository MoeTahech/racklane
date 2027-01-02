import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FormDialogProps } from "@/components/form-dialog";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { resetDatabase } from "../../../tests/support/database";
import { createFreeze, createOwnedMembership, createPlan, createUser } from "../../../tests/support/factories";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../../tests/support/markup";
import { extendFromCurrentEnd } from "../../../tests/support/memberships";
import { sessionUser } from "../../../tests/support/session-user";
import { MemberDetailView } from "./members/[userId]/member-detail";
import { MembershipDetailView } from "./memberships/[id]/membership-detail";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../tests/support/navigation")).withTestRouter(importOriginal));

// Every panel stands open: its button's text, then its form, as it is once the button is pressed.
vi.mock("@/components/form-dialog", () => ({
  FormDialog: ({ label, title, description, variant, children }: FormDialogProps) => (
    <section data-panel={label} data-variant={variant ?? "default"} aria-label={title}>
      <p data-description="">{description}</p>
      {children({ close: () => {}, setBusy: () => {} })}
    </section>
  ),
}));

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

type Row = { id: string };

let admin: Awaited<ReturnType<typeof createUser>>;

beforeEach(async () => {
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Gym", timeZone: "Asia/Beirut", capacity: 50 } });
  await db.openingHours.createMany({
    data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin: 1320 })),
  });
  admin = await createUser({ role: "ADMIN" });
  session.user = sessionUser(admin);
});

afterEach(() => {
  session.user = null;
});

const memberPage = (member: Row) => MemberDetailView({ params: Promise.resolve({ userId: member.id }) });
const membershipPage = (membership: Row) =>
  MembershipDetailView({ params: Promise.resolve({ id: membership.id }), searchParams: Promise.resolve({}) });

/** Each panel's button text, look and form. */
async function panelsOf(page: Promise<ReactElement>) {
  return findAll(renderMarkup(await page), (element) => "data-panel" in element.attrs).map((element) => ({
    label: element.attrs["data-panel"],
    variant: element.attrs["data-variant"],
    element,
  }));
}

describe("the extend panel", () => {
  it.each([
    { name: "member page", render: (member: Row) => memberPage(member) },
    { name: "membership page", render: (_member: Row, membership: Row) => membershipPage(membership) },
  ])("carries the stored period end on the $name, and the new one after an extension", async ({ render }) => {
    const member = await createUser();
    const membership = await createOwnedMembership(member, await createPlan({ priceCents: 8100 }));
    const extendPanel = async () => {
      const panel = (await panelsOf(render(member, membership))).find(({ label }) => label === "Extend for $81")!;
      expect(panel.variant).toBe("default");
      return find(panel.element, byAttr("name", "shownEnd"))?.attrs;
    };
    expect(await extendPanel()).toMatchObject({ type: "hidden", value: membership.currentPeriodEnd.toISOString() });

    const { newEnd } = await extendFromCurrentEnd({ actorId: admin.id, membershipId: membership.id, method: "CASH" });

    expect(await extendPanel()).toMatchObject({ type: "hidden", value: newEnd.toISOString() });
  });

  it("isn't offered on an ended membership", async () => {
    const member = await createUser();
    const membership = await createOwnedMembership(member, await createPlan(), { status: "CANCELLED" });
    expect(await panelsOf(membershipPage(membership))).toEqual([]);
  });
});

describe("the member page's main action", () => {
  it("is Extend with another plan as the quiet one while a front-desk membership runs", async () => {
    const member = await createUser();
    await createOwnedMembership(member, await createPlan({ priceCents: 8100 }));
    expect((await panelsOf(memberPage(member))).map(({ label, variant }) => [label, variant])).toEqual([
      ["Extend for $81", "default"],
      ["Change or add plan", "outline"],
    ]);
  });

  it("is Start a membership for someone without one", async () => {
    await createPlan();
    const panels = await panelsOf(memberPage(await createUser()));
    expect(panels.map(({ label, variant }) => [label, variant])).toEqual([["Start a membership", "default"]]);
  });

  it("is missing for an anonymized person", async () => {
    await createPlan();
    expect(await panelsOf(memberPage(await createUser({ anonymizedAt: new Date() })))).toEqual([]);
  });
});

describe("the days left in the change plan panel", () => {
  const HOUR = 60 * 60 * 1000;

  /** The panel's description for a membership that ends in about 20 days, with a freeze of 7 days. */
  async function descriptionWith(freeze: Parameters<typeof createFreeze>[2] | null) {
    const member = await createUser({ name: "Sami Khan" });
    const now = Date.now();
    const membership = await createOwnedMembership(member, await createPlan({ name: "Quarterly" }), {
      startsAt: new Date(now - 48 * HOUR),
      currentPeriodEnd: new Date(now + (20 * 24 - 1) * HOUR),
    });
    if (freeze) await createFreeze(membership.id, member.id, freeze);
    const panel = (await panelsOf(memberPage(member))).find(({ label }) => label === "Change or add plan")!;
    return textOf(find(panel.element, byAttr("data-description"))!);
  }

  it("say that an approved freeze ahead or running is left out", async () => {
    const without = /^Sami Khan\. Running now: Quarterly, \d+ days left without the freeze\.$/;
    expect(await descriptionWith({ status: "APPROVED" })).toMatch(without);
    expect(await descriptionWith({ status: "APPROVED", startsAt: new Date(Date.now() - 24 * HOUR) })).toMatch(without);
  });

  it("say nothing of a freeze otherwise", async () => {
    const past = { startsAt: new Date(Date.now() - 40 * HOUR), endsAt: new Date(Date.now() - 16 * HOUR) };
    for (const freeze of [null, { status: "REQUESTED" }, { status: "REJECTED" }, { status: "APPROVED", ...past }] as const) {
      expect(await descriptionWith(freeze)).toBe("Sami Khan. Running now: Quarterly, 20 days left.");
    }
  });
});

describe("the record payment panel", () => {
  it("shows a monthly plan's price with /month and a longer plan's without, and chooses none", async () => {
    await createPlan({ name: "Monthly Pass", intervalMonths: 1, priceCents: 3000, sortOrder: 1 });
    await createPlan({ name: "Quarterly Pass", intervalMonths: 3, priceCents: 8100, sortOrder: 2 });

    const [{ element }] = await panelsOf(memberPage(await createUser()));
    expect(findAll(element, byTag("option")).map(textOf)).toEqual(["Choose a plan", "Monthly Pass · $30/month", "Quarterly Pass · $81"]);
    expect(find(element, byAttr("name", "confirmSwitch"))).toBeUndefined();
    expect(textOf(find(element, byAttr("type", "submit"))!)).toBe("Record payment");
  });

  it("scrolls the fields above a footer with the button and the receipt sentence", async () => {
    await createPlan();
    const [{ element }] = await panelsOf(memberPage(await createUser({ name: "Sami Khan" })));
    const fields = find(element, byAttr("data-slot", "form-fields"))!;
    const footer = find(element, byAttr("data-slot", "form-footer"))!;
    for (const name of ["userId", "planId", "method", "reference", "note"]) {
      expect(find(fields, byAttr("name", name)), name).toBeDefined();
    }
    expect(textOf(footer)).toBe("Record paymentSami gets a receipt by email.");
    expect(find(element, byTag("form"))?.attrs.method).toBe("post");
  });
});
