import { beforeEach, describe, expect, it, vi } from "vitest";
import { RecoveryCodeField } from "@/components/code-fields";
import { PASSWORD_HINT, PASSWORD_MIN_LENGTH } from "@/lib/auth/schemas";
import { byAttr, byTag, find, findAll, renderMarkup, renderServerMarkup, textOf } from "../../../tests/support/markup";
import { ResetPasswordForm } from "./reset-password/reset-password-form";
import { SignInForm } from "./sign-in/sign-in-form";
import { TwoFactorStep } from "./sign-in/two-factor-step";
import SignUpPage from "./sign-up/page";
import { SignUpForm } from "./sign-up/sign-up-form";
import { VerifyEmailView } from "./verify-email/verify-email-view";

const NEXT = "/invite/membership/abc";

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  const getSessionUser = async () => null;
  return { ...guards, ...guards.createGuards(getSessionUser), getSessionUser };
});

const DEFAULT_SEARCH = { next: NEXT, email: "pat@example.test", token: "reset-token" };

const search = vi.hoisted(() => ({ params: {} as Record<string, string> }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useSearchParams: () => new URLSearchParams(search.params),
}));

beforeEach(() => {
  search.params = DEFAULT_SEARCH;
});

describe("sign-up page", () => {
  it("renders the form's fields through its wrappers", async () => {
    const page = await renderServerMarkup(
      <SignUpPage params={Promise.resolve({})} searchParams={Promise.resolve({ next: NEXT, email: "pat@example.test" })} />,
    );
    for (const name of ["name", "email", "password"]) {
      expect(find(page, byAttr("name", name))).toBeDefined();
    }
  });
});

describe.each([
  { name: "sign-up form", form: <SignUpForm />, field: "password" },
  { name: "reset-password form", form: <ResetPasswordForm />, field: "password" },
])("$name password hint", ({ form, field }) => {
  it("describes the new password field by the shared hint", () => {
    const root = renderMarkup(form);
    const input = find(root, byAttr("name", field));
    expect(input?.attrs["aria-describedby"]).toBe(`${field}-hint`);
    expect(textOf(find(root, (el) => el.attrs.id === `${field}-hint`)!)).toBe(PASSWORD_HINT);
  });

  it("builds the hint from the minimum length", () => {
    expect(PASSWORD_HINT).toBe(`At least ${PASSWORD_MIN_LENGTH} characters. Don't reuse a password from another site.`);
  });
});

describe("reset-password form", () => {
  it("asks for a new password while the link carries a token", () => {
    const root = renderMarkup(<ResetPasswordForm />);
    expect(textOf(find(root, byTag("h1"))!)).toBe("Choose a new password");
    expect(find(root, byTag("form"))).toBeDefined();
  });

  it.each<{ name: string; params: Record<string, string> }>([
    { name: "without a token", params: { next: NEXT } },
    { name: "with an error from the link", params: { token: "reset-token", error: "INVALID_TOKEN" } },
  ])("names the expired link in its heading and shows no form $name", ({ params }) => {
    search.params = params;
    const root = renderMarkup(<ResetPasswordForm />);
    expect(textOf(find(root, byTag("h1"))!)).toBe("This link has expired");
    expect(textOf(find(root, byAttr("role", "alert"))!)).toBe("This reset link is invalid or has expired.");
    expect(find(root, byTag("form"))).toBeUndefined();
    expect(find(root, byTag("a"))?.attrs.href).toBe("/forgot-password");
  });

  it("holds its message in a focusable region, so a failed submit can move focus to it", () => {
    search.params = { next: NEXT };
    const region = find(renderMarkup(<ResetPasswordForm />), (el) => el.attrs.tabindex === "-1");
    expect(region).toBeDefined();
    expect(textOf(find(region!, byAttr("role", "alert"))!)).toBe("This reset link is invalid or has expired.");
  });
});

describe("verify-email view", () => {
  function view(params: Record<string, string>) {
    search.params = params;
    const root = renderMarkup(<VerifyEmailView />);
    return {
      title: textOf(find(root, byTag("h1"))!),
      text: textOf(root),
      form: find(root, byTag("form")),
      links: findAll(root, byTag("a")).map((anchor) => [textOf(anchor), anchor.attrs.href]),
    };
  }

  it("confirms the email, links to sign-in with `next` and offers a password reset", () => {
    const { title, text, form, links } = view({ verified: "1", next: NEXT });
    expect(title).toBe("Email verified");
    expect(text).toContain("Password doesn't work?");
    expect(form).toBeUndefined();
    expect(links).toEqual([
      ["Sign in", `/sign-in?next=${encodeURIComponent(NEXT)}`],
      ["Reset your password", "/forgot-password"],
    ]);
  });

  it("never passes on an off-site `next`", () => {
    expect(view({ verified: "1", next: "/.//evil.com" }).links[0]).toEqual(["Sign in", "/sign-in?next=%2Faccount"]);
  });

  it.each(["TOKEN_EXPIRED", "INVALID_TOKEN"])("shows the resend form for a link that failed with %s", (error) => {
    const { title, form } = view({ verified: "1", next: NEXT, error });
    expect(title).toBe("This link has expired");
    expect(form).toBeDefined();
  });

  it("claims nothing on a visit without a link", () => {
    const { title, form } = view({ next: NEXT });
    expect(title).toBe("Verify your email");
    expect(form).toBeDefined();
  });
});

describe("sign-in code step", () => {
  const root = () => renderMarkup(<TwoFactorStep next={NEXT} onRestart={() => {}} />);

  it("starts with the app code, under a heading that can take focus", () => {
    const heading = find(root(), byTag("h1"))!;
    expect(textOf(heading)).toBe("Enter your code");
    expect(heading.attrs.tabindex).toBe("-1");
    const buttons = findAll(root(), byTag("button"));
    expect(buttons.map((button) => [button.attrs.type, textOf(button)])).toEqual([
      ["submit", "Sign in"],
      ["button", "Use a recovery code"],
    ]);
  });

  it("asks for a one-time code on a numeric keyboard, with room for a pasted space", () => {
    const input = find(root(), byAttr("name", "code"))!;
    expect(input.attrs).toMatchObject({ type: "text", inputMode: "numeric", autoComplete: "one-time-code" });
    expect(input.attrs).not.toHaveProperty("maxLength");
  });

  it("keeps a recovery code's case, and keeps it out of the browser's form history", () => {
    const input = find(renderMarkup(<RecoveryCodeField error="Wrong" />), byAttr("name", "code"))!;
    expect(input.attrs).toMatchObject({ autoComplete: "off", autoCapitalize: "none", "aria-describedby": "code-error" });
    expect(input.attrs).not.toHaveProperty("inputMode");
    expect(input.attrs).not.toHaveProperty("maxLength");
  });

  it("goes back to a password form whose message can take focus", () => {
    const region = find(renderMarkup(<SignInForm />), (el) => el.attrs.tabindex === "-1");
    expect(find(region!, byAttr("role", "alert"))).toBeDefined();
  });
});

describe.each([
  { name: "sign-in form", form: <SignInForm />, link: "/sign-up" },
  { name: "sign-up form", form: <SignUpForm />, link: "/sign-in" },
])("$name with an email in the URL", ({ form, link }) => {
  it("leaves the email field empty", () => {
    const input = find(renderMarkup(form), byAttr("name", "email"));
    expect(input).toBeDefined();
    expect(input?.attrs).not.toHaveProperty("value");
  });

  it("links across with only `next`", () => {
    const hrefs = findAll(renderMarkup(form), byTag("a")).map((anchor) => anchor.attrs.href);
    expect(hrefs).toContain(`${link}?next=${encodeURIComponent(NEXT)}`);
    for (const href of hrefs) {
      expect(href).not.toContain("@");
      expect(href).not.toContain("email=");
    }
  });
});
