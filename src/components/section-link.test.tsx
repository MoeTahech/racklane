import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SectionLink } from "./section-link";

afterEach(() => vi.unstubAllGlobals());

/** Follows a link to `#plans` while the address has `hash`, and returns the section. */
function follow(hash: string, found = true) {
  const section = { focus: vi.fn(), scrollIntoView: vi.fn() };
  vi.stubGlobal("window", { location: { hash } });
  vi.stubGlobal("document", { getElementById: (id: string) => (found && id === "plans" ? section : null) });
  const link = SectionLink({ section: "plans", children: "Plans" }) as ReactElement<{ onNavigate: () => void }>;
  link.props.onNavigate();
  return section;
}

describe("SectionLink", () => {
  it.each(["", "#gym"])("moves focus and leaves the scrolling to Next when the hash changes from '%s'", (hash) => {
    const section = follow(hash);
    expect(section.focus.mock.calls).toEqual([[{ preventScroll: true }]]);
    expect(section.scrollIntoView).not.toHaveBeenCalled();
  });

  it("scrolls to the section itself when the address already has its hash", () => {
    const section = follow("#plans");
    expect(section.focus).toHaveBeenCalledTimes(1);
    expect(section.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(section.focus.mock.invocationCallOrder[0]).toBeLessThan(section.scrollIntoView.mock.invocationCallOrder[0]);
  });

  it("does nothing without the section", () => {
    expect(() => follow("#plans", false)).not.toThrow();
  });
});
