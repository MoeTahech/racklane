import { describe, expect, it } from "vitest";
import { byAttr, byTag, findAll, find, renderMarkup, textOf } from "../../tests/support/markup";
import { SidePanel, SidePanelLine, SidePanelLines, SidePanelPart } from "./side-panel";

describe("SidePanel", () => {
  const root = renderMarkup(
    <SidePanel>
      <SidePanelPart title="Partner">
        <button type="button">Remove</button>
      </SidePanelPart>
      <SidePanelLines>
        <SidePanelLine title="Class Pack" details={["8 of 10 credits left", "Ends 7 Dec 2026"]} end={<span>Active</span>} />
        <SidePanelLine title="Class Trial" details={["1 free class"]} />
      </SidePanelLines>
    </SidePanel>,
  );

  it("is one card with its parts, then its lines, each under a level 2 heading", () => {
    expect(findAll(root, byAttr("data-slot", "card"))).toHaveLength(1);
    const headings = findAll(root, (el) => el.tag === "h2" || el.attrs.role === "heading");
    expect(headings.map((el) => [textOf(el), el.tag === "h2" ? "2" : el.attrs["aria-level"]])).toEqual([
      ["Partner", "2"],
      ["Class Pack", "2"],
      ["Class Trial", "2"],
    ]);
  });

  it("puts a part's controls after its title", () => {
    expect(textOf(find(root, byAttr("data-slot", "side-panel-part"))!)).toBe("PartnerRemove");
  });

  it("gives a line's details a paragraph each, so they aren't read as one sentence", () => {
    const [pack, trial] = findAll(root, byAttr("data-slot", "side-panel-line"));
    expect(findAll(pack, byTag("p")).map(textOf)).toEqual(["8 of 10 credits left", "Ends 7 Dec 2026"]);
    expect(textOf(pack).endsWith("Active")).toBe(true);
    expect(textOf(trial)).toBe("Class Trial1 free class");
  });
});
