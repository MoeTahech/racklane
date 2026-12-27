import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { db } from "@/lib/db";
import { refundPayment, voidPayment } from "@/lib/services/memberships/corrections";
import { createManualMembership } from "@/lib/services/memberships/manual";
import { resetDatabase } from "../../../../tests/support/database";
import { createCouplesPlan, createPlan, createSeat, createUser } from "../../../../tests/support/factories";
import { byAttr, byTag, find, findAll, renderMarkup, renderServerMarkup, textOf, type MarkupElement } from "../../../../tests/support/markup";
import { extendFromCurrentEnd } from "../../../../tests/support/memberships";
import { sessionUser } from "../../../../tests/support/session-user";
import ReceiptPage from "./page";
import { ReceiptView } from "./receipt-view";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

const NOT_FOUND_DIGEST = "NEXT_HTTP_ERROR_FALLBACK;404";
const MISSING_ID = "0190f2a0-0000-7000-8000-000000000000";
// Wednesday 2 December 2026, 10:00 in Beirut (UTC+2). The gym is open 06:00-22:00 every day.
const NOW = new Date("2026-12-02T08:00:00.000Z");
const HOUR = 3_600_000;

type User = Awaited<ReturnType<typeof createUser>>;

function signInAs(user: User) {
  session.user = sessionUser(user);
}

function view(paymentId: string) {
  return ReceiptView({ params: Promise.resolve({ paymentId }) });
}

async function render(paymentId: string) {
  return renderMarkup(await view(paymentId));
}

async function digestOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { digest?: string }).digest;
  }
  return undefined;
}

/** The receipt's term and value pairs, in order. */
function lines(root: MarkupElement): [string, string][] {
  const terms = findAll(root, byTag("dt")).map(textOf);
  const values = findAll(root, byTag("dd")).map(textOf);
  return terms.map((term, index) => [term, values[index]]);
}

function notice(root: MarkupElement): MarkupElement | undefined {
  return find(root, byAttr("data-slot", "status-panel"));
}

let admin: User;
let member: User;

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  await resetDatabase();
  await db.gymSettings.create({ data: { id: 1, name: "Harbour Strength", timeZone: "Asia/Beirut", capacity: 50 } });
  await db.openingHours.createMany({
    data: [1, 2, 3, 4, 5, 6, 7].map((weekday) => ({ weekday, opensAtMin: 360, closesAtMin: 1320 })),
  });
  admin = await createUser({ role: "ADMIN", name: "Desk Admin" });
  member = await createUser({ name: "Dana Payer" });
});

afterEach(() => {
  session.user = null;
  vi.useRealTimers();
});

async function paidMembership(plan?: { id: string }) {
  return createManualMembership({
    actorId: admin.id,
    userId: member.id,
    planId: (plan ?? (await createPlan({ name: "Basic", priceCents: 3000 }))).id,
    method: "BANK_TRANSFER",
    reference: "TX-REF-77",
    note: "Paid at the desk by cousin",
  });
}

describe("receipt page", () => {
  it("shows the payer the receipt email's lines with the gym and their name, a Print button and a way back", async () => {
    const { paymentId } = await paidMembership();
    signInAs(member);

    const root = await render(paymentId);
    expect(textOf(find(root, byTag("h1"))!)).toBe("Harbour Strength, Receipt");
    expect(lines(root)).toEqual([
      ["Receipt number", paymentId],
      ["Paid by", "Dana Payer"],
      ["Plan", "Basic"],
      ["Amount", "US$30.00"],
      ["Method", "Bank transfer"],
      ["Paid on", "2 Dec 2026"],
      ["Covers", "2 Dec 2026 to 2 Jan 2027"],
    ]);
    expect(notice(root)).toBeUndefined();
    const print = find(root, byTag("button"));
    expect(textOf(print!)).toBe("Print");
    expect(print!.attrs.type).toBe("button");
    const back = find(root, byTag("a"));
    expect(back!.attrs.href).toBe("/account/membership#payments");
    expect(textOf(back!)).toBe("Back to your membership");
  });

  it("shows an admin the receipt with a link back to the membership", async () => {
    const { paymentId, membershipId } = await paidMembership();
    signInAs(admin);

    const root = await render(paymentId);
    expect(lines(root)).toContainEqual(["Paid by", "Dana Payer"]);
    const back = find(root, byTag("a"));
    expect(back!.attrs.href).toBe(`/admin/memberships/${membershipId}`);
    expect(textOf(back!)).toBe("Back to the membership");
  });

  it("marks the receipt for the print styles, inside the page's one main", async () => {
    const { paymentId } = await paidMembership();
    signInAs(member);

    const root = await renderServerMarkup(<ReceiptPage params={Promise.resolve({ paymentId })} searchParams={Promise.resolve({})} />);
    const main = findAll(root, byTag("main"));
    expect(main).toHaveLength(1);
    const receipt = find(main[0], byAttr("data-print", "receipt"));
    expect(receipt).toBeDefined();
    expect(find(receipt!, byTag("h1"))).toBeDefined();
  });

  it("sends a signed-out visitor to sign in and back to this receipt", async () => {
    const { paymentId } = await paidMembership();

    expect(await digestOf(view(paymentId))).toContain(`/sign-in?next=${encodeURIComponent(`/receipts/${paymentId}`)}`);
  });

  it("gives another member, the Couples partner, an admin without two-factor, and a malformed or unknown id the same not-found page", async () => {
    const partner = await createUser({ name: "Pat Partner" });
    const { paymentId, membershipId } = await paidMembership(await createCouplesPlan({ name: "Couples" }));
    await createSeat(membershipId, partner.id, { role: "PARTNER" });
    const cases: [User, string][] = [
      [await createUser({ name: "Someone Else" }), paymentId],
      [partner, paymentId],
      [await createUser({ role: "ADMIN", twoFactorEnabled: false }), paymentId],
      [member, "not-a-uuid"],
      [member, MISSING_ID],
      [admin, "not-a-uuid"],
      [admin, MISSING_ID],
    ];

    for (const [viewer, id] of cases) {
      signInAs(viewer);
      expect(await digestOf(view(id))).toBe(NOT_FOUND_DIGEST);
    }
  });

  it.each(["PENDING", "FAILED"] as const)("gives a %s payment not found, to its payer and to an admin", async (status) => {
    const { membershipId } = await paidMembership();
    const { id: paymentId } = await db.payment.create({
      data: { membershipId, userId: member.id, method: "STRIPE", status, amountCents: 3000, paidAt: NOW, createdAt: NOW },
    });

    for (const viewer of [member, admin]) {
      signInAs(viewer);
      expect(await digestOf(view(paymentId))).toBe(NOT_FOUND_DIGEST);
    }
  });

  it("says at the top, in words, that a payment was voided and when", async () => {
    const { paymentId } = await paidMembership();
    vi.setSystemTime(new Date(NOW.getTime() + 2 * 24 * HOUR));
    await voidPayment({ actorId: admin.id, paymentId, reason: "Recorded twice" });
    signInAs(member);

    const root = await render(paymentId);
    const panel = notice(root);
    expect(panel).toBeDefined();
    expect(textOf(find(panel!, byAttr("data-slot", "badge"))!)).toBe("Voided");
    expect(textOf(panel!)).toContain("This payment was voided on 4 Dec 2026, so it no longer counts as paid.");
    const order = findAll(root, (element) => element.attrs["data-slot"] === "status-panel" || element.tag === "dl");
    expect(order.map((element) => element.tag)).toEqual(["div", "dl"]);
  });

  it("says how much was refunded and when, in part and in full", async () => {
    const { paymentId, membershipId } = await paidMembership();
    const { paymentId: extension } = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });
    await refundPayment({ actorId: admin.id, paymentId, amountCents: 1250, reason: "Goodwill" });
    await refundPayment({ actorId: admin.id, paymentId: extension, amountCents: 3000, reason: "Moved away" });
    signInAs(member);

    const partly = notice(await render(paymentId));
    expect(textOf(find(partly!, byAttr("data-slot", "badge"))!)).toBe("Partly refunded");
    expect(textOf(partly!)).toContain("US$12.50 of US$30.00 was refunded on 2 Dec 2026.");

    const full = notice(await render(extension));
    expect(textOf(find(full!, byAttr("data-slot", "badge"))!)).toBe("Refunded");
    expect(textOf(full!)).toContain("The full amount, US$30.00, was refunded on 2 Dec 2026.");
  });

  it("starts an extension's covered days the day after the previous end, like the email", async () => {
    const { membershipId } = await paidMembership();
    const { paymentId } = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH" });
    signInAs(member);

    expect(lines(await render(paymentId))).toContainEqual(["Covers", "3 Jan to 2 Feb 2027"]);
  });

  it("shows no reference, note, recorder or reason, to an admin either", async () => {
    const { paymentId, membershipId } = await paidMembership();
    const { paymentId: extension } = await extendFromCurrentEnd({ actorId: admin.id, membershipId, method: "CASH", reference: "TX-EXT-88" });
    await voidPayment({ actorId: admin.id, paymentId: extension, reason: "Recorded twice" });
    await refundPayment({ actorId: admin.id, paymentId, amountCents: 500, reason: "Goodwill gesture" });

    for (const viewer of [admin, member]) {
      signInAs(viewer);
      for (const id of [paymentId, extension]) {
        const text = textOf(await render(id));
        for (const hidden of ["TX-REF-77", "TX-EXT-88", "Paid at the desk by cousin", "Desk Admin", "Recorded twice", "Goodwill gesture", "Reference", "Note", "Recorded by", "Reason"]) {
          expect(text).not.toContain(hidden);
        }
      }
    }
  });
});
