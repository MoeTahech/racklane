import { describe, expect, it, vi } from "vitest";
import { ActionResultsProvider } from "@/components/action-results";
import { groupFreezes, type PrimaryMemberAction } from "@/lib/memberships-ui/display";
import { freezePreview } from "@/lib/memberships-ui/freeze-preview";
import type { MyFreeze, MyMembership, PlanSummary } from "@/lib/services/memberships/queries";
import { startOfZonedDay } from "@/lib/time";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf, type MarkupElement } from "../../../../tests/support/markup";
import { FreezeDaysHint, FreezeEndDates, FreezeRequestForm } from "./membership-actions";
import { MembershipOverview } from "./membership-overview";
import type { TrialOffer } from "./membership-panel";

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

type RenderOptions = {
  primary?: PrimaryMemberAction;
  addOns?: readonly MyMembership[];
  offers?: readonly TrialOffer[];
  hadMembership?: boolean;
};

function renderOverview(base: MyMembership | null, { primary = null, addOns = [], offers = [], hadMembership = false }: RenderOptions = {}) {
  return renderMarkup(
    <ActionResultsProvider>
      <MembershipOverview
        base={base}
        groups={groupFreezes(base?.freezes ?? [], NOW)}
        addOns={addOns}
        offers={offers}
        memberName="Dana Haddad"
        hadMembership={hadMembership}
        timeZone={TZ}
        now={NOW}
        primary={primary}
      />
    </ActionResultsProvider>,
  );
}

const render = (overrides: Partial<MyMembership> = {}, options?: RenderOptions) => renderOverview(membership(overrides), options);

const buttonLabels = (root: MarkupElement) => findAll(root, byTag("button")).map(textOf);
const progressBar = (root: MarkupElement) => find(root, byAttr("role", "progressbar"));
const progressFill = (root: MarkupElement) => find(root, byAttr("data-slot", "progress-fill"));
const pass = (root: MarkupElement) => find(root, byAttr("data-slot", "pass-card"))!;
const sidePanel = (root: MarkupElement) => find(root, byAttr("data-slot", "side-panel"));
const lines = (root: MarkupElement) => findAll(root, byAttr("data-slot", "side-panel-line"));
const openFreezes = (root: MarkupElement) => findAll(root, byAttr("data-slot", "open-freeze"));
const heading = (root: MarkupElement, text: string) =>
  find(root, (el) => (el.tag === "h2" || el.tag === "h3" || el.attrs.role === "heading") && textOf(el) === text);

const FREEZE: MyFreeze = {
  id: "0190f2a0-0000-7000-8000-0000000000f1",
  status: "APPROVED",
  startsAt: startOfZonedDay({ year: 2026, month: 12, day: 10 }, TZ),
  endsAt: startOfZonedDay({ year: 2026, month: 12, day: 17 }, TZ),
  category: "TRAVEL",
  reason: null,
  requestedAt: at(-DAY),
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

describe("MembershipOverview card", () => {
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

  it("notes an approved freeze ahead under the bar, on a warm card", () => {
    const card = pass(render({ freezes: [FREEZE] }));
    expect(textOf(card)).toContain("Day 6 of 31Includes a freeze, 10 to 16 Dec 2026 (7 days)");
    expect(card.attrs["data-tone"]).toBe("warm");
    expect(classesOf(progressFill(card))).toContain("bg-primary");
  });

  it("turns blue while a freeze runs: its days, its dates and the new last day, with the same bar", () => {
    const card = pass(render({ status: "FROZEN", usable: false, freezes: [RUNNING] }));
    expect(card.attrs["data-tone"]).toBe("cold");
    expect(classesOf(progressFill(card))).toContain("bg-pass-ice");
    const text = textOf(card);
    expect(text).toContain("Frozen25 days left");
    expect(text).toContain("Paused. 7 days are added at the end.Day 6 of 31");
    expect(text).toContain("Frozen1 to 7 Dec 2026");
    expect(text).toContain("New last day27 Dec 2026, until 10:00");
    expect(text).not.toContain("Started");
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

describe("MembershipOverview without a base membership", () => {
  const trial: TrialOffer = { kind: "GYM", eligibility: { eligible: true, planId: "trial", planName: "Gym Trial", endsAt: at(11 * HOUR) } };
  const emptyText = (options: RenderOptions) => textOf(find(renderOverview(null, options), byAttr("data-slot", "empty"))!);

  it("says there is none yet, or none now, and how to get one", () => {
    expect(emptyText({ offers: [trial] })).toBe("No membership yetStart a free trial, or visit the front desk to join.");
    expect(emptyText({ hadMembership: true })).toBe("No current membershipVisit the front desk to join.");
  });

  it("has no panel without anything to put in it", () => {
    expect(sidePanel(renderOverview(null))).toBeUndefined();
  });

  it("has the panel alone for someone with only a pack", () => {
    const pack = membership({ plan: { ...PLAN, type: "ADDON", name: "Class Pack", classAccess: "CREDITS", credits: 10 }, creditBalance: 7 });
    const root = renderOverview(null, { addOns: [pack] });
    expect(find(root, byAttr("data-slot", "empty"))).toBeUndefined();
    expect(pass(root)).toBeUndefined();
    expect(textOf(lines(root)[0])).toContain("Class Pack7 of 10 credits left");
  });
});

describe("MembershipOverview as a partner", () => {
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

  it("shows an approved freeze without a cancel button", () => {
    const root = render({ ...partnerSeat, freezes: [{ ...FREEZE, category: null, requestedAt: null }] });
    expect(openFreezes(root)).toHaveLength(1);
    expect(textOf(openFreezes(root)[0])).toContain("Approved");
    expect(buttonLabels(root)).toEqual(["Leave membership"]);
  });
});

describe("MembershipOverview as the owner", () => {
  it("shows no Leave and no partner line", () => {
    const root = render();
    expect(buttonLabels(root)).not.toContain("Leave membership");
    expect(textOf(root)).not.toContain("Shared with you");
  });

  const headings = (root: MarkupElement) => findAll(root, byAttr("role", "heading")).map((el) => [textOf(el), el.attrs["aria-level"]]);

  it("has one panel with a part for freezes and one for the partner, each with a level 2 heading", () => {
    expect(findAll(render({ freezeRequest: AVAILABLE, canInvite: true }), byAttr("data-slot", "side-panel"))).toHaveLength(1);
    expect(headings(render({ freezeRequest: AVAILABLE, canInvite: true }))).toEqual([
      ["Need a break?", "2"],
      ["Partner", "2"],
    ]);
    expect(headings(render({ freezes: [PENDING] }))).toEqual([["Freezes", "2"]]);
    expect(headings(render(partnerSeat))).toEqual([["Shared membership", "2"]]);
  });

  it("has no panel when there is nothing to manage", () => {
    expect(sidePanel(render())).toBeUndefined();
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
});

describe("MembershipOverview freezes", () => {
  it("shows the owner's freeze days left, and the days still waiting for approval", () => {
    const root = render({ freezeDays: { left: 23, cap: 30, pendingDays: 7 }, freezes: [PENDING] });
    const paragraphs = findAll(sidePanel(root)!, byTag("p")).map(textOf);
    expect(paragraphs).toEqual(expect.arrayContaining(["23 of 30 freeze days left (per 12 months)", "7 days waiting for approval"]));
    expect(textOf(render({ freezeDays: { left: 23, cap: 30, pendingDays: 0 } }))).not.toContain("waiting for approval");
    expect(textOf(render(partnerSeat))).not.toContain("freeze days left");
  });

  it("says when a freeze can't start any more before the membership ends", () => {
    const text = "A freeze can't start any more before this membership ends.";
    const freezeDays = { left: 30, cap: 30, pendingDays: 0 };
    expect(textOf(render({ freezeDays }))).toContain(text);
    expect(textOf(render({ freezeDays, freezes: [PENDING] }))).not.toContain(text);
    expect(textOf(render({ freezeDays, status: "FROZEN", usable: false, freezes: [RUNNING] }))).not.toContain(text);
  });

  it("explains freezes to the owner only when a freeze can be requested", () => {
    const intro = "Pause your membership. The days are added back at the end.";
    const freezeDays = { left: 30, cap: 30, pendingDays: 0 };
    expect(textOf(render({ freezeDays, freezeRequest: AVAILABLE }))).toContain(intro);
    expect(textOf(render({ freezeDays, freezeRequest: null, freezes: [FREEZE] }))).not.toContain(intro);
    expect(textOf(render({ freezeDays: { ...freezeDays, left: 0 }, freezeRequest: { state: "no_days_left", capDays: 30 } }))).not.toContain(
      intro,
    );
    expect(textOf(render({ freezeRequest: { state: "not_on_plan" } }))).not.toContain(intro);
  });

  it("offers Request a freeze as a button that opens a dialog, filled only as the primary action", () => {
    const trigger = (root: MarkupElement) => find(root, (el) => el.tag === "button" && textOf(el) === "Request a freeze");
    const outline = trigger(render({ freezeRequest: AVAILABLE }));
    expect(outline?.attrs).toMatchObject({ "aria-haspopup": "dialog", "aria-expanded": "false" });
    expect(find(render({ freezeRequest: AVAILABLE }), byTag("form"))).toBeUndefined();
    expect(classesOf(outline)).not.toContain("bg-primary");
    expect(classesOf(trigger(render({ freezeRequest: AVAILABLE }, { primary: "request_freeze" })))).toContain("bg-primary");
  });

  it("offers no request when a freeze can't be requested", () => {
    for (const freezeRequest of [null, { state: "not_on_plan" }, { state: "no_days_left", capDays: 30 }] as const) {
      expect(buttonLabels(render({ freezeRequest }))).not.toContain("Request a freeze");
    }
  });

  it("shows a pending freeze with Cancel request", () => {
    const [panel] = openFreezes(render({ freezes: [PENDING] }));
    const text = textOf(panel);
    expect(text).toContain("Pending");
    expect(text).toContain("Freeze 10 to 16 Dec 2026 (7 days)");
    expect(text).toContain("Waiting for front desk approval. Your end date moves when it is approved.");
    expect(findAll(panel, byTag("button")).map(textOf)).toEqual(["Cancel request"]);
  });

  it("shows an approved freeze with the moved end date and Cancel freeze", () => {
    const [panel] = openFreezes(render({ freezes: [FREEZE] }));
    expect(textOf(panel)).toContain("Your end date has moved to 27 Dec 2026.");
    expect(textOf(panel)).not.toContain("Approved.");
    expect(findAll(panel, byTag("button")).map(textOf)).toEqual(["Cancel freeze"]);
  });

  it("says when a running freeze is over, without a cancel button, and tells the owner why", () => {
    const root = render({ status: "FROZEN", usable: false, freezes: [RUNNING] });
    expect(heading(root, "On a break")?.attrs["aria-level"]).toBe("2");
    expect(textOf(root)).toContain("Your membership starts again on Tuesday 8 December. See you then!");
    expect(textOf(root)).toContain("A freeze can't be cancelled once it has started.");
    expect(openFreezes(root)).toHaveLength(0);
    expect(buttonLabels(root)).not.toContain("Cancel freeze");

    const partner = render({ ...partnerSeat, status: "FROZEN", usable: false, freezes: [{ ...RUNNING, category: null, requestedAt: null }] });
    expect(heading(partner, "On a break")).toBeDefined();
    expect(textOf(partner)).toContain("starts again on Tuesday 8 December");
    expect(textOf(partner)).not.toContain("cancelled");
  });

  it("leaves past freezes to their own section", () => {
    const rejected: MyFreeze = { ...FREEZE, status: "REJECTED", reason: "Closed for repairs" };
    const completed: MyFreeze = { ...FREEZE, id: "freeze-3", status: "COMPLETED" };
    expect(sidePanel(render({ freezes: [rejected, completed] }))).toBeUndefined();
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
  const renderForm = () =>
    renderMarkup(
      <FreezeRequestForm
        membershipId={MEMBERSHIP_ID}
        earliestStart="2026-12-04"
        earliestLabel="4 Dec 2026"
        membershipLastDay={{ year: 2026, month: 12, day: 27 }}
        maxDays={30}
        daysLeft={22}
      />,
    );

  it("asks for the first and last day from the earliest start, side by side from sm", () => {
    const root = renderForm();
    const first = find(root, byAttr("name", "firstDay"));
    const last = find(root, byAttr("name", "lastDay"));
    expect(first?.attrs.type).toBe("date");
    expect(last?.attrs.type).toBe("date");
    expect(first?.attrs.min).toBe("2026-12-04");
    expect(textOf(root)).toContain("Earliest: 4 Dec 2026");
    const dates = first!.parent!.parent!;
    expect(find(dates, byAttr("name", "lastDay"))).toBeDefined();
    expect(classesOf(dates).filter((name) => name.includes("grid-cols-"))).toEqual(["sm:grid-cols-2"]);
  });

  it("asks for a required reason as a tile per category, with none chosen yet", () => {
    const group = find(renderForm(), byAttr("role", "radiogroup"))!;
    expect(textOf(find(group, byTag("legend"))!)).toBe("Reason");
    expect(group.attrs["aria-required"]).toBe("true");
    const radios = findAll(group, byAttr("name", "category"));
    expect(radios.map((radio) => [radio.attrs.type, radio.attrs.value, textOf(radio.parent!)])).toEqual([
      ["radio", "TRAVEL", "Travel"],
      ["radio", "INJURY_OR_ILLNESS", "Injury or illness"],
      ["radio", "WORK", "Work"],
      ["radio", "OTHER", "Other"],
    ]);
    expect(radios.filter((radio) => "checked" in radio.attrs)).toEqual([]);
  });

  it("keeps its one button in the footer, with who approves the freeze under it", () => {
    const form = find(renderForm(), byTag("form"))!;
    const footer = find(form, byAttr("data-slot", "form-footer"))!;
    expect(findAll(form, byTag("button")).map(textOf)).toEqual(["Request freeze"]);
    expect(classesOf(find(footer, byTag("button")))).toContain("bg-primary");
    expect(textOf(footer)).toBe("Request freezeThe front desk approves it before it starts.");
  });

  it("submits by script, so a refused request keeps the dates", () => {
    const form = find(renderForm(), byTag("form"));
    expect(form?.attrs.action).toBeUndefined();
    expect(form?.attrs.method).toBe("post");
    expect(form?.attrs.noValidate).toBeDefined();
  });

  it("says under the last day how long a freeze can be, in the one line screen readers hear when it changes", () => {
    const root = renderForm();
    const [line, ...others] = findAll(find(root, byAttr("data-slot", "form-fields"))!, byAttr("role", "status"));
    expect(others).toEqual([]);
    expect(textOf(line)).toBe("Up to 30 days, both days included.");
    const hintId = find(root, byAttr("name", "lastDay"))?.attrs["aria-describedby"] as string;
    expect(find(find(root, byAttr("id", hintId))!, byAttr("role", "status"))).toBeDefined();
  });

  it("shows the end date now and, until the days are chosen, none after the freeze", () => {
    const box = find(renderForm(), byTag("dl"))!;
    expect(findAll(box, byTag("dt")).map(textOf)).toEqual(["Ends now", "Ends after the freeze"]);
    expect(findAll(box, byTag("dd")).map(textOf)).toEqual(["27 Dec 2026", "Choose your days"]);
  });
});

describe("the freeze form's chosen dates", () => {
  function chosen(lastDay: number, { daysLeft = 30, membershipLastDay = { year: 2027, month: 2, day: 16 } } = {}) {
    const preview = freezePreview({
      firstDay: { year: 2027, month: 1, day: 5 },
      lastDay: { year: 2027, month: 1, day: lastDay },
      earliestStart: { year: 2027, month: 1, day: 3 },
      membershipLastDay,
      maxDays: 30,
      daysLeft,
    });
    const line = renderMarkup(<FreezeDaysHint preview={preview} maxDays={30} daysLeft={daysLeft} />);
    const box = renderMarkup(<FreezeEndDates membershipLastDay={membershipLastDay} preview={preview} />);
    return {
      line: textOf(line),
      bold: findAll(line, (el) => classesOf(el).includes("font-semibold")).map(textOf),
      ends: findAll(box, byTag("dd")).map(textOf),
    };
  }

  it("names the days and those left under the last day, and both end dates with their year in the box", () => {
    expect(chosen(12)).toEqual({
      line: "8 days, you have 30 left. Ends after the freeze: 24 Feb 2027.",
      bold: ["8 days"],
      ends: ["16 Feb 2027", "24 Feb 2027"],
    });
    expect(chosen(5).line).toBe("1 day, you have 30 left. Ends after the freeze: 17 Feb 2027.");
    expect(chosen(12, { membershipLastDay: { year: 2027, month: 12, day: 27 } }).ends).toEqual(["27 Dec 2027", "4 Jan 2028"]);
  });

  it("says how many days are left, and no new end date, for more days than that", () => {
    expect(chosen(29, { daysLeft: 22 })).toEqual({
      line: "25 days. You have 22 freeze days left.",
      bold: ["25 days."],
      ends: ["16 Feb 2027", "Choose your days"],
    });
    expect(chosen(6, { daysLeft: 1 }).line).toBe("2 days. You have 1 freeze day left.");
  });

  it("goes back to the rule while the dates can't be right", () => {
    expect(chosen(4)).toEqual({
      line: "Up to 30 days, both days included.",
      bold: [],
      ends: ["16 Feb 2027", "Choose your days"],
    });
  });
});

describe("MembershipOverview partner cooldown", () => {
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

describe("MembershipOverview add-ons", () => {
  const ADDON = {
    ...PLAN,
    type: "ADDON",
    billing: "ONE_TIME",
    openAccess: false,
    classAccess: "CREDITS",
    durationMode: "ROLLING",
    durationDays: 7,
    intervalMonths: null,
    maxMembers: 1,
  } as const;

  function addon(plan: PlanSummary, creditBalance: number) {
    return lines(
      render(
        {},
        {
          addOns: [
            membership({
              plan,
              currentPeriodStart: new Date("2026-11-30T19:15:00.000Z"),
              currentPeriodEnd: new Date("2026-12-07T19:15:00.000Z"),
              creditBalance,
            }),
          ],
        },
      ),
    )[0];
  }

  it("shows a Class Trial's credit and its end, without a day count", () => {
    const line = addon({ ...ADDON, name: "Class Trial", credits: 1, trialKind: "CLASS" }, 1);
    expect(heading(line, "Class Trial")?.tag).toBe("h2");
    expect(findAll(line, byTag("p")).map(textOf)).toEqual(["1 credit left", "Ends 7 Dec 2026, until 21:15"]);
    expect(textOf(line)).toContain("Active");
  });

  it("shows another add-on's credits, days and end", () => {
    const line = addon({ ...ADDON, name: "Class Pack", credits: 10 }, 9);
    expect(findAll(line, byTag("p")).map(textOf)).toEqual(["9 of 10 credits left", "5 days left, ends 7 Dec 2026, until 21:15"]);
  });

  it("calls a pack without credits used up", () => {
    const line = addon({ ...ADDON, name: "Class Pack", credits: 10 }, 0);
    expect(textOf(line)).toBe("Class PackAll 10 credits usedUsed up");
  });
});
