import { describe, expect, it } from "vitest";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { Fold } from "./fold";

describe("Fold", () => {
  const root = renderMarkup(
    <Fold title="Past freezes" note="2 requests, 1 used">
      <p>Inside</p>
    </Fold>,
  );

  it("is a native details that starts closed, so it opens before the script has loaded", () => {
    const details = find(root, byTag("details"));
    expect(details?.attrs).toMatchObject({ "data-slot": "fold" });
    expect(details?.attrs.open).toBeUndefined();
    expect(textOf(details!)).toContain("Inside");
  });

  it("can start open", () => {
    const open = renderMarkup(
      <Fold title="Past memberships" note="1 membership" startsOpen>
        <p>Inside</p>
      </Fold>,
    );
    expect(find(open, byTag("details"))!.attrs).toHaveProperty("open");
  });

  it("has its title as a heading directly in the summary, then the note", () => {
    const summary = find(root, byTag("summary"))!;
    expect(find(summary, byTag("h2"))?.parent).toBe(summary);
    expect(textOf(summary)).toBe("Past freezes2 requests, 1 used");
  });

  it("hides its arrow from screen readers", () => {
    expect(findAll(root, byTag("svg")).map((icon) => icon.attrs["aria-hidden"])).toEqual(["true"]);
    expect(findAll(root, byAttr("role", "button"))).toEqual([]);
  });
});
