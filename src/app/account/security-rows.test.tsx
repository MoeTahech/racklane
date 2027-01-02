import { describe, expect, it } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../tests/support/markup";
import { SecurityRows } from "./security-rows";

function render(role: SessionUser["role"], twoFactorEnabled = false, emailConfirmed = true) {
  return renderMarkup(<SecurityRows user={{ email: "pat@example.test", role, twoFactorEnabled }} emailConfirmed={emailConfirmed} />);
}

const links = (root: ReturnType<typeof render>) => findAll(root, byTag("a"));
const filled = (root: ReturnType<typeof render>) => links(root).filter((link) => classesOf(link).includes("bg-primary"));

describe("SecurityRows", () => {
  it.each(["MEMBER", "TRAINER"] as const)("has the email and the password for a %s", (role) => {
    const root = render(role);
    expect(findAll(root, byTag("li")).map(textOf)).toEqual([
      "Emailpat@example.testConfirmed",
      "PasswordWe email you a link to choose a new oneReset password",
    ]);
    expect(links(root).map((link) => link.attrs.href)).toEqual(["/forgot-password"]);
    expect(filled(root)).toEqual([]);
  });

  it("says less about the password on a phone", () => {
    const rest = find(render("MEMBER"), (el) => classesOf(el).includes("max-md:hidden"));
    expect(textOf(rest!)).toBe(" to choose a new one");
  });

  it("says when the email isn't confirmed", () => {
    expect(textOf(findAll(render("MEMBER", false, false), byTag("li"))[0])).toBe("Emailpat@example.testNot confirmed");
  });

  it("asks an admin without two-factor sign-in to set it up, with the page's one filled button", () => {
    const root = render("ADMIN");
    expect(textOf(root)).toContain("Two-factor sign-inOff.");
    expect(filled(root).map((link) => [textOf(link), link.attrs.href])).toEqual([["Set up two-factor sign-in", "/account/two-factor"]]);
  });

  it.each(["ADMIN", "TRAINER", "MEMBER"] as const)("lets a %s who has two-factor sign-in on manage it, with a quiet button", (role) => {
    const root = render(role, true);
    expect(textOf(root)).toContain("Two-factor sign-inOn.");
    const link = find(root, (el) => el.tag === "a" && textOf(el) === "Manage two-factor sign-in");
    expect(link?.attrs.href).toBe("/account/two-factor");
    expect(filled(root)).toEqual([]);
  });
});
