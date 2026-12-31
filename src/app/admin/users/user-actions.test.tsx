import type { ReactElement, ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ActionResultsProvider } from "@/components/action-results";
import type { AppRole } from "@/lib/auth/constants";
import { byAttr, byTag, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { UserActions } from "./role-form";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

vi.mock("./actions", () => ({ changeRoleAction: vi.fn() }));

// Open from the start: a closed menu renders only its button.
vi.mock("@/components/ui/dropdown-menu", () => ({
  DropdownMenu: ({ children }: { children: ReactNode }) => children,
  DropdownMenuTrigger: ({ render, children }: { render: ReactElement<{ "aria-label": string }>; children: ReactNode }) => (
    <button type="button" aria-label={render.props["aria-label"]}>
      {children}
    </button>
  ),
  DropdownMenuContent: ({ children }: { children: ReactNode }) => <ul data-menu>{children}</ul>,
  DropdownMenuItem: ({ children }: { children: ReactNode }) => <li>{children}</li>,
  DropdownMenuLinkItem: ({ render, children }: { render: ReactElement<{ href: string }>; children: ReactNode }) => (
    <li data-href={render.props.href}>{children}</li>
  ),
}));

const render = (role: AppRole) =>
  renderMarkup(
    <ActionResultsProvider>
      <UserActions userId="u1" userName="Maya Haddad" role={role} isSelf={false} />
    </ActionResultsProvider>,
  );

const items = (role: AppRole) =>
  findAll(find(render(role), byAttr("data-menu"))!, byTag("li")).map((item) => [textOf(item), item.attrs["data-href"]]);

describe("UserActions", () => {
  it("names the row's button after the person", () => {
    expect(find(render("MEMBER"), byTag("button"))?.attrs["aria-label"]).toBe("Actions for Maya Haddad");
  });

  it("opens the page of a member, and changes the role", () => {
    expect(items("MEMBER")).toEqual([
      ["Open member", "/admin/members/u1"],
      ["Change role", undefined],
    ]);
  });

  it.each(["TRAINER", "ADMIN"] as const)("only changes the role of a %s, who has no member page", (role) => {
    expect(items(role)).toEqual([["Change role", undefined]]);
  });

  it("shows no role form until it is asked for", () => {
    expect(find(render("MEMBER"), byTag("form"))).toBeUndefined();
  });
});
