import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_MENU_COOKIE, adminMenuCookie, MENU_WIDE_QUERY, parseAdminMenu } from "./admin-menu";

describe("parseAdminMenu", () => {
  it.each(["full", "icons"] as const)("reads %j", (value) => {
    expect(parseAdminMenu(value)).toBe(value);
  });

  it.each([undefined, "", "Full", "full ", "auto", "true", "<script>", "full;icons"])("takes %j as no choice", (value) => {
    expect(parseAdminMenu(value)).toBeNull();
  });
});

describe("adminMenuCookie", () => {
  it.each(["full", "icons"] as const)("keeps %j for a year, for admin pages only", (choice) => {
    expect(adminMenuCookie(choice)).toBe(`${ADMIN_MENU_COOKIE}=${choice}; Path=/admin; Max-Age=31536000; SameSite=Lax`);
  });
});

it("turns to icons without a choice at the width the stylesheet uses", () => {
  const css = readFileSync(resolve(__dirname, "../../app/globals.css"), "utf8");
  const width = /\(width >= (\d+px)\)/.exec(MENU_WIDE_QUERY)![1];
  expect(css).toMatch(new RegExp(`@media \\(width < ${width}\\) \\{\\s*&:where\\(\\[data-menu="auto"\\]`));
});
