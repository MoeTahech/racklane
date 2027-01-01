import type { ReactElement } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Ending } from "@/app/(landing)/ending";
import { Opening } from "@/app/(landing)/opening";
import { PassCard } from "@/components/pass-card";
import { MOTION_QUERY } from "@/lib/motion";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf, type MarkupElement } from "../../../tests/support/markup";
import { isPaused, onPauseChange, setPaused } from "./frame-loop";
import { PauseButton } from "./pause-button";

/** Whether components read what the browser would see after hydration, instead of the server's snapshot. */
const browser = vi.hoisted(() => ({ hydrated: true, motionAllowed: true }));

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  const useSyncExternalStore: typeof react.useSyncExternalStore = (subscribe, client, server) =>
    react.useSyncExternalStore(subscribe, client, browser.hydrated ? client : server);
  return { ...react, useSyncExternalStore };
});
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => null }));

beforeEach(() => {
  Object.assign(browser, { hydrated: true, motionAllowed: true });
  vi.stubGlobal("document", { hidden: false });
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === MOTION_QUERY && browser.motionAllowed }));
});

afterEach(() => {
  setPaused(false);
  vi.unstubAllGlobals();
});

const buttonIn = (node: ReactElement) => find(renderMarkup(node), byTag("button"));
const names = () => [<Opening key="opening" />, <Ending key="ending" />].map((part) => buttonIn(part)?.attrs["aria-label"]);

describe("PauseButton", () => {
  it("is in the opening and in the ending, and both follow the one state", () => {
    expect(names()).toEqual(["Pause background motion", "Pause background motion"]);
    setPaused(true);
    expect(names()).toEqual(["Play background motion", "Play background motion"]);
    setPaused(false);
    expect(names()).toEqual(["Pause background motion", "Pause background motion"]);
  });

  it("says what it does with its name alone: a hidden icon, no text and no pressed state", () => {
    const button = buttonIn(<PauseButton look="landing" />)!;
    expect(button.attrs).not.toHaveProperty("aria-pressed");
    expect(button.attrs.type).toBe("button");
    expect(textOf(button)).toBe("");
    expect(findAll(button, byTag("svg")).map((icon) => icon.attrs["aria-hidden"])).toEqual(["true"]);
  });

  it("is missing with reduced motion", () => {
    browser.motionAllowed = false;
    expect(names()).toEqual([undefined, undefined]);
  });

  it("is missing in the server's HTML, so it never shows without the script", () => {
    browser.hydrated = false;
    expect(names()).toEqual([undefined, undefined]);
  });

  it("takes no space when it arrives, is large enough for a finger, and isn't printed", () => {
    const classes = classesOf(find(renderMarkup(<PauseButton look="landing" />), byAttr("data-slot", "button")));
    expect(classes).toEqual(expect.arrayContaining(["absolute", "size-10", "pointer-coarse:size-11", "print:hidden"]));
  });
});

describe("the membership card's", () => {
  const card = (tone: "warm" | "cold" = "warm") =>
    renderMarkup(
      <PassCard tone={tone} name="Dana Haddad" badge={<span data-slot="badge">Active</span>}>
        47 days left
      </PassCard>,
    );
  const button = (root = card()) => find(root, byTag("button"));
  const canvas = (root = card()) => find(root, byTag("canvas"));
  const picture = (root = card()) => find(root, byTag("img"))!;

  it("button comes after the status label, with the names and the state it has on the landing page", () => {
    const root = card();
    expect(button(root)?.parent?.parent?.children.map((child) => (typeof child === "string" ? child : textOf(child)))).toEqual(["Active", ""]);
    expect(button(root)?.attrs["aria-label"]).toBe("Pause background motion");
    setPaused(true);
    expect(button()?.attrs["aria-label"]).toBe("Play background motion");
    expect(names()).toEqual(["Play background motion", "Play background motion"]);
  });

  it("button is 30 px to see and 44 px to touch: 8 px more around the 28 px inside its border", () => {
    expect(classesOf(button())).toEqual(expect.arrayContaining(["size-7.5", "border", "relative", "pointer-coarse:after:absolute", "pointer-coarse:after:-inset-2"]));
  });

  it("button has its place before the script runs, and none where no lanes move", () => {
    browser.hydrated = false;
    const place = (find(card(), byAttr("data-slot", "badge"))!.parent!.children.at(-1) as MarkupElement)!;
    expect(textOf(place)).toBe("");
    expect(classesOf(place)).toEqual(
      expect.arrayContaining(["hidden", "motion-safe:block", "size-7.5", "forced-colors:hidden", "print:hidden"]),
    );
  });

  it("lanes move in front of the still picture, which goes once they are drawn", () => {
    const root = card();
    expect(classesOf(canvas(root))).toEqual(expect.arrayContaining(["peer", "opacity-0"]));
    expect(canvas(root)?.attrs["aria-hidden"]).toBe("true");
    expect(classesOf(picture(root))).toContain("peer-data-drawn:opacity-0");
  });

  it.each([
    ["with reduced motion", { motionAllowed: false }],
    ["in the server's HTML", { hydrated: false }],
  ])("lanes are only the still picture %s, without a button", (_when, state) => {
    Object.assign(browser, state);
    const root = card();
    expect([canvas(root), button(root)]).toEqual([undefined, undefined]);
    expect(picture(root).attrs.alt).toBe("");
  });

  it("mask lies over the picture and the moving lanes alike, and neither shows in forced colours or on paper", () => {
    const root = card();
    const lanes = find(root, byAttr("data-slot", "card-lanes"))!;
    expect([find(lanes, byTag("canvas")), find(lanes, byTag("img"))]).toEqual([canvas(root), picture(root)]);
    expect(classesOf(lanes)).toEqual(expect.arrayContaining(["mask-pass-lanes", "forced-colors:hidden", "print:hidden"]));
  });

  it("colours follow the tone: a filter on the still picture only, never over the moving lanes", () => {
    const [warm, cold] = [card("warm"), card("cold")];
    expect(classesOf(picture(warm))).not.toContain("hue-rotate-185");
    expect(classesOf(picture(cold))).toContain("hue-rotate-185");
    for (const element of [canvas(cold), find(cold, byAttr("data-slot", "card-lanes"))]) expect(classesOf(element)).not.toContain("hue-rotate-185");
  });
});

describe("the shared state", () => {
  it("tells everyone who listens, once per change", () => {
    const [opening, ending] = [vi.fn(), vi.fn()];
    const leave = onPauseChange(opening);
    const leaveToo = onPauseChange(ending);
    setPaused(true);
    setPaused(true);
    expect(isPaused()).toBe(true);
    expect([opening.mock.calls.length, ending.mock.calls.length]).toEqual([1, 1]);
    leave();
    setPaused(false);
    expect([opening.mock.calls.length, ending.mock.calls.length]).toEqual([1, 2]);
    leaveToo();
  });
});
