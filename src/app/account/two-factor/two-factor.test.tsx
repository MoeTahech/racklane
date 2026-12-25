import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { SessionUser } from "@/lib/auth/guards";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, renderServerMarkup, textOf } from "../../../../tests/support/markup";
import { sessionUser } from "../../../../tests/support/session-user";
import { TwoFactorCard } from "../two-factor-card";
import TwoFactorPage from "./page";
import { ChangeForm, TurnOffForm, turnOffCopy } from "./manage-two-factor";
import { AppStep, stepAfterAppChange, TwoFactorScreen } from "./two-factor-setup";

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

  it.each([
    { role: "ADMIN", actions: ["Get new recovery codes", "Change authenticator app", "Turn off"] },
    { role: "TRAINER", actions: ["Get new recovery codes", "Turn off"] },
    { role: "MEMBER", actions: ["Get new recovery codes", "Turn off"] },
  ] as const)("offers a $role who has it on: $actions", async ({ role, actions }) => {
    session.user = user(role, true);
    const root = await page();
    expect(textOf(find(root, byTag("h1"))!)).toBe("Two-factor sign-in is on");
    expect(find(root, byTag("h1"))?.attrs).not.toHaveProperty("tabindex");
    expect(findAll(root, byTag("button")).map(textOf)).toEqual(actions);
    expect(find(root, byTag("a"))?.attrs.href).toBe("/account");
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

const KEY = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const URI = `otpauth://totp/Gym:pat%40example.test?secret=${KEY}&issuer=Gym&digits=6&period=30`;
const CODES = ["aB3dE-fG7hJ", "kL9mN-pQ2rS"];
const noop = () => {};

/** `enabled` is what the last server render said, which may be older or newer than the step on screen. */
describe.each([true, false])("a step on screen, with enabled=%s from the server", (enabled) => {
  type ScreenStep = ComponentProps<typeof TwoFactorScreen>["step"];
  const screen = (step: ScreenStep) =>
    renderMarkup(<TwoFactorScreen enabled={enabled} isAdmin pagePath="/account/two-factor" next="/admin/members" step={step} onStep={noop} />);
  const title = (root: ReturnType<typeof screen>) => textOf(find(root, byTag("h1"))!);

  it("keeps the new key while the app is changed, and says two-factor is off", () => {
    const root = screen(stepAfterAppChange({ status: "app", totpURI: URI, recoveryCodes: CODES }));
    expect(title(root)).toBe("Connect your new app");
    expect(find(root, byTag("svg"))?.attrs["aria-label"]).toBe("QR code for your authenticator app");
    expect(textOf(root)).toContain("two-factor sign-in is off until you finish this step");
  });

  it("says two-factor is off and offers the setup when the new one couldn't start", () => {
    const root = screen(stepAfterAppChange({ status: "removed" }));
    expect(title(root)).toBe("Set up two-factor sign-in");
    expect(textOf(find(root, byAttr("role", "alert"))!)).toMatch(/^Two-factor sign-in is now off\. Your old app was removed/);
    // Said outside the message as well, which the next error replaces.
    expect(textOf(root)).toContain("Two-factor sign-in is off because your old app was removed.");
    expect(find(root, byTag("form"))?.attrs.method).toBe("post");
    expect(find(root, byAttr("name", "password"))).toBeDefined();
  });

  it.each([
    { after: "setup", heading: "Save your recovery codes", oldOnes: false },
    { after: "change-app", heading: "Save your new recovery codes", oldOnes: true },
    { after: "new-codes", heading: "Save your new recovery codes", oldOnes: true },
  ] as const)("keeps the recovery codes after $after", ({ after, heading, oldOnes }) => {
    const root = screen({ name: "codes", recoveryCodes: CODES, after });
    expect(title(root)).toBe(heading);
    expect(findAll(root, byTag("li")).map(textOf)).toEqual(CODES);
    expect(textOf(root).includes("Your old recovery codes no longer work.")).toBe(oldOnes);
  });
});

describe("ChangeForm", () => {
  const form = (confirm?: { title: string; description: string }) =>
    renderMarkup(
      <ChangeForm
        title="Turn off two-factor sign-in"
        description="Enter your password and a code to turn it off."
        submitLabel="Turn off"
        pendingLabel="Turning off…"
        confirm={confirm}
        action={async () => ({ status: "off" })}
        onDone={noop}
        onCancel={noop}
        onReload={noop}
      />,
    );

  it("asks for the password and the app's code, never through the address", () => {
    const root = form();
    const element = find(root, byTag("form"))!;
    expect(element.attrs.method).toBe("post");
    expect(find(element, byAttr("name", "password"))?.attrs).toMatchObject({ type: "password", autoComplete: "current-password" });
    expect(find(element, byAttr("name", "code"))?.attrs).toMatchObject({ autoComplete: "one-time-code", inputMode: "numeric" });
    expect(find(root, byTag("h1"))?.attrs.tabindex).toBe("-1");
  });

  it.each([
    { confirm: undefined, type: "submit" },
    { confirm: { title: "Turn off two-factor sign-in?", description: "Signing in will take only your password." }, type: "button" },
  ])("sends the form with a $type button", ({ confirm, type }) => {
    const buttons = findAll(form(confirm), byTag("button"));
    expect(buttons.map((button) => [textOf(button), button.attrs.type])).toEqual([
      ["Use a recovery code", "button"],
      // With a dialog nothing on the page itself submits the form.
      ["Turn off", type],
      ["Cancel", "button"],
    ]);
  });
});

describe("turning off", () => {
  const CLOSING = "The admin pages close until you set up two-factor sign-in again.";

  it("warns an admin on the form and in the dialog that the admin pages close", () => {
    expect(textOf(renderMarkup(<TurnOffForm isAdmin onCancel={noop} onReload={noop} />))).toContain(CLOSING);
    expect(turnOffCopy(true).confirm.description).toContain(CLOSING);
  });

  it("says nothing about admin pages to anyone else", () => {
    expect(textOf(renderMarkup(<TurnOffForm isAdmin={false} onCancel={noop} onReload={noop} />))).not.toMatch(/admin/i);
    expect(JSON.stringify(turnOffCopy(false))).not.toMatch(/admin/i);
  });
});

describe("app step", () => {
  const root = renderMarkup(<AppStep totpURI={URI} replacing={false} onConfirmed={noop} onRestart={noop} onReload={noop} />);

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
