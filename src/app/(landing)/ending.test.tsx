import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { APP_NAME } from "@/lib/brand";
import {
  byAttr,
  byTag,
  classesOf,
  find,
  findAll,
  renderMarkup,
  renderServerMarkup,
  textOf,
} from "../../../tests/support/markup";
import { sessionUser } from "../../../tests/support/session-user";
import { Ending } from "./ending";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", () => ({ getCurrentUser: async () => session.user }));

afterEach(() => {
  session.user = null;
});

describe("Ending", () => {
  it("shows the named mark, the title and three steps in order", () => {
    const shell = renderMarkup(<Ending />);
    expect(find(shell, byAttr("data-slot", "logo-mark"))!.attrs).toMatchObject({ role: "img", "aria-label": APP_NAME });
    expect(findAll(shell, byTag("h2")).map(textOf)).toEqual(["Built for athletes"]);
    const steps = findAll(find(shell, byTag("ol"))!, byTag("li"));
    expect(steps.map((step) => [textOf(find(step, byTag("h3"))!), textOf(find(step, byTag("p"))!)])).toEqual([
      ["Create your account", "Sign up with your email and confirm it."],
      ["Try the gym", "Start your free Gym Trial and train until closing."],
      ["Join at the front desk", "Choose a plan, pay there, and see it in your account."],
    ]);
  });

  it("holds the title and the steps in what How to join links to, able to take focus and clear of the bar", () => {
    const target = find(renderMarkup(<Ending />), byAttr("id", "how-to-join"))!;
    expect(target.attrs.tabindex).toBe("-1");
    expect(classesOf(target)).toEqual(expect.arrayContaining(["scroll-mt-21", "outline-none"]));
    expect(findAll(target, byTag("h2")).map(textOf)).toEqual(["Built for athletes"]);
    expect(findAll(target, byTag("li"))).toHaveLength(3);
    expect(find(target, byAttr("data-slot", "logo-mark"))).toBeUndefined();
  });

  it("offers a signed-out visitor one link, to create an account", async () => {
    const links = findAll(await renderServerMarkup(<Ending />), byTag("a"));
    expect(links.map((link) => [link.attrs.href, textOf(link)])).toEqual([["/sign-up", "Create an account"]]);
  });

  it("offers a signed-in visitor one link, to their account", async () => {
    session.user = sessionUser({
      id: "00000000-0000-4000-8000-000000000000",
      name: "Pat Member",
      email: "pat@example.test",
      role: "MEMBER",
      twoFactorEnabled: false,
    });
    const links = findAll(await renderServerMarkup(<Ending />), byTag("a"));
    expect(links.map((link) => [link.attrs.href, textOf(link)])).toEqual([["/account", "Go to your account"]]);
  });

  it("has centered links for visitors without JavaScript", () => {
    const fallback = find(renderMarkup(<Ending />), byTag("noscript"))!;
    expect(findAll(fallback, byTag("a")).map((link) => link.attrs.href)).toEqual(["/sign-up", "/sign-in"]);
    expect(classesOf(find(fallback, byTag("div")))).toContain("justify-center");
  });
});
