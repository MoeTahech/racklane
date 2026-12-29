import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PublicPlan } from "@/lib/memberships-ui/plan-builder";
import type { PublicOffer } from "@/lib/services/memberships/public-offer";
import { addDaysToDate, addMonthsToDate, localDaysBetween } from "@/lib/time";
import {
  byAttr,
  byTag,
  classesOf,
  elements,
  find,
  findAll,
  renderMarkup,
  renderServerMarkup,
  textOf,
  type MarkupElement,
} from "../../../tests/support/markup";
import { MembershipStory } from "./membership-story";
import { PIN_SCRIPT, STEP_COUNT } from "./story-pin";

const { connection, loadPublicOffer } = vi.hoisted(() => ({
  connection: vi.fn<() => Promise<void>>(),
  loadPublicOffer: vi.fn<() => Promise<PublicOffer | null>>(),
}));

vi.mock("@/lib/services/memberships/public-offer", () => ({ loadPublicOffer }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection,
}));

const basic = { name: "Basic", classAccess: "NONE", maxMembers: 1 } as const;
const MONTHLY: PublicPlan = { ...basic, intervalMonths: 1, priceCents: 3000, maxFreezeDaysPerYear: 0 };
const THREE_MONTHS: PublicPlan = { ...basic, intervalMonths: 3, priceCents: 8100, maxFreezeDaysPerYear: 30 };

const withPlans = (plans: PublicPlan[]) => {
  loadPublicOffer.mockResolvedValue({ timeZone: "Asia/Beirut", openingHours: [], plans, dayPassCents: 1000 });
  return renderServerMarkup(<MembershipStory />);
};

beforeEach(() => {
  vi.resetAllMocks();
  connection.mockResolvedValue(undefined);
});

const stepsOf = (page: MarkupElement) => elements(find(page, byTag("ol"))!);
const cardOf = (step: MarkupElement) => find(step, (node) => textOf(node) === "Example")!.parent!.parent!.parent!.parent!;
const receiptOf = (page: MarkupElement) => textOf(cardOf(stepsOf(page)[3]));

describe("the plain list the server sends", () => {
  const page = renderMarkup(<MembershipStory />);
  const steps = stepsOf(page);

  it("is a section named by its heading, with one list of four steps", () => {
    const section = find(page, byTag("section"))!;
    expect(section.attrs.id).toBe("membership");
    const heading = find(section, byAttr("id", section.attrs["aria-labelledby"]))!;
    expect([heading.tag, textOf(heading)]).toEqual(["h2", "Your membership"]);
    expect(findAll(page, byTag("ol"))).toHaveLength(1);
    expect(steps.map((step) => step.tag)).toEqual(Array(STEP_COUNT).fill("li"));
  });

  it("has a heading, a text, a photo and an example card in each step, the heading first", () => {
    expect(findAll(page, byTag("h3")).map(textOf)).toEqual([
      "Know where you stand",
      "Life happens. Freeze it",
      "Train together",
      "Every receipt, kept",
    ]);
    for (const step of steps) {
      expect(textOf(step).startsWith(textOf(find(step, byTag("h3"))!))).toBe(true);
      expect(textOf(find(step, byTag("p"))!)).toMatch(/\.$/);
      const photos = findAll(step, byTag("img"));
      expect(photos).toHaveLength(1);
      expect(photos[0].attrs).toMatchObject({ alt: "", loading: "lazy", "data-nimg": "fill" });
      expect(findAll(step, (node) => textOf(node) === "Example" && elements(node).length === 0)).toHaveLength(1);
    }
  });

  it("gives the first two photos, portraits, their own sizes", () => {
    const sizes = steps.map((step) => find(step, byTag("img"))!.attrs.sizes);
    expect(sizes[1]).toBe(sizes[0]);
    expect(sizes[2]).not.toBe(sizes[0]);
    expect(sizes[3]).toBe(sizes[2]);
  });

  it("isn't pinned and has no button before the script runs", () => {
    expect(find(page, byAttr("data-pinned"))).toBeUndefined();
    expect(find(page, byTag("button"))).toBeUndefined();
  });

  it("changes nothing in the list by itself: every fold and fade waits for the pinned form", () => {
    const hiding = findAll(page, () => true)
      .flatMap(classesOf)
      .filter((name) => /(^|:)(invisible|hidden|sr-only|opacity-0|grid-rows-\[0fr\])$/.test(name));
    // The lines under the pinned steps are decoration, so the list leaves them out.
    expect(hiding.filter((name) => !name.includes("pinned"))).toEqual(Array(STEP_COUNT).fill("hidden"));
    expect(hiding.some((name) => name.endsWith("invisible"))).toBe(false);
  });

  it("decides about pinning right after the measured element, before the browser reads the steps", () => {
    const [probe, script] = elements(find(page, byTag("section"))!);
    expect(probe.attrs["data-slot"]).toBe("story-probe");
    expect(classesOf(probe)).toContain("h-svh");
    expect([script.tag, script.attrs.type, textOf(script)]).toEqual(["script", "text/javascript", PIN_SCRIPT]);
  });

  it("hides the row of small bars from screen readers", () => {
    const bars = steps.slice(0, 2).map((step) => find(step, (node) => classesOf(node).includes("gap-0.75"))!);
    expect(bars.map((row) => row.attrs["aria-hidden"])).toEqual(["true", "true"]);
    expect(bars.map((row) => elements(row).length)).toEqual([31, 34]);
  });
});

describe("the example cards", () => {
  const cards = stepsOf(renderMarkup(<MembershipStory />)).map((step) => textOf(cardOf(step)));

  it("name no year", () => {
    expect(cards.join(" ")).not.toMatch(/\b20\d\d\b/);
  });

  it("agree with each other", () => {
    const start = { year: 2026, month: 11, day: 4 };
    const end = addMonthsToDate(start, 3);
    expect(end).toEqual({ year: 2027, month: 2, day: 4 });
    const days = localDaysBetween(start, end) + 1;
    const freeze = localDaysBetween({ year: 2027, month: 1, day: 10 }, { year: 2027, month: 1, day: 17 }) + 1;

    expect(cards[0]).toContain(`${days - 32} days left day 32 of ${days}`);
    expect(cards[0]).toContain("Last day4 Feb");
    expect(cards[1]).toContain(`+${freeze} days added 10 to 17 Jan`);
    expect(addDaysToDate(end, freeze)).toEqual({ year: 2027, month: 2, day: 12 });
    expect(cards[1]).toContain("New last day12 Feb");
    expect(cards[3]).toContain("Paid in cash, 4 Nov");
    expect(cards[3]).toContain("Covers until 4 Feb");
  });
});

describe("the receipt's amount", () => {
  it("is the price of the plan the builder starts with", async () => {
    expect(receiptOf(await withPlans([MONTHLY, THREE_MONTHS]))).toContain("Basic, 3 months$81Paid in cash");
    expect(receiptOf(await withPlans([{ ...THREE_MONTHS, priceCents: 9050 }]))).toContain("$90.50");
  });

  it.each([
    ["only another length", [MONTHLY]],
    ["only a plan with classes", [{ ...THREE_MONTHS, classAccess: "UNLIMITED" as const }]],
    ["only a plan for two", [{ ...THREE_MONTHS, maxMembers: 2 }]],
    ["no plan", []],
  ])("is left out with %s", async (_name, plans) => {
    const page = await withPlans(plans);
    expect(receiptOf(page)).toContain("Basic, 3 monthsPaid in cash");
    expect(textOf(find(page, byTag("ol"))!)).not.toContain("$");
  });

  it("is left out after a failed read", async () => {
    loadPublicOffer.mockResolvedValue(null);
    expect(receiptOf(await renderServerMarkup(<MembershipStory />))).not.toContain("$");
  });

  it("waits for a visit, in a line that has its height from the start", async () => {
    connection.mockReturnValue(new Promise(() => {}));
    const shell = renderMarkup(<MembershipStory />);
    expect(connection).toHaveBeenCalledOnce();
    expect(loadPublicOffer).not.toHaveBeenCalled();
    expect(receiptOf(shell)).not.toContain("$");
    connection.mockResolvedValue(undefined);
    const line = (page: MarkupElement) => find(page, (node) => textOf(node) === "Basic, 3 months")!;
    const arrived = await withPlans([THREE_MONTHS]);
    const row = find(arrived, (node) => textOf(node) === "Basic, 3 months$81")!;
    expect(classesOf(row)).toContain("min-h-11");
    expect(line(shell).attrs.class).toBe(row.attrs.class);
  });
});
