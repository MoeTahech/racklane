import { describe, expect, it, vi } from "vitest";
import { byAttr, find, renderMarkup, textOf } from "../../../../tests/support/markup";
import { ExtendCard } from "./extend-card";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

const EXTENSION = {
  priceCents: 3000,
  currency: "USD",
  currentEnd: new Date("2026-12-02T08:00:00.000Z"),
  newEnd: new Date("2027-01-02T08:00:00.000Z"),
};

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

  it.each([
    ["a closing time", new Date("2027-01-02T08:00:00.000Z"), "Extend to 2 Jan 2027 (until 10:00) for US$30.00."],
    ["a midnight end", new Date("2027-01-02T22:00:00.000Z"), "Extend to 2 Jan 2027 (end of day) for US$30.00."],
  ])("puts the end's time in brackets so the price isn't read as lasting until it (%s)", (_name, newEnd, sentence) => {
    const root = renderMarkup(
      <ExtendCard membershipId="membership-1" planName="Basic" extension={{ ...EXTENSION, newEnd }} timeZone="Asia/Beirut" />,
    );
    const description = find(root, byAttr("data-slot", "card-description"));
    expect(description && textOf(description)).toBe(sentence);
  });
});
