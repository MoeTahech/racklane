import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LANDING_SECTIONS } from "@/components/layout/nav";
import type { SessionUser } from "@/lib/auth/guards";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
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
import { sessionUser } from "../../../tests/support/session-user";
import { Opening, OpeningHours, OpeningStatusNow } from "./opening";
import Home, { metadata } from "./page";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));
const { connection, loadPublicOffer } = vi.hoisted(() => ({
  connection: vi.fn<() => Promise<void>>(),
  loadPublicOffer: vi.fn<() => Promise<PublicOffer | null>>(),
}));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => session.user }));
vi.mock("@/lib/services/memberships/public-offer", () => ({ loadPublicOffer }));
vi.mock("next/server", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/server")>()),
  connection,
}));

const member = sessionUser({
  id: "00000000-0000-4000-8000-000000000000",
  name: "Pat Member",
  email: "pat@example.test",
  role: "MEMBER",
  twoFactorEnabled: false,
});

// Monday to Saturday 06:00 to 23:00, Sunday 08:00 to 20:00.
const offer: PublicOffer = {
  timeZone: "Asia/Beirut",
  openingHours: [1, 2, 3, 4, 5, 6, 7].map((weekday) =>
    weekday === 7 ? { weekday, opensAtMin: 480, closesAtMin: 1200 } : { weekday, opensAtMin: 360, closesAtMin: 1380 },
  ),
  plans: [],
  dayPassCents: null,
};

const HEADLINE = "Own your lane. Get stronger.";
const FRONT_DESK = "Ask at the front desk for our opening hours.";
const FREE_DAY = "Your first day is free. Create an account and train until we close. No payment needed.";
const NO_SCRIPT_HOURS = "Turn on JavaScript to see our opening hours, or ask at the front desk.";

beforeEach(() => {
  connection.mockResolvedValue(undefined);
  loadPublicOffer.mockResolvedValue(offer);
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2027-01-18T12:00:00+02:00")); // a Monday
});

afterEach(() => {
  session.user = null;
  vi.useRealTimers();
  vi.resetAllMocks();
});

const isInside = (node: MarkupElement, tag: string): boolean =>
  node.parent !== null && (node.parent.tag === tag || isInside(node.parent, tag));

const linksIn = (page: MarkupElement) =>
  findAll(page, byTag("a")).map((link) => ({ href: link.attrs.href, text: textOf(link) }));

const SEE_PLANS = { href: "#plans", text: "See plans" };
const HOW_TO_JOIN = { href: "#how-to-join", text: "How to join" };

const paragraphs = (page: MarkupElement) => findAll(page, byTag("p")).map(textOf);

const statusSlot = (page: MarkupElement) => find(page, byAttr("data-slot", "opening-status"))!;

const headings = (page: MarkupElement, tag: string) => findAll(page, byTag(tag)).map(textOf);

describe("page", () => {
  it("has the opening, the panels, the plans, the membership and the ending in <main>, and the footer after it", () => {
    // Without the photo preloads and the links for visitors without JavaScript.
    const parts = elements(renderMarkup(<Home />)).filter((part) => part.tag !== "link" && part.tag !== "noscript");
    const [main, footer, ...rest] = parts;
    expect(main.tag).toBe("main");
    expect(headings(main, "h1")).toEqual([HEADLINE]);
    expect(headings(main, "h2")).toEqual([
      "Pick your spot",
      "Build your plan",
      "Your membership",
      "Built for athletes",
    ]);
    expect(find(main, byTag("footer"))).toBeUndefined();
    expect(footer.tag).toBe("footer");
    expect(rest).toEqual([]);
  });

  it("sends a signed-in visitor only to their account, in the opening, the pass and the ending", async () => {
    session.user = member;
    loadPublicOffer.mockResolvedValue({ ...offer, dayPassCents: 1000 });
    const main = find(await renderServerMarkup(<Home />), byTag("main"))!;
    const toAccount = { href: "/account", text: "Go to your account" };
    expect(linksIn(main)).toEqual([toAccount, SEE_PLANS, toAccount, HOW_TO_JOIN, toAccount]);
  });

  it("has a target for every link to a place on the page", async () => {
    loadPublicOffer.mockResolvedValue({ ...offer, dayPassCents: 1000 });
    const page = await renderServerMarkup(<Home />);
    const hashes = linksIn(page).flatMap(({ href }) => (href.startsWith("#") ? [href.slice(1)] : []));
    expect(hashes).toContain("how-to-join");
    for (const id of hashes) expect(find(page, byAttr("id", id))?.attrs.tabindex, id).toBe("-1");
  });

  it("hides the glow behind the panels and the plans from screen readers, and never clips around them", () => {
    const glow = find(renderMarkup(<Home />), byAttr("data-slot", "landing-glow"))!;
    expect(glow.attrs["aria-hidden"]).toBe("true");
    expect(textOf(glow)).toBe("");
    expect(findAll(glow, byTag("path"))).toHaveLength(9);
    expect(classesOf(find(glow, byTag("svg")))).toEqual(expect.arrayContaining(["print:hidden", "forced-colors:hidden"]));
    const wrapper = glow.parent!;
    expect(findAll(wrapper, byTag("section")).map((section) => section.attrs.id)).toEqual(["gym", "plans"]);
    expect(classesOf(wrapper).filter((name) => name.includes("overflow"))).toEqual([]);
  });

  it("gives visitors without JavaScript the header's links", () => {
    const noScript = elements(renderMarkup(<Home />)).find((part) => part.tag === "noscript")!;
    expect(linksIn(noScript).map(({ href }) => href)).toEqual(["#gym", "#plans", "#membership", "/sign-in", "/sign-up"]);
  });

  it("has every section the header links to, able to take focus and clear of the bar", () => {
    const page = renderMarkup(<Home />);
    for (const { section } of LANDING_SECTIONS) {
      const target = find(page, byAttr("id", section))!;
      expect(target.attrs.tabindex, section).toBe("-1");
      expect(classesOf(target), section).toContain("scroll-mt-21");
    }
  });

  it("keeps a focused control clear of the bar", () => {
    expect(classesOf(find(renderMarkup(<Home />), byTag("main")))).toContain("[&_:is(a,button,input)]:scroll-mt-21");
  });

  it("loads only the opening's two photos at once", () => {
    const loading = findAll(renderMarkup(<Home />), byTag("img")).map((photo) => photo.attrs.loading);
    expect(loading).toEqual(["eager", "eager", ...Array(10).fill("lazy")]);
  });
});

describe("link preview", () => {
  it("has a title, a description and the app's name", () => {
    expect(metadata.openGraph).toEqual({
      title: HEADLINE,
      description: "Memberships with a free first day, freezes on longer plans, and every receipt in your account.",
      siteName: APP_NAME,
    });
  });

  it("leaves the tab title and the description to the layout", () => {
    expect(Object.keys(metadata)).toEqual(["openGraph"]);
  });

  it("has an image, whose description has the headline and never holds the app's name", () => {
    expect(existsSync(join(__dirname, "opengraph-image.jpg"))).toBe(true);
    const alt = readFileSync(join(__dirname, "opengraph-image.alt.txt"), "utf8");
    expect(alt).toContain(HEADLINE);
    expect(alt.toLowerCase()).not.toContain(APP_NAME.toLowerCase());
  });
});

it("promises neither check-in nor booking", async () => {
  const text = `${textOf(await renderServerMarkup(<Home />))} ${JSON.stringify(metadata)} ${APP_DESCRIPTION}`;
  expect(text).not.toMatch(/check-?\s?in\b|book/i);
});

describe("account button", () => {
  it("offers a signed-out visitor to create an account, next to the plans", async () => {
    expect(linksIn(await renderServerMarkup(<Opening />))).toEqual([
      { href: "/sign-up", text: "Create an account" },
      SEE_PLANS,
    ]);
  });

  it("offers a signed-in visitor their account, next to the plans", async () => {
    session.user = member;
    expect(linksIn(await renderServerMarkup(<Opening />))).toEqual([
      { href: "/account", text: "Go to your account" },
      SEE_PLANS,
    ]);
  });

  it("holds the width of both buttons from the start, so See plans never moves", async () => {
    const slotOf = (page: MarkupElement) => {
      const seePlans = find(page, byAttr("href", "#plans"))!;
      return elements(seePlans.parent!)[0];
    };
    const copies = (page: MarkupElement) => elements(slotOf(page)).filter(byAttr("aria-hidden", "true"));
    const [reserved, arrived] = [renderMarkup(<Opening />), await renderServerMarkup(<Opening />)];
    for (const page of [reserved, arrived]) {
      expect(copies(page).map(textOf)).toEqual(["Go to your account", "Create an account"]);
      expect(copies(page).every((copy) => classesOf(copy).includes("invisible"))).toBe(true);
    }
    expect(classesOf(slotOf(reserved))).toEqual(classesOf(slotOf(arrived)));
    const button = find(slotOf(arrived), byTag("a"))!;
    expect(classesOf(copies(arrived)[0])).toEqual([...classesOf(button), "invisible"]);
  });

  it("keeps the same row height before and after it arrives", async () => {
    const rowHeight = "min-h-13.5";
    const reserved = findAll(renderMarkup(<Opening />), byTag("noscript")).map((node) => classesOf(node.parent!));
    expect(reserved[0]).toContain(rowHeight);
    const link = find(await renderServerMarkup(<Opening />), byTag("a"))!;
    expect(classesOf(link.parent!)).toContain(rowHeight);
    expect(classesOf(link)).toContain("h-13.5");
  });
});

describe("the opening's static shell", () => {
  it("has the headline, the text and both photos", () => {
    const shell = renderMarkup(<Opening />);
    expect(textOf(find(shell, byTag("h1"))!)).toBe(HEADLINE);
    expect(paragraphs(shell)).toEqual([FREE_DAY]);
    expect(textOf(find(find(shell, byTag("p"))!, byTag("strong"))!)).toBe("Your first day is free.");
    const [wall, man] = findAll(shell, byTag("img"));
    expect(wall.attrs).toMatchObject({ alt: "", loading: "eager" });
    expect(man.attrs).toMatchObject({
      alt: "A man pulling a cable row in the gym",
      loading: "eager",
      fetchPriority: "high",
      "data-nimg": "fill",
    });
    expect(man.attrs.src).toContain("man-row");
  });

  it("has no hours and no account link, except for visitors without JavaScript", () => {
    const shell = renderMarkup(<Opening />);
    expect(textOf(shell)).not.toMatch(/\d\d:\d\d|Open now|Closed now/);
    expect(linksIn(shell)).toEqual([
      { href: "/sign-up", text: "Create an account" },
      { href: "/sign-in", text: "Sign in" },
      SEE_PLANS,
    ]);
    const scripted = findAll(shell, byTag("a")).filter((link) => !isInside(link, "noscript"));
    expect(scripted.map((link) => link.attrs.href)).toEqual([SEE_PLANS.href]);
    expect(findAll(shell, byTag("noscript")).map(textOf)).toContain(NO_SCRIPT_HOURS);
    expect(findAll(shell, byAttr("aria-hidden", "true")).some((node) => find(node, byTag("noscript")))).toBe(false);
  });
});

describe("opening hours", () => {
  it("shows the status above the headline and the grouped hours below the text", async () => {
    const page = await renderServerMarkup(<Opening />);
    expect(paragraphs(page)).toEqual([
      "Open now until 23:00",
      FREE_DAY,
      "Monday to Saturday 06:00 to 23:00",
      "Sunday 08:00 to 20:00",
    ]);
    const title = find(page, byTag("h1"))!;
    const parts = elements(title.parent!);
    expect(parts.indexOf(statusSlot(page))).toBe(parts.indexOf(title) - 1);
  });

  it("sets the times apart from the days", async () => {
    const page = await renderServerMarkup(<Opening />);
    const lines = findAll(page, byTag("p")).filter((p) => textOf(p).includes(" to "));
    expect(lines.map((line) => classesOf(line))).toEqual([["text-landing-muted"], ["text-landing-muted"]]);
    const times = lines.map((line) => find(line, byTag("strong"))!);
    expect(times.map(textOf)).toEqual(["06:00 to 23:00", "08:00 to 20:00"]);
    expect(times.every((time) => classesOf(time).includes("text-landing-foreground"))).toBe(true);
  });

  it.each([
    ["after a failed read", null],
    ["without opening hours", { ...offer, openingHours: [] }],
  ])("sends visitors to the front desk %s, with no pill and the account button still there", async (_name, loaded) => {
    loadPublicOffer.mockResolvedValue(loaded);
    const page = await renderServerMarkup(<Opening />);
    expect(paragraphs(page)).toEqual([FREE_DAY, FRONT_DESK]);
    expect(elements(statusSlot(page))).toEqual([]);
    expect(linksIn(page)).toEqual([{ href: "/sign-up", text: "Create an account" }, SEE_PLANS]);
  });

  it("waits for a visit before it reads the offer, and reads the time after it", async () => {
    const steps: string[] = [];
    connection.mockImplementation(async () => {
      steps.push("connection");
    });
    loadPublicOffer.mockImplementation(async () => {
      steps.push("offer");
      vi.setSystemTime(new Date("2027-01-18T23:00:00+02:00"));
      return offer;
    });
    const page = await renderServerMarkup(<OpeningStatusNow />);
    expect(steps).toEqual(["connection", "offer"]);
    expect(paragraphs(page)).toEqual(["Closed now opens tomorrow at 06:00"]);

    steps.length = 0;
    await renderServerMarkup(<OpeningHours />);
    expect(steps).toEqual(["connection", "offer"]);
  });

  it("reads nothing while there is no visit", () => {
    connection.mockReturnValue(new Promise(() => {}));
    renderMarkup(<Home />);
    // The status, the hours in the opening and the footer, the plans and the receipt's amount.
    expect(connection).toHaveBeenCalledTimes(5);
    expect(loadPublicOffer).not.toHaveBeenCalled();
  });

  it("reserves the same space before and after the status and the hours arrive", async () => {
    const [shell, arrived] = [renderMarkup(<Opening />), await renderServerMarkup(<Opening />)];
    expect(elements(statusSlot(shell))).toEqual([]);
    expect(classesOf(statusSlot(shell))).toEqual(expect.arrayContaining(["min-h-9.5", "md:min-h-10.5"]));
    expect(classesOf(statusSlot(arrived))).toEqual(classesOf(statusSlot(shell)));

    const reserved = findAll(shell, byTag("noscript")).at(-1)!.parent!;
    const line = findAll(arrived, byTag("p")).find((p) => textOf(p).startsWith("Monday"))!;
    expect(classesOf(reserved)).toEqual(expect.arrayContaining(["min-h-12.5", "md:min-h-6"]));
    expect(classesOf(line.parent!)).toEqual(classesOf(reserved));
  });
});
