import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../tests/support/markup";
import { LogoMark } from "./logo-mark";

const mark = (props: Parameters<typeof LogoMark>[0] = {}) => find(renderMarkup(<LogoMark {...props} />), byTag("svg"))!;

describe("LogoMark", () => {
  it("is decorative by default", () => {
    const { attrs } = mark();
    expect(attrs["aria-hidden"]).toBe("true");
    expect(attrs.focusable).toBe("false");
    expect(attrs).not.toHaveProperty("role");
    expect(textOf(mark())).toBe("");
  });

  it("is an image with a name when it gets a label", () => {
    const { attrs } = mark({ label: "Company logo" });
    expect(attrs.role).toBe("img");
    expect(attrs["aria-label"]).toBe("Company logo");
    expect(attrs.focusable).toBe("false");
    expect(attrs).not.toHaveProperty("aria-hidden");
  });

  // The numbers of the source file, which isn't in the repository. Don't round or redraw them.
  it("keeps the exact shapes of the source file, in the primary token and the text colour", () => {
    expect(mark().attrs.viewBox).toBe("314 291 453 415");
    const paths = findAll(mark(), byTag("path"));
    expect(paths.map((path) => [classesOf(path).includes("fill-primary") ? "primary" : path.attrs.fill, path.attrs.d])).toEqual([
      [
        "primary",
        "M314 291H585C672 291 737 356 737 436C737 492 704 537 656 556L767 706H699L607 583C595 567 578 547 555 520H585C642 520 679 484 679 434C679 384 642 347 585 347H370Q362 347 356 340Z",
      ],
      ["currentColor", "M463 520H512C530 520 542 527 552 541L676 706H607L510 573C500 560 483 541 463 520Z"],
      ["primary", "M357 520H415V706H357Z"],
    ]);
    const dumbbell = find(mark(), byTag("g"))!;
    expect(dumbbell.attrs.fill).toBe("currentColor");
    expect(findAll(dumbbell, byTag("rect")).map(({ attrs }) => [attrs.x, attrs.y, attrs.width, attrs.height, attrs.rx].map(Number))).toEqual([
      [343, 398, 32, 83, 8],
      [385, 382, 37, 116, 8],
      [413, 426, 145, 28, 0],
      [549, 382, 37, 116, 8],
      [596, 398, 32, 83, 8],
    ]);
  });

  it("lets a caller set another height", () => {
    const classes = classesOf(mark({ className: "h-24" }));
    expect(classes).toContain("h-24");
    expect(classes).not.toContain("h-7");
  });
});
