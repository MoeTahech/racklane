import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, renderMarkup } from "../../../tests/support/markup";
import { Button, buttonVariants } from "./button";

const VARIANTS = ["default", "outline", "secondary", "ghost", "destructive", "header", "link"] as const;

function buttonClasses(variant: (typeof VARIANTS)[number]): string[] {
  return classesOf(find(renderMarkup(<Button variant={variant}>Go</Button>), byTag("button")));
}

describe("Button", () => {
  it.each(VARIANTS)("%s keeps a border, so forced colours still draw its edge", (variant) => {
    expect(buttonClasses(variant)).toEqual(expect.arrayContaining(["border", "rounded-full"]));
  });

  it.each(["default", "secondary", "ghost", "destructive", "header"] as const)(
    "%s draws the border transparent",
    (variant) => {
      expect(buttonClasses(variant)).toContain("border-transparent");
    },
  );

  it("draws the outline edge in a token colour", () => {
    expect(buttonClasses("outline")).toContain("border-border-strong");
    expect(buttonClasses("outline")).not.toContain("border-transparent");
  });
});

describe("buttonVariants", () => {
  it("merges conflicts for links, so the outline edge wins over the base transparent border", () => {
    const classes = buttonVariants({ variant: "outline" }).split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["border", "border-border-strong"]));
    expect(classes).not.toContain("border-transparent");
  });

  it("lets a className override the size", () => {
    const classes = buttonVariants({ className: "h-9" }).split(/\s+/);
    expect(classes).toContain("h-9");
    expect(classes).not.toContain("h-10");
  });
});
