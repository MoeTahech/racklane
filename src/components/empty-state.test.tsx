import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { byAttr, find, renderMarkup, textOf } from "../../tests/support/markup";
import { EmptyState } from "./empty-state";

const title = (element: ReactElement) => find(renderMarkup(element), byAttr("data-slot", "empty-title"));

describe("EmptyState", () => {
  it("shows its title as plain text by default, for use inside a section with its own heading", () => {
    const plain = title(<EmptyState title="No plans on offer right now" />);
    expect(textOf(plain!)).toBe("No plans on offer right now");
    expect(plain?.attrs).not.toHaveProperty("role");
    expect(plain?.attrs).not.toHaveProperty("aria-level");
  });

  it("makes its title a heading at the given level", () => {
    expect(title(<EmptyState title="No membership yet" headingLevel={2} />)?.attrs).toMatchObject({ role: "heading", "aria-level": "2" });
  });
});
