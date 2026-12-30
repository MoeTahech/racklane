import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, renderMarkup, textOf } from "../../tests/support/markup";
import { LeadRow } from "./lead-row";

describe("LeadRow", () => {
  it("puts the lead before its buttons, below it on phones", () => {
    const root = renderMarkup(
      <LeadRow lead={<h2>Partner</h2>}>
        <button type="button">Remove</button>
      </LeadRow>,
    );
    expect(textOf(root)).toBe("PartnerRemove");
    const row = find(root, byTag("button"))!.parent!.parent!;
    expect(classesOf(row)).toEqual(expect.arrayContaining(["flex-col", "md:flex-row"]));
  });

  it("is only the buttons without a lead, and only the lead without buttons", () => {
    const buttons = renderMarkup(
      <LeadRow>
        <button type="button">Remove</button>
      </LeadRow>,
    );
    expect(find(buttons, byTag("button"))!.parent!.parent).toBe(buttons);
    const lead = renderMarkup(<LeadRow lead={<h2>Partner</h2>}>{null}</LeadRow>);
    expect(textOf(lead)).toBe("Partner");
    expect(find(lead, byTag("h2"))!.parent!.parent!.children).toHaveLength(1);
  });
});
