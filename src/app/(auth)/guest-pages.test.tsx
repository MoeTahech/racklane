import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { byAttr, byTag, find, renderMarkup, renderServerMarkup } from "../../../tests/support/markup";
import { sessionUser } from "../../../tests/support/session-user";
import ForgotPasswordPage from "./forgot-password/page";
import SignInPage from "./sign-in/page";
import SignUpPage from "./sign-up/page";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  const getSessionUser = async () => session.user;
  return { ...guards, ...guards.createGuards(getSessionUser), getSessionUser };
});

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(),
}));

type SearchParams = Record<string, string | string[] | undefined>;

const PAGES: { name: string; render: (searchParams: SearchParams) => ReactElement }[] = [
  { name: "sign-in", render: (search) => <SignInPage params={Promise.resolve({})} searchParams={Promise.resolve(search)} /> },
  { name: "sign-up", render: (search) => <SignUpPage params={Promise.resolve({})} searchParams={Promise.resolve(search)} /> },
];

const member = sessionUser({
  id: "00000000-0000-4000-8000-000000000000",
  name: "Pat Member",
  email: "pat@example.test",
  role: "MEMBER",
  twoFactorEnabled: false,
});

async function digestOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise;
  } catch (error) {
    return (error as { digest?: string }).digest;
  }
  return undefined;
}

function redirectTarget(path: string): RegExp {
  return new RegExp(`^NEXT_REDIRECT;[^;]*;${path.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")};`);
}

afterEach(() => {
  session.user = null;
});

describe.each(PAGES)("$name page", ({ render }) => {
  describe("signed in", () => {
    it("redirects to a safe `next`", async () => {
      session.user = member;
      const digest = await digestOf(renderServerMarkup(render({ next: "/invite/membership/abc" })));
      expect(digest).toMatch(redirectTarget("/invite/membership/abc"));
    });

    it.each([
      { label: "an unsafe `next`", search: { next: "https://evil.example" } },
      { label: "no `next`", search: {} },
    ])("redirects to /account with $label", async ({ search }) => {
      session.user = member;
      const digest = await digestOf(renderServerMarkup(render(search)));
      expect(digest).toMatch(redirectTarget("/account"));
    });
  });

  describe("signed out", () => {
    it("renders the form without redirecting", async () => {
      const page = await renderServerMarkup(render({ next: "/account/membership" }));
      expect(find(page, byTag("form"))).toBeDefined();
      expect(find(page, byAttr("name", "email"))).toBeDefined();
    });
  });
});

describe("forgot-password page", () => {
  it("renders its form in the static shell for a signed-in user", async () => {
    session.user = member;
    const shell = renderMarkup(<ForgotPasswordPage />);
    expect(find(shell, byTag("form"))).toBeDefined();
    expect(find(shell, byAttr("name", "email"))).toBeDefined();
    const page = await renderServerMarkup(<ForgotPasswordPage />);
    expect(find(page, byAttr("name", "email"))).toBeDefined();
  });
});
