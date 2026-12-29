import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { APP_NAME } from "@/lib/brand";
import type { PublicOffer } from "@/lib/services/memberships/public-offer";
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
import { LandingFooter } from "./landing-footer";

const { connection, loadPublicOffer } = vi.hoisted(() => ({
  connection: vi.fn<() => Promise<void>>(),
  loadPublicOffer: vi.fn<() => Promise<PublicOffer | null>>(),
}));

vi.mock("@/lib/services/memberships/public-offer", () => ({ loadPublicOffer }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection,
}));

// Monday to Saturday 06:00 to 23:00, Sunday 08:00 to 20:00.
const offer: PublicOffer = {
  timeZone: "Asia/Beirut",
  openingHours: [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
    weekday === 7 ? { weekday, opensAtMin: 480, closesAtMin: 1200 } : { weekday, opensAtMin: 360, closesAtMin: 1380 },
  ),
  plans: [],
  dayPassCents: null,
};

const FRONT_DESK = "Ask at the front desk for our opening hours.";
const NO_SCRIPT = "Turn on JavaScript to see our opening hours, or ask at the front desk.";

beforeEach(() => {
  connection.mockResolvedValue(undefined);
  loadPublicOffer.mockResolvedValue(offer);
});

afterEach(() => {
  vi.resetAllMocks();
});

const hoursColumn = (page: MarkupElement) =>
  findAll(page, byTag("h2")).find((title) => textOf(title) === "Opening hours")!.parent!;

describe("LandingFooter", () => {
  it("has a home link named by the app, the free day and the prototype note", () => {
    const footer = renderMarkup(<LandingFooter />);
    const home = find(footer, byTag("a"))!;
    expect(home.attrs.href).toBe("/");
    expect(textOf(elements(home)[0])).toBe(APP_NAME);
    expect(findAll(footer, byTag("p")).map(textOf)).toEqual([
      "Your first day is free.",
      "Prototype with sample prices, hours and address. Photos: Unsplash and Pexels.",
    ]);
  });

  it("titles its columns in the normal font, and has the address", () => {
    const footer = renderMarkup(<LandingFooter />);
    const titles = findAll(footer, byTag("h2"));
    expect(titles.map(textOf)).toEqual(["Opening hours", "Visit us", "Explore"]);
    expect(titles.flatMap(classesOf)).not.toContain("display-heading");
    expect(textOf(find(footer, byTag("address"))!)).toBe("24 Example StreetSample address");
  });

  it("links to the page's sections and to how to join, in order, in a nav named by its title", () => {
    const nav = find(renderMarkup(<LandingFooter />), byTag("nav"))!;
    expect(textOf(find(nav, byAttr("id", nav.attrs["aria-labelledby"]))!)).toBe("Explore");
    expect(findAll(nav, byTag("a")).map((link) => [link.attrs.href, textOf(link)])).toEqual([
      ["#gym", "The gym"],
      ["#plans", "Plans"],
      ["#membership", "Membership"],
      ["#how-to-join", "How to join"],
    ]);
  });

  it("makes its links 44 px high on touch screens and keeps a focused one clear of the bar", () => {
    const footer = find(renderMarkup(<LandingFooter />), byTag("footer"))!;
    const links = findAll(find(footer, byTag("nav"))!, byTag("a"));
    expect(links.every((link) => classesOf(link).includes("pointer-coarse:min-h-11"))).toBe(true);
    expect(classesOf(footer)).toContain("[&_a]:scroll-mt-21");
  });
});

describe("the footer's opening hours", () => {
  it("lists the days with their times", async () => {
    const list = find(await renderServerMarkup(<LandingFooter />), byTag("dl"))!;
    expect(elements(list).map((line) => elements(line).map((part) => [part.tag, textOf(part)]))).toEqual([
      [["dt", "Monday to Saturday"], ["dd", "06:00 to 23:00"]],
      [["dt", "Sunday"], ["dd", "08:00 to 20:00"]],
    ]);
  });

  it.each([
    ["after a failed read", null],
    ["without opening hours", { ...offer, openingHours: [] }],
  ])("sends visitors to the front desk %s", async (_name, loaded) => {
    loadPublicOffer.mockResolvedValue(loaded);
    const page = await renderServerMarkup(<LandingFooter />);
    expect(textOf(hoursColumn(page))).toBe(`Opening hours${FRONT_DESK}`);
    expect(find(page, byTag("dl"))).toBeUndefined();
  });

  it("has no hours in the shell, only the sentence for visitors without JavaScript, and reads nothing", () => {
    connection.mockReturnValue(new Promise(() => {}));
    const column = hoursColumn(renderMarkup(<LandingFooter />));
    expect(textOf(column)).not.toMatch(/\d\d:\d\d/);
    expect(findAll(column, byTag("noscript")).map(textOf)).toEqual([NO_SCRIPT]);
    expect(connection).toHaveBeenCalledOnce();
    expect(loadPublicOffer).not.toHaveBeenCalled();
  });

  it("keeps the same space before and after they arrive", async () => {
    const space = "min-h-12.5";
    const shell = hoursColumn(renderMarkup(<LandingFooter />));
    expect(classesOf(find(shell, byTag("noscript"))!.parent!)).toContain(space);
    expect(classesOf(find(await renderServerMarkup(<LandingFooter />), byTag("dl")))).toContain(space);
    loadPublicOffer.mockResolvedValue(null);
    expect(classesOf(find(hoursColumn(await renderServerMarkup(<LandingFooter />)), byTag("p")))).toContain(space);
  });
});
