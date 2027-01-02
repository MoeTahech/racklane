import { describe, expect, it, vi } from "vitest";
import { ActionResultsProvider } from "@/components/action-results";
import { byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../../../tests/support/markup";
import { FreezeDecisionButtons } from "./row-actions";

vi.mock("next/navigation", async (importOriginal) => (await import("../../../../tests/support/navigation")).withTestRouter(importOriginal));

vi.mock("./actions", () => ({
  adminRemovePartnerAction: vi.fn(),
  adminRevokeInviteAction: vi.fn(),
  approveFreezeAction: vi.fn(),
  cancelFreezeAction: vi.fn(),
  refundPaymentAction: vi.fn(),
  rejectFreezeAction: vi.fn(),
  voidPaymentAction: vi.fn(),
}));

const CONTEXT = " freeze for Sam Lee, 4 to 10 Dec 2026 (7 days)";

function buttons() {
  const root = renderMarkup(
    <ActionResultsProvider>
      <FreezeDecisionButtons freezeId="freeze-1" description="Rejecting leaves the membership as it is." context={CONTEXT} />
    </ActionResultsProvider>,
  );
  return findAll(root, byTag("button"));
}

describe("freeze decision buttons", () => {
  it.each(["Reject", "Approve"])("%s names the member and the freeze days after its visible word", (label) => {
    const button = buttons().find((candidate) => textOf(candidate).startsWith(label))!;
    expect(textOf(button)).toBe(`${label}${CONTEXT}`);
    const hidden = find(button, byTag("span"));
    expect(hidden && classesOf(hidden)).toEqual(["sr-only"]);
    expect(hidden && textOf(hidden)).toBe(CONTEXT);
  });
});
