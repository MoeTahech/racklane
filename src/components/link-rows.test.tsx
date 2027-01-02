import { MailIcon } from "lucide-react";
import { describe, expect, it } from "vitest";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { LinkRow, LinkRows } from "./link-rows";

describe("LinkRows", () => {
  const root = renderMarkup(
    <LinkRows>
      <LinkRow icon={MailIcon} title="Payments" detail="Last one: $70" href="/account/membership#payments" />
      <LinkRow icon={MailIcon} title="Email" detail="pat@example.test" end="Confirmed" />
    </LinkRows>,
  );

  it("is a list, one item per row", () => {
    expect(findAll(find(root, byTag("ul"))!, byTag("li")).map(textOf)).toEqual(["PaymentsLast one: $70", "Emailpat@example.testConfirmed"]);
  });

  it("names a row's link by its title only", () => {
    const links = findAll(root, byAttr("data-slot", "row-link"));
    expect(links.map((link) => [textOf(link), link.attrs.href])).toEqual([["Payments", "/account/membership#payments"]]);
  });

  it("has an arrow only where the row leads somewhere, and hides every icon from screen readers", () => {
    const rows = findAll(root, byTag("li"));
    expect(rows.map((row) => findAll(row, byTag("svg")).length)).toEqual([2, 1]);
    for (const icon of findAll(root, byTag("svg"))) {
      expect(icon.attrs["aria-hidden"] ?? icon.parent?.attrs["aria-hidden"]).toBe("true");
    }
  });
});
