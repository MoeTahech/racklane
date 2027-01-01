import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { byAttr, byTag, classesOf, elements, find, findAll, renderMarkup, textOf } from "../../../tests/support/markup";
import { AdminNav } from "./admin-nav";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => "/admin/members",
}));

// A closed tooltip renders nothing, so this shows what each would say and whether it would open.
vi.mock("@/components/ui/tooltip", () => ({
  Tooltip: ({ label, disabled, children }: { label: string; disabled?: boolean; children: ReactElement }) => (
    <span data-tooltip={label} data-off={String(disabled)}>
      {children}
    </span>
  ),
}));

const NAMES = ["Today", "Members", "Memberships", "Payments", "Users", "Trainers"];

const render = (stored?: "full" | "icons") => {
  const root = renderMarkup(<AdminNav stored={stored} />);
  return { nav: find(root, byAttr("aria-label", "Admin"))!, button: find(root, byTag("button"))! };
};

const tooltips = (nav: ReturnType<typeof render>["nav"]) =>
  findAll(nav, byAttr("data-tooltip")).map((element) => [element.attrs["data-tooltip"], element.attrs["data-off"]]);

describe("AdminNav", () => {
  it.each([
    ["full", "true"],
    ["icons", "false"],
  ] as const)("starts as it was left: %s", (stored, expanded) => {
    const { nav, button } = render(stored);
    expect(nav.attrs["data-menu"]).toBe(stored);
    expect(button.attrs).toMatchObject({ type: "button", "aria-label": "Full menu", "aria-expanded": expanded });
  });

  it("leaves it to the window's width without a choice, which only the browser knows", () => {
    const { nav, button } = render();
    expect(nav.attrs["data-menu"]).toBe("auto");
    expect(button.attrs["aria-label"]).toBe("Full menu");
    expect(button.attrs).not.toHaveProperty("aria-expanded");
  });

  it("keeps every link's name for screen readers, and says it in a tooltip only while shrunk", () => {
    const { nav } = render("icons");
    expect(findAll(nav, byTag("a")).map(textOf)).toEqual(NAMES);
    for (const link of findAll(nav, byTag("a"))) expect(classesOf(find(link, byTag("span")))).toEqual(["menu-icons:sr-only"]);
    expect(tooltips(nav)).toEqual(NAMES.map((name) => [name, "false"]));
    expect(tooltips(render("full").nav)).toEqual(NAMES.map((name) => [name, "true"]));
  });

  it("floats: the panel and its button stay 12 px from the window's top, without a line down the page", () => {
    const [button, panel] = elements(render().nav);
    for (const part of [button, panel]) expect(classesOf(part)).toEqual(expect.arrayContaining(["sticky", "top-3"]));
    expect(classesOf(panel)).toEqual(expect.arrayContaining(["border", "max-h-[calc(100dvh-1.5rem)]"]));
    expect(classesOf(render().nav).some((name) => name.startsWith("border"))).toBe(false);
  });

  it("isn't printed", () => {
    expect(classesOf(render().nav)).toContain("print:hidden");
  });
});
