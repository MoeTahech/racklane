import { describe, expect, it, vi } from "vitest";
import { byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { InviteActions, InviteActionsProvider } from "./invite-forms";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

vi.mock("./actions", () => ({
  createInviteAction: vi.fn(),
  resendInviteAction: vi.fn(),
  revokeInviteAction: vi.fn(),
}));

function buttons(email: string) {
  const root = renderMarkup(
    <InviteActionsProvider>
      <InviteActions inviteId="invite-1" email={email} canResend canRevoke />
    </InviteActionsProvider>,
  );
  return findAll(root, byTag("button"));
}

describe("InviteActions", () => {
  it("names the invite's email after Resend and Withdraw, so repeated rows can be told apart", () => {
    const [resend, withdraw] = buttons("sam@example.com");
    expect(textOf(resend)).toBe("Resend invite for sam@example.com");
    expect(textOf(withdraw)).toBe("Withdraw invite for sam@example.com");
    for (const button of [resend, withdraw]) {
      const hidden = find(button, byTag("span"));
      expect(hidden && classesOf(hidden)).toEqual(["sr-only"]);
      expect(hidden && textOf(hidden)).toBe(" invite for sam@example.com");
    }
  });

  it("gives each row its own names", () => {
    const first = buttons("sam@example.com").map(textOf);
    const second = buttons("kim@example.com").map(textOf);
    expect(first.some((name) => second.includes(name))).toBe(false);
  });
});
