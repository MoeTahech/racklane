import type { FocusEvent, ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { FocusInView } from "./focus-in-view";

/** Moves focus to an element inside `FocusInView` and returns its `scrollIntoView`. */
function focus({ tabIndex, focusVisible }: { tabIndex: number; focusVisible: boolean }) {
  const scrollIntoView = vi.fn();
  const target = { tabIndex, matches: (selector: string) => selector === ":focus-visible" && focusVisible, scrollIntoView };
  const box = FocusInView({ children: null }) as ReactElement<{ onFocus: (event: FocusEvent<HTMLElement>) => void }>;
  box.props.onFocus({ target } as unknown as FocusEvent<HTMLElement>);
  return scrollIntoView;
}

describe("FocusInView", () => {
  it("brings a control that gets keyboard focus into view at once", () => {
    const scroll = focus({ tabIndex: 0, focusVisible: true });
    expect(scroll.mock.calls).toEqual([[{ block: "nearest", behavior: "instant" }]]);
  });

  it("leaves a control alone on a tap", () => {
    expect(focus({ tabIndex: 0, focusVisible: false })).not.toHaveBeenCalled();
  });

  it("leaves a section alone that a section link moves focus to", () => {
    expect(focus({ tabIndex: -1, focusVisible: true })).not.toHaveBeenCalled();
  });
});
