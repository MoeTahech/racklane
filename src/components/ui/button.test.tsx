import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, renderMarkup } from "../../../tests/support/markup";
import { Button, buttonVariants } from "./button";

const VARIANTS = [
  "default",
  "outline",
  "secondary",
  "ghost",
  "destructive",
  "header",
  "landing-outline",
  "link",
  "quiet-link",
] as const;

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

  it("draws the landing outline edge over the base transparent border", () => {
    expect(buttonClasses("landing-outline")).toContain("border-landing-foreground/55");
    expect(buttonClasses("landing-outline")).not.toContain("border-transparent");
  });

  it("keeps the border and the focus outline at size xl, with its own text size", () => {
    const classes = buttonVariants({ size: "xl" }).split(/\s+/);
    expect(classes).toEqual(expect.arrayContaining(["h-13.5", "text-[17px]", "border", "border-transparent", ...FOCUS_OUTLINE]));
    expect(classes).not.toContain("text-sm");
  });
});

const FOCUS_OUTLINE = [
  "focus-visible:outline-2",
  "focus-visible:outline-solid",
  "focus-visible:outline-offset-2",
  "focus-visible:outline-ring",
];

describe("focus indicator", () => {
  it.each(VARIANTS)("%s shows a solid offset outline, not a box-shadow ring", (variant) => {
    const classes = buttonClasses(variant);
    expect(classes).toEqual(expect.arrayContaining(FOCUS_OUTLINE));
    expect(classes.filter((name) => /^focus-visible:(ring|border-ring)/.test(name))).toEqual([]);
  });

  it("is the same but white on the membership card, whose lanes are as orange as the ring", () => {
    const classes = buttonVariants({ variant: "pass" }).split(/\s+/);
    expect(classes).toEqual(
      expect.arrayContaining(["border", "focus-visible:outline-2", "focus-visible:outline-solid", "focus-visible:outline-offset-2", "focus-visible:outline-foreground"]),
    );
    expect(classes).not.toContain("focus-visible:outline-ring");
  });

  it("restores the outline style that the base outline-none clears", () => {
    expect(buttonClasses("default")).toEqual(expect.arrayContaining(["outline-none", "focus-visible:outline-solid"]));
  });

  it("applies to links styled with buttonVariants", () => {
    expect(buttonVariants({ className: "h-9" }).split(/\s+/)).toEqual(expect.arrayContaining(FOCUS_OUTLINE));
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

describe("touch target size", () => {
  it.each([
    ["default", "pointer-coarse:h-11"],
    ["sm", "pointer-coarse:h-10"],
    ["xl", "pointer-coarse:h-13.5"],
    ["icon", "pointer-coarse:size-11"],
    ["icon-sm", "pointer-coarse:size-10"],
  ] as const)("%s has its touch size on a coarse pointer", (size, coarse) => {
    expect(buttonVariants({ size }).split(/\s+/)).toContain(coarse);
  });
});
