import { describe, expect, it } from "vitest";
import { byTag, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { Timeline } from "./timeline";

describe("Timeline", () => {
  it("is a named list with what happened first and by whom after it, in the order given", () => {
    const root = renderMarkup(
      <Timeline
        label="History"
        entries={[
          { id: "2", title: "Extended to 9 Feb 2027", detail: "Rana, 9 Jan 2027" },
          { id: "1", title: "Membership started", detail: "Rana, 9 Dec 2026" },
        ]}
      />,
    );
    expect(find(root, byTag("ul"))?.attrs["aria-label"]).toBe("History");
    expect(findAll(root, byTag("li")).map((item) => findAll(item, byTag("p")).map(textOf))).toEqual([
      ["Extended to 9 Feb 2027", "Rana, 9 Jan 2027"],
      ["Membership started", "Rana, 9 Dec 2026"],
    ]);
  });
});
