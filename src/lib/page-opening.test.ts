import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { reportNavigationStart } from "@/lib/navigation-start";
import { openPage, OPENING_MS } from "./page-opening";

const page = () => ({ dataset: {} as DOMStringMap });
const settled = ({ dataset }: ReturnType<typeof page>) => "settled" in dataset;

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("openPage", () => {
  it("leaves the parts time to rise in, then settles the page", () => {
    const main = page();
    openPage(main, new EventTarget() as Document);
    vi.advanceTimersByTime(OPENING_MS - 1);
    expect(settled(main)).toBe(false);
    vi.advanceTimersByTime(1);
    expect(settled(main)).toBe(true);
  });

  it("settles it at once when a search, a filter or another page of the list starts", () => {
    const main = page();
    openPage(main, new EventTarget() as Document);
    reportNavigationStart("/admin/members?q=sa");
    expect(settled(main)).toBe(true);
  });

  it("settles it at once when a form is sent, so its result and the refreshed page don't rise", () => {
    const main = page();
    const forms = new EventTarget();
    openPage(main, forms as Document);
    forms.dispatchEvent(new Event("submit"));
    expect(settled(main)).toBe(true);
  });

  it("rises again when a page kept in the background is opened again", () => {
    const main = page();
    const leave = openPage(main, new EventTarget() as Document);
    vi.advanceTimersByTime(OPENING_MS);
    leave();
    openPage(main, new EventTarget() as Document);
    expect(settled(main)).toBe(false);
  });

  it("no longer listens once the page is left", () => {
    const main = page();
    const forms = new EventTarget();
    openPage(main, forms as Document)();
    forms.dispatchEvent(new Event("submit"));
    reportNavigationStart("/account");
    vi.advanceTimersByTime(OPENING_MS);
    expect(settled(main)).toBe(false);
  });
});
