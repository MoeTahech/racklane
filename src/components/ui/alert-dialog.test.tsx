import { describe, expect, it } from "vitest";
import { byAttr, classesOf, find, renderMarkup } from "../../../tests/support/markup";
import { AlertDialogFooter } from "./alert-dialog";

describe("AlertDialogFooter", () => {
  it("stacks the buttons in DOM order on phones, so the visual order matches the Tab order", () => {
    const classes = classesOf(find(renderMarkup(<AlertDialogFooter>Buttons</AlertDialogFooter>), byAttr("data-slot", "alert-dialog-footer")));
    expect(classes).toEqual(expect.arrayContaining(["flex", "flex-col", "sm:flex-row", "sm:justify-end"]));
    expect(classes.some((name) => name.includes("reverse"))).toBe(false);
  });
});
