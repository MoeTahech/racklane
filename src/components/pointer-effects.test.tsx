import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, renderMarkup } from "../../tests/support/markup";
import { PassCard } from "./pass-card";
import { MAX_TILT, tiltTransform } from "./pointer-effects";
import { Button, buttonVariants } from "./ui/button";
import { Card } from "./ui/card";

const degrees = (x: number, y: number) => [...tiltTransform(x, y).matchAll(/(-?[\d.]+)deg/g)].map(([, value]) => Number(value));

describe("tiltTransform", () => {
  it("is flat with the mouse in the middle", () => {
    expect(degrees(0.5, 0.5)).toEqual([0, 0]);
  });

  it("turns towards the mouse, 2.5 degrees at most", () => {
    expect(degrees(1, 0)).toEqual([MAX_TILT.x, MAX_TILT.y]);
    expect(degrees(0, 1)).toEqual([-MAX_TILT.x, -MAX_TILT.y]);
    expect(degrees(4, -3)).toEqual([MAX_TILT.x, MAX_TILT.y]);
    expect(Math.max(...Object.values(MAX_TILT))).toBeLessThanOrEqual(2.5);
  });
});

describe("what follows the mouse", () => {
  const button = (variant: "default" | "outline") => classesOf(find(renderMarkup(<Button variant={variant}>Go</Button>), byTag("button")));

  it("fills only the orange buttons, and not on the landing page and the photo pages", () => {
    expect(button("default")).toEqual(expect.arrayContaining(["hover:bg-primary-hover", "plain-page:hover-fill"]));
    expect(button("default")).not.toContain("hover-fill");
    expect(button("outline").join(" ")).not.toContain("hover-fill");
    expect(buttonVariants()).toContain("plain-page:hover-fill");
  });

  it("lights the edge of panels, not on those pages either", () => {
    const card = classesOf(find(renderMarkup(<Card>Words</Card>), byAttr("data-slot", "card")));
    expect(card).toContain("plain-page:lit-edge");
    expect(card).not.toContain("lit-edge");
  });

  it("turns the membership card", () => {
    const card = find(renderMarkup(<PassCard name="Sami Khan" badge={null}>Words</PassCard>), byAttr("data-slot", "pass-card"))!;
    expect(card.attrs).toHaveProperty("data-tilts");
  });
});
