import { describe, expect, it } from "vitest";
import { freezeRequestsWaitingText } from "@/lib/memberships-ui/display";
import { byAttr, classesOf, find, renderMarkup, textOf } from "../../tests/support/markup";
import { CountBadge, countBadgeText } from "./count-badge";

function badge(count: number) {
  const tree = renderMarkup(
    <span>
      Memberships
      <CountBadge count={count} description={freezeRequestsWaitingText(count)} />
    </span>,
  );
  return { tree, chip: find(tree, byAttr("data-slot", "count-badge")), sr: find(tree, byAttr("class", "sr-only")) };
}

describe("countBadgeText", () => {
  it("shows nothing at 0, the number up to 99, and 99+ above", () => {
    expect([0, -1, Number.NaN, 1, 42, 99, 100, 1500].map(countBadgeText)).toEqual([null, null, null, "1", "42", "99", "99+", "99+"]);
  });
});

describe("freezeRequestsWaitingText", () => {
  it("uses the singular for one request and the plural otherwise", () => {
    expect(freezeRequestsWaitingText(1)).toBe("1 freeze request waiting");
    expect(freezeRequestsWaitingText(3)).toBe("3 freeze requests waiting");
    expect(freezeRequestsWaitingText(120)).toBe("120 freeze requests waiting");
  });
});

describe("CountBadge", () => {
  it("renders nothing when the count is 0", () => {
    const { tree, chip, sr } = badge(0);
    expect(chip).toBeUndefined();
    expect(sr).toBeUndefined();
    expect(textOf(tree)).toBe("Memberships");
  });

  it("hides the chip from assistive technology and names the link with the count, singular", () => {
    const { tree, chip } = badge(1);
    expect(chip?.attrs["aria-hidden"]).toBe("true");
    expect(textOf(chip!)).toBe("1");
    expect(textOf(tree)).toBe("Memberships1, 1 freeze request waiting");
  });

  it("names the link with the plural for several requests", () => {
    const { sr } = badge(3);
    expect(textOf(sr!)).toBe(", 3 freeze requests waiting");
  });

  it("shows 99+ above 99 but reads the exact count", () => {
    const { chip, sr } = badge(150);
    expect(textOf(chip!)).toBe("99+");
    expect(textOf(sr!)).toBe(", 150 freeze requests waiting");
    expect(textOf(badge(99).chip!)).toBe("99");
  });

  it("uses the inverse text tokens and a transparent border for forced colours", () => {
    expect(classesOf(badge(2).chip)).toEqual(
      expect.arrayContaining(["bg-foreground", "text-background", "border", "border-transparent", "rounded-full", "tabular-nums"]),
    );
  });
});
