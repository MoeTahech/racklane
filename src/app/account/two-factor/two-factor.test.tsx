import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, renderServerMarkup, textOf } from "../../../../tests/support/markup";
import { sessionUser } from "../../../../tests/support/session-user";
import { TwoFactorCard } from "../two-factor-card";
import TwoFactorPage from "./page";
import { AppStep } from "./two-factor-setup";

const session = vi.hoisted(() => ({ user: null as SessionUser | null }));

vi.mock("@/lib/auth/session", async () => {
  const guards = await import("@/lib/auth/guards");
  return { ...guards, ...guards.createGuards(async () => session.user) };
});

afterEach(() => {
  session.user = null;
});

function user(role: SessionUser["role"], twoFactorEnabled: boolean): SessionUser {
  return sessionUser({
    id: "00000000-0000-4000-8000-000000000000",
    name: "Pat Admin",
    email: "pat@example.test",
    role,
    twoFactorEnabled,
  });
}

const page = (search: Record<string, string | string[] | undefined> = {}) =>
  renderServerMarkup(<TwoFactorPage params={Promise.resolve({})} searchParams={Promise.resolve(search)} />);

async function digestOf(promise: Promise<unknown>): Promise<string | undefined> {
  return promise.then(
    () => undefined,
    (error: { digest?: string }) => error.digest,
  );
}

describe("two-factor page", () => {
  it("asks an admin without two-factor for the password, never through the address", async () => {
    session.user = user("ADMIN", false);
    const root = await page();
    expect(textOf(find(root, byTag("h1"))!)).toBe("Set up two-factor sign-in");
    const form = find(root, byTag("form"))!;
    expect(form.attrs.method).toBe("post");
    expect(find(form, byAttr("name", "password"))?.attrs).toMatchObject({ type: "password", autoComplete: "current-password" });
  });

  it.each(["ADMIN", "TRAINER", "MEMBER"] as const)("only says it is on for a %s who has it on", async (role) => {
    session.user = user(role, true);
    const root = await page();
    expect(textOf(find(root, byTag("h1"))!)).toBe("Two-factor sign-in is on");
    expect(find(root, byTag("form"))).toBeUndefined();
  });

  it.each(["TRAINER", "MEMBER"] as const)("is a 404 for a %s without two-factor", async (role) => {
    session.user = user(role, false);
    expect(await digestOf(page())).toBe("NEXT_HTTP_ERROR_FALLBACK;404");
  });

  it.each([
    { next: "/admin/payments", kept: "/admin/payments" },
    { next: ["/admin/payments", "/admin/users"], kept: "/admin/payments" },
    { next: undefined, kept: "/admin/members" },
    { next: "https://evil.example", kept: "/admin/members" },
  ])("sends a signed-out visitor to sign in and back, with next=$next", async ({ next, kept }) => {
    const digest = await digestOf(page({ next }));
    const target = new URL(digest!.split(";")[2], "http://fitgate.invalid");
    expect(target.pathname).toBe("/sign-in");
    const back = new URL(target.searchParams.get("next")!, target);
    expect(back.pathname).toBe("/account/two-factor");
    expect(back.searchParams.get("next")).toBe(kept);
  });
});

describe("app step", () => {
  const KEY = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  const URI = `otpauth://totp/Gym:pat%40example.test?secret=${KEY}&issuer=Gym&digits=6&period=30`;
  const noop = () => {};
  const root = renderMarkup(<AppStep totpURI={URI} onConfirmed={noop} onRestart={noop} onReload={noop} />);

  it("shows the code to scan, and the key in groups of four", () => {
    expect(find(root, byTag("svg"))?.attrs["aria-label"]).toBe("QR code for your authenticator app");
    const key = find(root, (el) => classesOf(el).includes("font-mono"));
    expect(textOf(key!)).toBe("ABCD EFGH IJKL MNOP QRST UVWX YZ");
  });

  it("offers a phone the app itself and a Copy button", () => {
    const link = find(root, byTag("a"))!;
    expect(link.attrs.href).toBe(URI);
    expect(textOf(link)).toBe("Open authenticator app");
    expect(findAll(root, byTag("button")).map(textOf)).toEqual(["Copy key", "Turn on"]);
  });

  it("puts the key in no other attribute", () => {
    const attributes = findAll(root, () => true).flatMap((el) => Object.entries(el.attrs));
    expect(attributes.filter(([, value]) => value.includes(KEY)).map(([name]) => name)).toEqual(["href"]);
  });

  it("moves focus to its heading and asks for the app's code", () => {
    expect(find(root, byTag("h1"))?.attrs.tabindex).toBe("-1");
    expect(find(root, byAttr("name", "code"))?.attrs.autoComplete).toBe("one-time-code");
  });
});

describe("TwoFactorCard", () => {
  it("invites an admin to set it up", () => {
    const link = find(renderMarkup(<TwoFactorCard user={user("ADMIN", false)} />), byTag("a"))!;
    expect(link.attrs.href).toBe("/account/two-factor");
    expect(textOf(link)).toBe("Set up two-factor sign-in");
  });

  it("shows anyone who has it on that it is on", () => {
    expect(textOf(renderMarkup(<TwoFactorCard user={user("MEMBER", true)} />))).toContain("On.");
  });

  it.each(["TRAINER", "MEMBER"] as const)("is not there for a %s without it", (role) => {
    expect(textOf(renderMarkup(<TwoFactorCard user={user(role, false)} />))).toBe("");
  });
});
