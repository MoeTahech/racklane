import { describe, expect, it, vi } from "vitest";
import { ActionResultsProvider } from "@/components/action-results";
import type { PrimaryMemberAction } from "@/lib/memberships-ui/display";
import type { MyFreeze, MyMembership, MyPayment, PlanSummary } from "@/lib/services/memberships/queries";
import { startOfZonedDay } from "@/lib/time";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf, type MarkupElement } from "../../../../tests/support/markup";
import { FreezeRequestForm } from "./membership-actions";
import { MembershipCard } from "./membership-card";
import { AddonPeriodCard } from "./period-card";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

const TZ = "Asia/Beirut";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
// Wednesday 2 December 2026, 10:00 in Beirut (UTC+2).
const NOW = new Date("2026-12-02T08:00:00.000Z");
const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

const MEMBERSHIP_ID = "0190f2a0-0000-7000-8000-000000000001";

const PLAN: PlanSummary = {
  id: "plan-1",
  name: "Couples Premium",
  type: "BASE",
  billing: "RECURRING",
  openAccess: true,
  classAccess: "UNLIMITED",
  credits: null,
  intervalMonths: 1,
  durationDays: null,
  durationMode: null,
  maxMembers: 2,
  trialKind: null,
  priceCents: 8500,
  currency: "USD",
};

function membership(overrides: Partial<MyMembership> = {}): MyMembership {
  return {
    id: MEMBERSHIP_ID,
    plan: PLAN,
    source: "MANUAL",
    status: "ACTIVE",
    usable: true,
    endedAt: null,
    endsAtClosing: false,
    startsAt: at(-5 * DAY),
    currentPeriodStart: at(-5 * DAY),
    currentPeriodEnd: at(25 * DAY),
    cancelAtPeriodEnd: false,
    creditBalance: null,
    seat: { role: "OWNER", joinedAt: at(-5 * DAY), endedAt: null },
    ownerName: "Sam Owner",
    partners: [],
    pendingInvite: null,
    freezes: [],
    freezeRequest: null,
    freezeDays: null,
    partnerAvailableFrom: null,
    partnerCooldownOutlastsPeriod: false,
    canInvite: false,
    ...overrides,
  };
}

const PAYMENT: MyPayment = {
  id: "payment-1",
  membershipId: MEMBERSHIP_ID,
  planName: "Couples Premium",
  method: "CASH",
  status: "SUCCEEDED",
  amountCents: 8500,
  amountRefundedCents: 0,
  currency: "USD",
  periodStart: at(-5 * DAY),
  periodEnd: at(25 * DAY),
  paidAt: at(-5 * DAY),
  membershipPeriodStart: at(-5 * DAY),
};

type RenderOptions = { payments?: readonly MyPayment[]; primary?: PrimaryMemberAction };

function render(overrides: Partial<MyMembership> = {}, { payments = [], primary = null }: RenderOptions = {}) {
  return renderMarkup(
    <ActionResultsProvider>
      <MembershipCard
        membership={membership(overrides)}
        memberName="Dana Haddad"
        payments={payments}
        timeZone={TZ}
        now={NOW}
        primary={primary}
      />
    </ActionResultsProvider>,
  );
}

const buttonLabels = (root: MarkupElement) => findAll(root, byTag("button")).map(textOf);
const progressBar = (root: MarkupElement) => find(root, byAttr("role", "progressbar"));
const tiles = (root: MarkupElement) => find(root, byAttr("data-slot", "stat-tiles"));
const pass = (root: MarkupElement) => find(root, byAttr("data-slot", "pass-card"))!;
const panels = (root: MarkupElement) => findAll(root, byAttr("data-slot", "status-panel"));
const heading = (root: MarkupElement, text: string) =>
  find(root, (el) => (el.tag === "h2" || el.tag === "h3" || el.attrs.role === "heading") && textOf(el) === text);

const FREEZE: MyFreeze = {
  id: "0190f2a0-0000-7000-8000-0000000000f1",
  status: "APPROVED",
  startsAt: startOfZonedDay({ year: 2026, month: 12, day: 10 }, TZ),
  endsAt: startOfZonedDay({ year: 2026, month: 12, day: 17 }, TZ),
  category: "TRAVEL",
  reason: null,
};
const PENDING: MyFreeze = { ...FREEZE, id: "0190f2a0-0000-7000-8000-0000000000f2", status: "REQUESTED" };

const AVAILABLE = {
  state: "available",
  earliestStart: startOfZonedDay({ year: 2026, month: 12, day: 4 }, TZ),
  daysLeft: 30,
  capDays: 30,
} as const;

const partnerSeat = { seat: { role: "PARTNER" as const, joinedAt: at(-DAY), endedAt: null } };

/** Started yesterday, over in 5 days. */
const RUNNING: MyFreeze = {
  ...FREEZE,
  startsAt: startOfZonedDay({ year: 2026, month: 12, day: 1 }, TZ),
  endsAt: startOfZonedDay({ year: 2026, month: 12, day: 8 }, TZ),
};

describe("MembershipCard period", () => {
  it("is the member's card: their name and the status first, then the period", () => {
    for (const overrides of [{}, partnerSeat]) {
      const text = textOf(pass(render(overrides)));
      expect(text.startsWith("Dana HaddadActive25 days left")).toBe(true);
    }
  });

  it("has no text on its picture, which is only decoration", () => {
    const images = findAll(pass(render()), byTag("img"));
    expect(images.map((image) => image.attrs.alt)).toEqual([""]);
  });

  it("shows days left, the day of the period, and the start and end dates", () => {
    const text = textOf(render());
    expect(text).toContain("25 days left");
    expect(text).toContain("Day 6 of 31");
    expect(text).toContain("Started27 Nov 2026");
    expect(text).toContain("Ends27 Dec 2026, until 10:00");
  });

  it("draws the progress bar with its range and value text", () => {
    const bar = progressBar(render());
    expect(bar?.attrs).toMatchObject({
      "aria-label": "Membership period",
      "aria-valuemin": "1",
      "aria-valuemax": "31",
      "aria-valuenow": "6",
      "aria-valuetext": "Day 6 of 31, 25 days left, ends 27 Dec 2026",
    });
  });

  it("says Last day instead of 0 days left", () => {
    const text = textOf(render({ currentPeriodEnd: at(10 * HOUR) }));
    expect(text).toContain("Last day");
    expect(text).not.toContain("0 days left");
  });

  it("shows the credits left on a base plan with class credits, and none on an unlimited one", () => {
    const credits = render({ plan: { ...PLAN, classAccess: "CREDITS", credits: 8 }, creditBalance: 8 });
    expect(textOf(credits)).toContain("Credits left8");
    expect(textOf(render())).not.toContain("Credits left");
  });

  it("notes an approved freeze ahead under the bar, on a warm card without added days", () => {
    const card = pass(render({ freezes: [FREEZE] }));
    expect(textOf(card)).toContain("Day 6 of 31Includes a freeze, 10 to 16 Dec 2026 (7 days)");
    expect(card.attrs["data-tone"]).toBe("warm");
    expect(find(card, byAttr("data-slot", "progress-added"))).toBeUndefined();
  });

  it("turns blue while a freeze runs: its days, its dates and the new last day, with the same bar", () => {
    const card = pass(render({ status: "FROZEN", usable: false, freezes: [RUNNING] }));
    expect(card.attrs["data-tone"]).toBe("cold");
    const text = textOf(card);
    expect(text).toContain("Frozen25 days left");
    expect(text).toContain("Paused. 7 days are added at the end.Day 6 of 31");
    expect(text).toContain("Frozen1 to 7 Dec 2026");
    expect(text).toContain("New last day27 Dec 2026, until 10:00");
    expect(text).not.toContain("Started");
    expect(find(card, byAttr("data-slot", "progress-added"))).toBeDefined();
    expect(progressBar(card)?.attrs).toMatchObject({
      "aria-label": "Membership period",
      "aria-valuenow": "6",
      "aria-valuetext": "Day 6 of 31, 25 days left, ends 27 Dec 2026",
    });
  });

  it("shows a pass that ends at closing as today, valid until closing, with no bar", () => {
    const root = render({
      endsAtClosing: true,
      plan: { ...PLAN, name: "Day Pass", billing: "ONE_TIME", durationMode: "CALENDAR_DAYS", durationDays: 1, intervalMonths: null, maxMembers: 1 },
      currentPeriodStart: at(-HOUR),
      currentPeriodEnd: new Date("2026-12-02T19:00:00.000Z"),
    });
    expect(textOf(root)).toContain("Today");
    expect(textOf(root)).toContain("Valid until closing (21:00)");
    expect(progressBar(root)).toBeUndefined();
  });
});

describe("MembershipCard stat tiles", () => {
  const SIDE_BY_SIDE = "min-[22rem]:max-lg:grid-cols-2";

  it("shows the owner's freeze days and last payment side by side below the period card", () => {
    const root = render({ freezeDays: { left: 23, cap: 30, pendingDays: 7 } }, { payments: [PAYMENT] });
    const grid = tiles(root);
    expect(classesOf(grid)).toContain(SIDE_BY_SIDE);
    const text = textOf(grid!);
    expect(text).toContain("Freeze days left23 of 30");
    expect(text).toContain("Last payment$85Cash, 27 Nov 2026");
    const lines = findAll(grid!, byTag("p")).map(textOf);
    expect(lines).toContain("per 12 months");
    expect(lines).toContain("7 days waiting for approval");
  });

  it("lets a lone tile take the whole row", () => {
    const grid = tiles(render({}, { payments: [PAYMENT] }));
    expect(textOf(grid!)).toContain("Last payment");
    expect(classesOf(grid)).not.toContain(SIDE_BY_SIDE);
  });

  it("shows a partly refunded payment with its refund", () => {
    const payment: MyPayment = { ...PAYMENT, status: "PARTIALLY_REFUNDED", amountRefundedCents: 2000 };
    const lines = findAll(tiles(render({}, { payments: [payment] }))!, byTag("p")).map(textOf);
    expect(lines).toEqual(expect.arrayContaining(["Cash, 27 Nov 2026", "Refunded $20"]));
  });

  it("hides both tiles for a partner, whose payments are never on the owner's membership", () => {
    const elsewhere: MyPayment = { ...PAYMENT, membershipId: "0190f2a0-0000-7000-8000-000000000099" };
    expect(tiles(render(partnerSeat, { payments: [elsewhere] }))).toBeUndefined();
  });
});

describe("MembershipCard as a partner", () => {
  it("says who shares the membership and offers Leave", () => {
    const root = render(partnerSeat);
    expect(textOf(root)).toContain("Shared with you by Sam Owner.");
    expect(buttonLabels(root)).toContain("Leave membership");
    expect(find(root, byAttr("name", "membershipId"))?.attrs.value).toBe(MEMBERSHIP_ID);
  });

  it("shows no invite form and no partner management", () => {
    const root = render({ ...partnerSeat, canInvite: true });
    expect(find(root, byAttr("name", "email"))).toBeUndefined();
    expect(buttonLabels(root)).not.toContain("Remove");
    expect(buttonLabels(root)).not.toContain("Send invite");
  });

  it("shows an approved freeze as a panel without a cancel button", () => {
    const root = render({ ...partnerSeat, freezes: [{ ...FREEZE, category: null }] });
    expect(panels(root)).toHaveLength(1);
    expect(textOf(panels(root)[0])).toContain("Approved");
    expect(buttonLabels(root)).not.toContain("Cancel freeze");
    expect(textOf(root)).not.toContain("Reason:");
  });
});

describe("MembershipCard as the owner", () => {
  it("shows no Leave and no partner line", () => {
    const root = render();
    expect(buttonLabels(root)).not.toContain("Leave membership");
    expect(textOf(root)).not.toContain("Shared with you");
  });

  const headings = (root: MarkupElement) => findAll(root, byAttr("role", "heading")).map((el) => [textOf(el), el.attrs["aria-level"]]);

  it("has a card for freezes and one for the partner, each with a level 2 heading", () => {
    expect(headings(render({ freezeRequest: AVAILABLE, canInvite: true }))).toEqual([
      ["Need a break?", "2"],
      ["Partner", "2"],
    ]);
    expect(headings(render({ freezes: [PENDING] }))).toEqual([["Freezes", "2"]]);
    expect(headings(render(partnerSeat))).toEqual([["Shared membership", "2"]]);
  });

  it("has neither card when there is nothing to manage", () => {
    expect(headings(render())).toEqual([]);
  });

  it("shows the invite form when a partner can be invited, outline unless it is the primary action", () => {
    const send = (root: MarkupElement) => find(root, (el) => el.tag === "button" && textOf(el) === "Send invite");
    const outline = render({ canInvite: true });
    expect(find(outline, byAttr("name", "email"))).toBeDefined();
    expect(classesOf(send(outline))).not.toContain("bg-primary");
    expect(classesOf(send(render({ canInvite: true }, { primary: "send_invite" })))).toContain("bg-primary");
  });

  it("submits the invite form by script, so a refused invite keeps the email", () => {
    const form = findAll(render({ canInvite: true }), byTag("form")).find((el) => find(el, byAttr("name", "email")));
    expect(form?.attrs.action).toBeUndefined();
    expect(form?.attrs.noValidate).toBeDefined();
  });

  it("shows the pending invite with Resend and Withdraw instead of the invite form", () => {
    const root = render({
      canInvite: true,
      pendingInvite: { id: "invite-1", email: "partner@example.test", createdAt: at(-HOUR), expiresAt: at(2 * DAY) },
    });
    expect(textOf(root)).toContain("partner@example.test");
    expect(find(root, byAttr("name", "email"))).toBeUndefined();
    expect(buttonLabels(root)).toEqual(expect.arrayContaining(["Resend", "Withdraw"]));
  });

  it("lists each partner with a Remove button", () => {
    const root = render({ partners: [{ seatId: "seat-1", name: "Pat Partner", joinedAt: at(-DAY) }] });
    expect(textOf(root)).toContain("Pat Partner");
    expect(buttonLabels(root)).toContain("Remove");
    expect(find(root, byAttr("name", "seatId"))?.attrs.value).toBe("seat-1");
  });

  it("shows nothing about partners when none can join or is waiting", () => {
    expect(textOf(render())).not.toContain("Partner");
  });

  it("links to the payment history when there are payments and something else to manage", () => {
    const withFreezes = { freezeDays: { left: 30, cap: 30, pendingDays: 0 }, freezeRequest: AVAILABLE };
    const link = find(render(withFreezes, { payments: [PAYMENT] }), byAttr("href", "#payments"));
    expect(link && textOf(link)).toBe("Payment history");
    expect(find(render(withFreezes), byAttr("href", "#payments"))).toBeUndefined();
  });

  it("links to the payment history once, on the first card", () => {
    const both = render({ freezeRequest: AVAILABLE, canInvite: true }, { payments: [PAYMENT] });
    expect(findAll(both, byAttr("href", "#payments"))).toHaveLength(1);
    const partnerOnly = render({ canInvite: true }, { payments: [PAYMENT] });
    expect(findAll(partnerOnly, byAttr("href", "#payments"))).toHaveLength(1);
  });

  it("makes no card for the Payment history link alone", () => {
    const root = render({}, { payments: [PAYMENT] });
    expect(headings(root)).toEqual([]);
    expect(find(root, byAttr("href", "#payments"))).toBeUndefined();
  });
});

describe("MembershipCard freezes", () => {
  it("explains freezes to the owner only when a freeze can be requested", () => {
    const intro = "Travelling or injured? Pause your membership and the days are added back to the end.";
    const freezeDays = { left: 30, cap: 30, pendingDays: 0 };
    expect(textOf(render({ freezeDays, freezeRequest: AVAILABLE }))).toContain(intro);
    expect(textOf(render({ freezeDays, freezeRequest: null, freezes: [FREEZE] }))).not.toContain(intro);
    expect(textOf(render({ freezeDays: { ...freezeDays, left: 0 }, freezeRequest: { state: "no_days_left", capDays: 30 } }))).not.toContain(
      intro,
    );
    expect(textOf(render({ freezeRequest: { state: "not_on_plan" } }))).not.toContain(intro);
  });

  it("offers Request a freeze as a collapsed disclosure, filled only as the primary action", () => {
    const trigger = (root: MarkupElement) => find(root, (el) => el.tag === "button" && textOf(el) === "Request a freeze");
    const outline = trigger(render({ freezeRequest: AVAILABLE }));
    expect(outline?.attrs["aria-expanded"]).toBe("false");
    expect(classesOf(outline)).not.toContain("bg-primary");
    expect(classesOf(trigger(render({ freezeRequest: AVAILABLE }, { primary: "request_freeze" })))).toContain("bg-primary");
  });

  it("puts Payment history beside the Request a freeze trigger", () => {
    const root = render({ freezeRequest: AVAILABLE }, { payments: [PAYMENT] });
    const trigger = find(root, (el) => el.tag === "button" && textOf(el) === "Request a freeze");
    expect(find(trigger!.parent!, byAttr("href", "#payments"))).toBeDefined();
  });

  it("offers no request when a freeze can't be requested", () => {
    for (const freezeRequest of [null, { state: "not_on_plan" }, { state: "no_days_left", capDays: 30 }] as const) {
      expect(buttonLabels(render({ freezeRequest }))).not.toContain("Request a freeze");
    }
  });

  it("shows a pending freeze as a panel with Cancel request", () => {
    const root = render({ freezes: [PENDING] });
    const [panel] = panels(root);
    const text = textOf(panel);
    expect(text).toContain("Pending");
    expect(text).toContain("Freeze 10 to 16 Dec 2026 (7 days)");
    expect(text).toContain("Waiting for front desk approval. Your end date moves when it is approved.");
    expect(findAll(panel, byTag("button")).map(textOf)).toEqual(["Cancel request"]);
  });

  it("shows an approved freeze as a panel with the moved end date and Cancel freeze", () => {
    const [panel] = panels(render({ freezes: [FREEZE] }));
    expect(textOf(panel)).toContain("Your end date has moved to 27 Dec 2026.");
    expect(textOf(panel)).not.toContain("Approved.");
    expect(findAll(panel, byTag("button")).map(textOf)).toEqual(["Cancel freeze"]);
  });

  it("says when a running freeze is over, without a panel or a cancel button, and tells the owner why", () => {
    const root = render({ status: "FROZEN", usable: false, freezes: [RUNNING] });
    expect(heading(root, "On a break")?.attrs["aria-level"]).toBe("2");
    expect(textOf(root)).toContain("Your membership starts again on Tuesday 8 December. See you then!");
    expect(textOf(root)).toContain("A freeze can't be cancelled once it has started.");
    expect(panels(root)).toHaveLength(0);
    expect(buttonLabels(root)).not.toContain("Cancel freeze");

    const partner = render({ ...partnerSeat, status: "FROZEN", usable: false, freezes: [{ ...RUNNING, category: null }] });
    expect(heading(partner, "On a break")).toBeDefined();
    expect(textOf(partner)).toContain("starts again on Tuesday 8 December");
    expect(textOf(partner)).not.toContain("cancelled");
  });

  it("keeps the past freezes below a running one", () => {
    const completed: MyFreeze = { ...FREEZE, id: "freeze-3", status: "COMPLETED" };
    const root = render({ status: "FROZEN", usable: false, freezes: [RUNNING, completed] });
    expect(heading(root, "On a break")).toBeDefined();
    expect(heading(root, "Freeze history")).toBeDefined();
    expect(findAll(root, byTag("li"))).toHaveLength(1);
  });

  it("lists past freezes in the history with the owner's reason and the gym's rejection text", () => {
    const rejected: MyFreeze = { ...FREEZE, status: "REJECTED", reason: "Closed for repairs" };
    const completed: MyFreeze = { ...FREEZE, id: "freeze-3", status: "COMPLETED", category: "INJURY_OR_ILLNESS" };
    const root = render({ freezes: [rejected, completed] });
    expect(panels(root)).toHaveLength(0);
    expect(heading(root, "Freeze history")).toBeDefined();
    const text = textOf(root);
    expect(text).toContain("Rejected: Closed for repairs");
    expect(text).toContain("Reason: Travel");
    expect(text).toContain("Reason: Injury or illness");
  });

  it("explains a plan without freezes", () => {
    expect(textOf(render({ freezeRequest: { state: "not_on_plan" } }))).toContain(
      "Couples Premium doesn't include freezes. Ask at the front desk about plans that do.",
    );
  });

  it("says when the freeze days are used up", () => {
    expect(textOf(render({ freezeRequest: { state: "no_days_left", capDays: 30 } }))).toContain(
      "You've used your 30 freeze days for the last 12 months.",
    );
  });
});

describe("FreezeRequestForm", () => {
  function renderForm(daysLeft = 30, capDays = 30, primary = false) {
    return renderMarkup(
      <ActionResultsProvider>
        <FreezeRequestForm
          membershipId={MEMBERSHIP_ID}
          earliestStart="2026-12-04"
          earliestLabel="4 Dec 2026"
          maxDays={30}
          daysLeft={daysLeft}
          capDays={capDays}
          primary={primary}
          onCancel={() => {}}
        />
      </ActionResultsProvider>,
    );
  }

  it("asks for the first and last day from the earliest start", () => {
    const root = renderForm();
    const first = find(root, byAttr("name", "firstDay"));
    const last = find(root, byAttr("name", "lastDay"));
    expect(first?.attrs.type).toBe("date");
    expect(last?.attrs.type).toBe("date");
    expect(first?.attrs.min).toBe("2026-12-04");
  });

  it("makes its Cancel a plain button, so it never submits the filled-in request", () => {
    const form = find(renderForm(), byTag("form"))!;
    const cancel = find(form, (el) => el.tag === "button" && textOf(el) === "Cancel");
    expect(cancel?.attrs.type).toBe("button");
    expect(findAll(form, (el) => el.tag === "button" && el.attrs.type === "submit").map(textOf)).toEqual(["Request freeze"]);
  });

  it("puts its Cancel after the submit in one wrapping row", () => {
    const buttons = findAll(find(renderForm(), byTag("form"))!, byTag("button"));
    expect(buttons.map(textOf)).toEqual(["Request freeze", "Cancel"]);
    expect(buttons[0].parent).toBe(buttons[1].parent);
    expect(classesOf(buttons[0].parent ?? undefined)).toEqual(expect.arrayContaining(["flex", "flex-wrap"]));
  });

  it("fills the submit only as the primary action, never the Cancel", () => {
    const submit = (root: MarkupElement) => find(root, (el) => el.tag === "button" && textOf(el) === "Request freeze");
    const cancel = (root: MarkupElement) => find(root, (el) => el.tag === "button" && textOf(el) === "Cancel");
    expect(classesOf(submit(renderForm()))).not.toContain("bg-primary");
    const primary = renderForm(30, 30, true);
    expect(classesOf(submit(primary))).toContain("bg-primary");
    expect(classesOf(cancel(primary))).not.toContain("bg-primary");
  });

  it("asks for a required reason from the four categories, with none chosen yet", () => {
    const root = renderForm();
    const select = find(root, byAttr("name", "category"));
    expect(select?.tag).toBe("select");
    expect(select?.attrs.required).toBeDefined();
    const label = find(root, (el) => el.tag === "label" && el.attrs.for === select?.attrs.id);
    expect(label && textOf(label)).toBe("Reason");

    const options = findAll(select!, byTag("option"));
    expect(options.map((option) => [option.attrs.value, textOf(option)])).toEqual([
      ["", "Choose a reason"],
      ["TRAVEL", "Travel"],
      ["INJURY_OR_ILLNESS", "Injury or illness"],
      ["WORK", "Work"],
      ["OTHER", "Other"],
    ]);
    expect(options[0].attrs.disabled).toBeDefined();
    expect(options[0].attrs.selected).toBeDefined();
  });

  it("submits by script, so a refused request keeps the dates", () => {
    const form = find(renderForm(), byTag("form"));
    expect(form?.attrs.action).toBeUndefined();
    expect(form?.attrs.noValidate).toBeDefined();
  });

  it("tells the owner how many freeze days are left, with 30 days as the limit for one freeze", () => {
    const text = textOf(renderForm(60, 60));
    expect(text).toContain("60 of 60 freeze days left (per 12 months)");
    expect(text).toContain("Whole days, up to 30.");
  });
});

describe("MembershipCard partner cooldown", () => {
  const availableFrom = startOfZonedDay({ year: 2026, month: 12, day: 16 }, TZ);

  it("shows the date a new partner can be invited, in place of the invite form", () => {
    const root = render({ partnerAvailableFrom: availableFrom, canInvite: false });
    expect(textOf(root)).toContain("You can invite a new partner from 16 Dec 2026.");
    expect(find(root, byAttr("name", "email"))).toBeUndefined();
    expect(buttonLabels(root)).not.toContain("Send invite");
  });

  it("renders the partner section for this line alone", () => {
    const root = render({ partnerAvailableFrom: availableFrom });
    expect(heading(root, "Partner")).toBeDefined();
    expect(buttonLabels(root)).toEqual([]);
  });

  it("says no new partner can join when the cooldown outlasts the membership, with no date or invite form", () => {
    const root = render({ partnerCooldownOutlastsPeriod: true });
    expect(textOf(root)).toContain("A new partner can't join before this membership ends.");
    expect(textOf(root)).not.toContain("You can invite a new partner from");
    expect(find(root, byAttr("name", "email"))).toBeUndefined();
    expect(buttonLabels(root)).toEqual([]);
  });

  it("shows no cooldown line once the invite form is available", () => {
    const root = render({ partnerAvailableFrom: null, canInvite: true });
    expect(textOf(root)).not.toContain("You can invite a new partner from");
    expect(buttonLabels(root)).toContain("Send invite");
  });
});

describe("AddonPeriodCard", () => {
  const ADDON = { ...PLAN, type: "ADDON", billing: "ONE_TIME", classAccess: "CREDITS", durationMode: "ROLLING", durationDays: 7, intervalMonths: null, maxMembers: 1 } as const;

  function addon(plan: PlanSummary, creditBalance: number) {
    return renderMarkup(
      <AddonPeriodCard
        membership={membership({
          plan,
          currentPeriodStart: new Date("2026-11-30T19:15:00.000Z"),
          currentPeriodEnd: new Date("2026-12-07T19:15:00.000Z"),
          creditBalance,
        })}
        timeZone={TZ}
        now={NOW}
      />,
    );
  }

  it("shows a Class Trial's last valid day instead of a day count, with its credits and end", () => {
    const root = addon({ ...ADDON, name: "Class Trial", credits: 1, trialKind: "CLASS" }, 1);
    expect(heading(root, "Class Trial")?.attrs["aria-level"]).toBe("3");
    expect(progressBar(root)).toBeUndefined();
    const text = textOf(root);
    expect(text).toContain("Valid until 7 Dec 2026");
    expect(text).not.toContain("days left");
    expect(text).not.toContain("Day 3 of 8");
    expect(text).toContain("Credits left1");
    expect(text).toContain("Ends7 Dec 2026, until 21:15");
  });

  it("shows another add-on's days and bar", () => {
    const root = addon({ ...ADDON, name: "Class Pack", credits: 10 }, 9);
    expect(progressBar(root)?.attrs).toMatchObject({ "aria-label": "Class Pack period", "aria-valuenow": "3", "aria-valuemax": "8" });
    const text = textOf(root);
    expect(text).toContain("5 days left");
    expect(text).toContain("Day 3 of 8");
    expect(text).toContain("Credits left9");
  });
});
