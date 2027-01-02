import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isPaused, onFrames, setPaused, STILL, type Motion } from "./frame-loop";

/** The parts of a browser the loop uses, with frames, visibility and the motion setting moved by hand. */
function fakeBrowser() {
  let frames = new Map<number, (now: number) => void>();
  let id = 0;
  let now = 0;
  const listeners = new Map<string, Set<(event?: unknown) => void>>();
  const target = (name: string) => ({
    addEventListener: (type: string, listener: () => void) => {
      const key = `${name}:${type}`;
      listeners.set(key, (listeners.get(key) ?? new Set()).add(listener));
    },
    removeEventListener: (type: string, listener: () => void) => listeners.get(`${name}:${type}`)?.delete(listener),
  });
  const observers = new Set<{ element: Element | null; report: (visible: boolean) => void }>();
  class FakeObserver {
    entry = { element: null as Element | null, report: (visible: boolean) => this.callback([{ isIntersecting: visible }]) };
    constructor(private callback: (entries: { isIntersecting: boolean }[]) => void) {}
    observe(element: Element) {
      this.entry.element = element;
      observers.add(this.entry);
    }
    disconnect() {
      observers.delete(this.entry);
    }
  }
  const page = { ...target("window"), scrollY: 0, innerWidth: 1000, innerHeight: 800 };
  const media = { ...target("media"), matches: true };
  const tab = { ...target("document"), hidden: false };
  vi.stubGlobal("window", page);
  vi.stubGlobal("document", tab);
  vi.stubGlobal("matchMedia", () => media);
  vi.stubGlobal("IntersectionObserver", FakeObserver);
  vi.stubGlobal("requestAnimationFrame", (callback: (now: number) => void) => {
    frames.set(++id, callback);
    return id;
  });
  vi.stubGlobal("cancelAnimationFrame", (request: number) => frames.delete(request));

  const emit = (key: string, event?: unknown) => listeners.get(key)?.forEach((listener) => listener(event));
  return {
    page,
    media,
    tab,
    emit,
    show: (element: Element, visible = true) =>
      observers.forEach((observer) => observer.element === element && observer.report(visible)),
    waiting: () => frames.size,
    /** Runs `count` frames, 16 ms apart. */
    run(count = 1) {
      for (let index = 0; index < count; index++) {
        const current = frames;
        frames = new Map();
        now += 16;
        current.forEach((callback) => callback(now));
      }
    },
    leftovers: () => observers.size + frames.size + [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  };
}

let browser: ReturnType<typeof fakeBrowser>;
const cleanups: (() => void)[] = [];
const box = () => ({}) as Element;

function subscribe(element: Element, options?: Parameters<typeof onFrames>[2]) {
  const draw = vi.fn<(motion: Motion) => void>();
  const stop = onFrames(element, draw, options);
  cleanups.push(stop);
  return { draw, stop };
}

beforeEach(() => {
  browser = fakeBrowser();
});

afterEach(() => {
  setPaused(false);
  cleanups.splice(0).forEach((stop) => stop());
  expect(browser.leftovers()).toBe(0);
  vi.unstubAllGlobals();
});

describe("onFrames", () => {
  it("starts once an element is on screen, and draws on every frame", () => {
    const lanes = box();
    const { draw } = subscribe(lanes, { continuous: true });
    expect(browser.waiting()).toBe(0);
    browser.show(lanes);
    browser.run(200);
    expect(draw).toHaveBeenCalledTimes(200);
    expect(browser.waiting()).toBe(1);
  });

  it("runs the lanes faster while the page scrolls, but not the calm ones", () => {
    const lanes = box();
    const { draw } = subscribe(lanes, { continuous: true });
    browser.show(lanes);
    const passed = () => {
      const before = draw.mock.lastCall![0];
      browser.run(30);
      const after = draw.mock.lastCall![0];
      return [after.time - before.time, after.calmTime - before.calmTime];
    };
    browser.run(1);
    const [resting, calmResting] = passed();
    expect(resting).toBeCloseTo(calmResting);
    browser.page.scrollY = 3000;
    const [scrolling, calmScrolling] = passed();
    expect(scrolling).toBeGreaterThan(2 * resting);
    expect(calmScrolling).toBeCloseTo(calmResting);
  });

  it("runs one loop for everything on screen, until the last one leaves", () => {
    const [lanes, card] = [box(), box()];
    const first = subscribe(lanes, { continuous: true });
    const second = subscribe(card, { continuous: true });
    browser.show(lanes);
    browser.show(card);
    expect(browser.waiting()).toBe(1);
    browser.show(lanes, false);
    browser.run(3);
    expect([first.draw.mock.calls.length, second.draw.mock.calls.length]).toEqual([0, 3]);
    browser.show(card, false);
    expect(browser.waiting()).toBe(0);
  });

  it("stops when the last subscriber leaves the page, and leaves nothing behind", () => {
    const lanes = box();
    const { draw, stop } = subscribe(lanes, { continuous: true });
    browser.show(lanes);
    browser.run(2);
    stop();
    expect(browser.leftovers()).toBe(0);
    browser.run(5);
    expect(draw).toHaveBeenCalledTimes(2);
  });

  it("stops on a hidden tab and goes on when it is shown again", () => {
    const lanes = box();
    const { draw } = subscribe(lanes, { continuous: true });
    browser.show(lanes);
    browser.tab.hidden = true;
    browser.emit("document:visibilitychange");
    browser.emit("window:scroll");
    expect(browser.waiting()).toBe(0);
    browser.run(5);
    expect(draw).not.toHaveBeenCalled();
    browser.tab.hidden = false;
    browser.emit("document:visibilitychange");
    browser.run(1);
    expect(draw).toHaveBeenCalledTimes(1);
  });

  it("draws one still frame with reduced motion, whatever happens", () => {
    browser.media.matches = false;
    const lanes = box();
    const { draw } = subscribe(lanes, { continuous: true });
    browser.show(lanes);
    browser.emit("window:scroll");
    browser.emit("window:pointermove", { pointerType: "mouse", clientX: 900, clientY: 10 });
    browser.run(5);
    expect(draw.mock.calls).toEqual([[STILL]]);
  });

  it("follows a change of the motion setting", () => {
    const lanes = box();
    const { draw } = subscribe(lanes, { continuous: true });
    browser.show(lanes);
    browser.run(2);
    browser.media.matches = false;
    browser.emit("media:change");
    expect(browser.waiting()).toBe(0);
    expect(draw).toHaveBeenLastCalledWith(STILL);
    browser.media.matches = true;
    browser.emit("media:change");
    expect(browser.waiting()).toBe(1);
  });

  it("rests when only the page or the pointer can move something and neither does", () => {
    const card = box();
    const { draw } = subscribe(card);
    browser.show(card);
    browser.run(300);
    expect(browser.waiting()).toBe(0);
    browser.emit("window:pointermove", { pointerType: "mouse", clientX: 1000, clientY: 400 });
    expect(browser.waiting()).toBe(1);
    browser.run(300);
    expect(browser.waiting()).toBe(0);
    expect(draw.mock.lastCall![0]).toMatchObject({ pointerX: 0.5, pointerY: 0, scrollAhead: 0, strength: 1 });
  });

  describe("paused", () => {
    const mouse = { pointerType: "mouse", clientX: 900, clientY: 100 };

    it("rests on the frame the lanes show, also while the page scrolls and the mouse moves", () => {
      const lanes = box();
      const { draw } = subscribe(lanes, { continuous: true });
      browser.show(lanes);
      browser.run(100);
      setPaused(true);
      browser.page.scrollY = 300;
      browser.emit("window:scroll");
      browser.emit("window:pointermove", mouse);
      browser.run(300);
      expect(draw).toHaveBeenCalledTimes(100);
      expect(browser.waiting()).toBe(0);
    });

    it("lets everything that follows the visitor go on, then rests", () => {
      const [lanes, card] = [box(), box()];
      const first = subscribe(lanes, { continuous: true });
      const second = subscribe(card);
      browser.show(lanes);
      browser.show(card);
      browser.run(100);
      setPaused(true);
      browser.emit("window:pointermove", mouse);
      browser.run(300);
      expect(first.draw).toHaveBeenCalledTimes(100);
      expect(second.draw.mock.calls.length).toBeGreaterThan(100);
      expect(second.draw.mock.lastCall![0]).toMatchObject({ pointerX: 0.4, pointerY: -0.375 });
      expect(browser.waiting()).toBe(0);
    });

    it("draws lanes that come on screen once, with the frame the others stopped on", () => {
      const [opening, ending] = [box(), box()];
      const first = subscribe(opening, { continuous: true });
      const second = subscribe(ending, { continuous: true });
      browser.show(opening);
      browser.run(100);
      const shown = first.draw.mock.lastCall![0];
      setPaused(true);
      browser.emit("window:pointermove", mouse);
      browser.run(300);
      browser.show(opening, false);
      browser.show(ending);
      browser.run(300);
      expect(second.draw.mock.calls).toEqual([[shown]]);
      browser.show(opening);
      browser.run(300);
      expect(first.draw).toHaveBeenCalledTimes(101);
      expect(first.draw).toHaveBeenLastCalledWith(shown);
      expect(browser.waiting()).toBe(0);
    });

    it("survives leaving the page and coming back", () => {
      const first = subscribe(box(), { continuous: true });
      setPaused(true);
      first.stop();
      expect(browser.leftovers()).toBe(0);
      const lanes = box();
      const { draw } = subscribe(lanes, { continuous: true });
      browser.show(lanes);
      browser.run(300);
      expect(isPaused()).toBe(true);
      expect(draw).toHaveBeenCalledTimes(1);
      expect(browser.waiting()).toBe(0);
    });

    it("goes on from the frame it stopped on", () => {
      const [lanes, card] = [box(), box()];
      const { draw } = subscribe(lanes, { continuous: true });
      subscribe(card);
      browser.show(lanes);
      browser.show(card);
      browser.run(100);
      const { time: stoppedAt, calmTime: calmStoppedAt } = draw.mock.lastCall![0];
      setPaused(true);
      browser.emit("window:pointermove", mouse);
      browser.run(300);
      setPaused(false);
      browser.run(1);
      const { time: wentOnAt, calmTime: calmWentOnAt } = draw.mock.lastCall![0];
      expect(wentOnAt).toBeGreaterThan(stoppedAt);
      expect(wentOnAt - stoppedAt).toBeLessThan(0.1);
      expect(calmWentOnAt).toBeGreaterThan(calmStoppedAt);
      expect(calmWentOnAt - calmStoppedAt).toBeLessThan(0.1);
      expect(browser.waiting()).toBe(1);
    });

    it("changes nothing with reduced motion, which has its own still frame", () => {
      browser.media.matches = false;
      const lanes = box();
      const { draw } = subscribe(lanes, { continuous: true });
      browser.show(lanes);
      setPaused(true);
      setPaused(false);
      browser.run(5);
      expect(draw.mock.calls).toEqual([[STILL]]);
      expect(browser.waiting()).toBe(0);
    });
  });

  it("ignores touch", () => {
    const card = box();
    const { draw } = subscribe(card);
    browser.show(card);
    browser.run(300);
    browser.emit("window:pointermove", { pointerType: "touch", clientX: 1000, clientY: 400 });
    expect(browser.waiting()).toBe(0);
    expect(draw.mock.lastCall![0]).toMatchObject({ pointerX: 0, pointerY: 0 });
  });

  it("starts where the page is, also after a restored scroll position", () => {
    browser.page.scrollY = 1500;
    const card = box();
    const { draw } = subscribe(card);
    browser.show(card);
    browser.run(1);
    expect(draw.mock.calls[0][0]).toMatchObject({ scrollY: 1500, scrollAhead: 0 });
    expect(draw.mock.calls[0][0].strength).toBeLessThan(0.1);
  });
});
