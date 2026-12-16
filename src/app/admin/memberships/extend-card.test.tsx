import { describe, expect, it } from "vitest";
import { byAttr, find, renderMarkup, textOf } from "../../../../tests/support/markup";
import { ExtendCard } from "./extend-card";

const EXTENSION = { priceCents: 3000, currency: "USD", newEnd: new Date("2027-01-02T08:00:00.000Z") };

function title(headingLevel?: 2 | 3) {
  const root = renderMarkup(
    <ExtendCard membershipId="membership-1" planName="Basic" extension={EXTENSION} timeZone="Asia/Beirut" headingLevel={headingLevel} />,
  );
  return find(root, byAttr("role", "heading"));
}

describe("ExtendCard", () => {
  it("titles itself as a level 3 heading by default, for the admin member page's Extend section", () => {
    const heading = title();
    expect(heading && textOf(heading)).toBe("Extend Basic");
    expect(heading?.attrs["aria-level"]).toBe("3");
  });

  it("takes a level 2 title where it follows the page title", () => {
    expect(title(2)?.attrs["aria-level"]).toBe("2");
  });
});
