import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { StatusBadge } from "./status-badge";
import { StatusPanel } from "./status-panel";

describe("StatusPanel", () => {
  it("shows the badge, the title and the explanation, with the action after them", () => {
    const panel = renderMarkup(
      <StatusPanel
        badge={<StatusBadge tone="pending">Pending</StatusBadge>}
        title="Freeze 10 to 17 Jan 2027 (8 days)"
        action={<button type="button">Cancel request</button>}
      >
        Waiting for front desk approval.
      </StatusPanel>,
    );
    const root = find(panel, byAttr("data-slot", "status-panel"))!;
    expect(textOf(root)).toBe("PendingFreeze 10 to 17 Jan 2027 (8 days)Waiting for front desk approval.Cancel request");
    expect(findAll(root, byTag("p")).map(textOf)).toEqual(["Freeze 10 to 17 Jan 2027 (8 days)", "Waiting for front desk approval."]);
    expect(textOf(find(root, byTag("button"))!)).toBe("Cancel request");
  });

  it("leaves out the badge, the explanation and the action when not given", () => {
    const root = find(renderMarkup(<StatusPanel title="Freeze" />), byAttr("data-slot", "status-panel"))!;
    expect(findAll(root, byTag("p")).map(textOf)).toEqual(["Freeze"]);
    expect(find(root, byTag("button"))).toBeUndefined();
    expect(root.children).toHaveLength(1);
  });

  it("is a muted panel with a transparent border so its edge survives forced colours", () => {
    const root = find(renderMarkup(<StatusPanel title="Freeze" />), byAttr("data-slot", "status-panel"));
    expect(classesOf(root)).toEqual(expect.arrayContaining(["bg-muted", "border", "border-transparent"]));
  });
});
