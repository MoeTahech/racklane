import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import type { PublicPlan } from "@/lib/memberships-ui/plan-builder";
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
import { PlansSection } from "./plans-section";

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

const basic = { name: "Basic", classAccess: "NONE", maxMembers: 1 } as const;
const PLANS: PublicPlan[] = [
  { ...basic, intervalMonths: 1, priceCents: 3000, maxFreezeDaysPerYear: 0 },
  { ...basic, name: "Basic 3 months", intervalMonths: 3, priceCents: 8100, maxFreezeDaysPerYear: 30 },
];
const offer: PublicOffer = { timeZone: "Asia/Beirut", openingHours: [], plans: PLANS, dayPassCents: 1000 };

const NO_PLANS = "Ask at the front desk for our plans and prices.";
const NO_SCRIPT = "Turn on JavaScript to see our prices, or ask at the front desk.";
const DAY_PASS = "Just visiting?Used your free day? A Day Pass lasts until closing. Pay at the front desk.";
const HOW_TO_JOIN_LINK = ["#how-to-join", "How to join"];

beforeEach(() => {
  connection.mockResolvedValue(undefined);
  loadPublicOffer.mockResolvedValue(offer);
});

afterEach(() => {
  session.user = null;
  vi.resetAllMocks();
});

const loaded = (change: Partial<PublicOffer> = {}) => {
  loadPublicOffer.mockResolvedValue({ ...offer, ...change });
  return renderServerMarkup(<PlansSection />);
};
const linksIn = (page: MarkupElement) =>
  findAll(page, byTag("a")).map((link) => [link.attrs.href, textOf(link)]);
const strip = (page: MarkupElement) => find(page, byTag("h3"))?.parent?.parent ?? undefined;
const pass = (page: MarkupElement) => find(page, byTag("dl"))!.parent!;
const isHidden = (node: MarkupElement): boolean =>
  node.attrs["aria-hidden"] === "true" || (node.parent !== null && isHidden(node.parent));

describe("the static shell", () => {
  it("is a section named by its heading that the See plans link can move focus to", () => {
    const section = find(renderMarkup(<PlansSection />), byTag("section"))!;
    expect(section.attrs.id).toBe("plans");
    expect(section.attrs.tabindex ?? section.attrs.tabIndex).toBe("-1");
    const heading = find(section, byAttr("id", section.attrs["aria-labelledby"]))!;
    expect([heading.tag, textOf(heading)]).toEqual(["h2", "Build your plan"]);
  });

  it("holds no price, no radio and no saving", () => {
    const shell = renderMarkup(<PlansSection />);
    expect(textOf(shell)).not.toMatch(/\$|\d/);
    expect(find(shell, byTag("input"))).toBeUndefined();
  });

  it("tells visitors without JavaScript how to see prices, and gives them both account links", () => {
    const notes = findAll(renderMarkup(<PlansSection />), byTag("noscript"));
    expect(notes.map(textOf)).toContain(NO_SCRIPT);
    expect(notes.flatMap(linksIn)).toEqual([
      ["/sign-up", "Create an account"],
      ["/sign-in", "Sign in"],
    ]);
  });

  it("has the Day Pass text and the link to how to join, without a price", () => {
    const dayPass = strip(renderMarkup(<PlansSection />))!;
    expect(textOf(dayPass)).toBe(`${DAY_PASS}How to join`);
    expect(linksIn(dayPass)).toEqual([HOW_TO_JOIN_LINK]);
  });

  it("reads nothing while there is no visit", () => {
    connection.mockReturnValue(new Promise(() => {}));
    renderMarkup(<PlansSection />);
    expect(connection).toHaveBeenCalledOnce();
    expect(loadPublicOffer).not.toHaveBeenCalled();
  });

  it("has the layout classes of the loaded pass, choices and strip", async () => {
    const parts = (page: MarkupElement) => {
      const card = pass(page);
      const layout = find(page, (node) => classesOf(node).includes("md:grid"))!;
      return [layout, elements(layout)[0], card, ...elements(card), strip(page)!].map((part) => part.attrs.class);
    };
    expect(parts(renderMarkup(<PlansSection />))).toEqual(parts(await loaded()));
  });
});

it("keeps the pass in view only when it has a price", async () => {
  const peeking = (page: MarkupElement) => find(page, byAttr("data-slot", "peeking-pass"));
  expect(find(peeking(await loaded())!, byTag("dl"))).toBeDefined();
  expect(peeking(renderMarkup(<PlansSection />))).toBeUndefined();
  expect(peeking(await loaded({ plans: [] }))).toBeUndefined();
});

describe("with an offer", () => {
  it("shows the start choice, its prices and the Day Pass", async () => {
    const page = await loaded();
    expect(textOf(pass(page))).toContain("$27 a month");
    expect(textOf(pass(page))).toContain("$81 for 3 months");
    expect(textOf(strip(page)!)).toBe(`${DAY_PASS}$10How to join`);
  });

  it("links the Day Pass to how to join, after the price", async () => {
    expect(linksIn(strip(await loaded())!)).toEqual([HOW_TO_JOIN_LINK]);
  });

  it("has no strip while no Day Pass is on sale", async () => {
    expect(strip(await loaded({ dayPassCents: null }))).toBeUndefined();
  });

  it("offers a visitor an account and a member theirs, once, across the pass", async () => {
    const page = await loaded();
    expect(linksIn(page)).toEqual([["/sign-up", "Create an account"], HOW_TO_JOIN_LINK]);
    expect(classesOf(find(page, byTag("a")))).toContain("w-full");
    session.user = sessionUser({
      id: "00000000-0000-4000-8000-000000000000",
      name: "Pat Member",
      email: "pat@example.test",
      role: "MEMBER",
      twoFactorEnabled: false,
    });
    expect(linksIn(pass(await loaded()))).toEqual([["/account", "Go to your account"]]);
  });
});

describe("without plans", () => {
  const messages = (page: MarkupElement) =>
    findAll(page, byTag("p"))
      .filter((p) => !isHidden(p))
      .map(textOf);

  it("sends visitors to the front desk, with the account button and the Day Pass price", async () => {
    const page = await loaded({ plans: [] });
    expect(messages(page)).toContain(NO_PLANS);
    expect(linksIn(page)).toEqual([["/sign-up", "Create an account"], HOW_TO_JOIN_LINK]);
    expect(textOf(strip(page)!)).toContain("$10");
  });

  it("shows the same after a failed read, and the strip without a price", async () => {
    loadPublicOffer.mockResolvedValue(null);
    const page = await renderServerMarkup(<PlansSection />);
    expect(messages(page)).toContain(NO_PLANS);
    expect(linksIn(page)).toEqual([["/sign-up", "Create an account"], HOW_TO_JOIN_LINK]);
    expect(textOf(strip(page)!)).toBe(`${DAY_PASS}How to join`);
    expect(textOf(page)).not.toContain("$");
  });

  it("keeps the builder's space with an invisible copy nobody reads", async () => {
    const page = await loaded({ plans: [] });
    const spacer = pass(page).parent!.parent!;
    expect(spacer.attrs["aria-hidden"]).toBe("true");
    expect(classesOf(spacer)).toContain("invisible");
  });
});
