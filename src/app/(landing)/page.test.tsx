import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import type { PublicOffer } from "@/lib/services/memberships/public-offer";
import {
  byAttr,
  byTag,
  classesOf,
  find,
  findAll,
  renderMarkup,
  renderServerMarkup,
  textOf,
  type MarkupElement,
} from "../../../tests/support/markup";
import { sessionUser } from "../../../tests/support/session-user";
import Home from "./page";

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

const FRONT_DESK = "Ask at the front desk for our opening hours.";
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

const paragraphs = (page: MarkupElement) => findAll(page, byTag("p")).map(textOf);

describe("account button", () => {
  it("offers a signed-out visitor one link, to create an account", async () => {
    expect(linksIn(await renderServerMarkup(<Home />))).toEqual([{ href: "/sign-up", text: "Create an account" }]);
  });

  it("offers a signed-in visitor one link, to their account", async () => {
    session.user = member;
    expect(linksIn(await renderServerMarkup(<Home />))).toEqual([{ href: "/account", text: "Go to your account" }]);
  });

  it("keeps the same row height before and after it arrives", async () => {
    const rowHeight = "min-h-13.5";
    const reserved = findAll(renderMarkup(<Home />), byTag("noscript")).map((node) => classesOf(node.parent!));
    expect(reserved[0]).toContain(rowHeight);
    const link = find(await renderServerMarkup(<Home />), byTag("a"))!;
    expect(classesOf(link.parent!)).toContain(rowHeight);
    expect(classesOf(link)).toContain("h-13.5");
  });
});

describe("static shell", () => {
  it("has the headline, the text and both photos", () => {
    const shell = renderMarkup(<Home />);
    expect(textOf(find(shell, byTag("h1"))!)).toBe("Train today. First day free.");
    expect(paragraphs(shell)).toEqual([
      "Create an account, start your Gym Trial and train until we close. No payment needed, one free day per person.",
    ]);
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
    const shell = renderMarkup(<Home />);
    expect(textOf(shell)).not.toMatch(/\d\d:\d\d|Open now|Closed now/);
    expect(findAll(shell, byTag("a")).every((link) => isInside(link, "noscript"))).toBe(true);
    expect(linksIn(shell)).toEqual([
      { href: "/sign-up", text: "Create an account" },
      { href: "/sign-in", text: "Sign in" },
    ]);
    expect(findAll(shell, byTag("noscript")).map(textOf)).toContain(NO_SCRIPT_HOURS);
    expect(findAll(shell, byAttr("aria-hidden", "true")).some((node) => find(node, byTag("noscript")))).toBe(false);
  });
});

describe("opening hours", () => {
  it("shows the status and the grouped hours", async () => {
    expect(paragraphs(await renderServerMarkup(<Home />)).slice(1)).toEqual([
      "Open now, until 23:00",
      "Monday to Saturday 06:00 to 23:00",
      "Sunday 08:00 to 20:00",
    ]);
  });

  it("sends visitors to the front desk after a failed read, with the account button still there", async () => {
    loadPublicOffer.mockResolvedValue(null);
    const page = await renderServerMarkup(<Home />);
    expect(paragraphs(page).slice(1)).toEqual([FRONT_DESK]);
    expect(linksIn(page)).toHaveLength(1);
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
    const page = await renderServerMarkup(<Home />);
    expect(steps).toEqual(["connection", "offer"]);
    expect(paragraphs(page)).toContain("Closed now, opens tomorrow at 06:00");
  });

  it("reads nothing while there is no visit", () => {
    connection.mockReturnValue(new Promise(() => {}));
    renderMarkup(<Home />);
    expect(connection).toHaveBeenCalledOnce();
    expect(loadPublicOffer).not.toHaveBeenCalled();
  });

  it("reserves the same space before and after the hours arrive", async () => {
    const reserved = findAll(renderMarkup(<Home />), byTag("noscript")).at(-1)!.parent!;
    const status = findAll(await renderServerMarkup(<Home />), byTag("p")).find((p) => textOf(p).startsWith("Open now"))!;
    expect(classesOf(reserved)).toEqual(expect.arrayContaining(["min-h-19", "min-[53rem]:min-h-6"]));
    expect(classesOf(status.parent!)).toEqual(classesOf(reserved));
  });
});
