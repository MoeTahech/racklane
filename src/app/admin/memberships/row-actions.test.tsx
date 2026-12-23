import type { ReactElement } from "react";
import { describe, expect, it, vi } from "vitest";
import { ActionResultsProvider } from "@/components/action-results";
import { byTag, classesOf, find, renderMarkup, textOf } from "../../../../tests/support/markup";
import { ApproveFreezeButton, RejectFreezeButton } from "./row-actions";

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

function trigger(element: ReactElement) {
  return find(renderMarkup(<ActionResultsProvider>{element}</ActionResultsProvider>), byTag("button"))!;
}

describe("pending freeze row buttons", () => {
  it.each([
    ["Approve", <ApproveFreezeButton key="approve" freezeId="freeze-1" context={CONTEXT} />],
    ["Reject", <RejectFreezeButton key="reject" freezeId="freeze-1" description="Rejecting leaves the membership as it is." context={CONTEXT} />],
  ])("%s names the member and the freeze days after its visible word", (label, element) => {
    const button = trigger(element);
    expect(textOf(button)).toBe(`${label}${CONTEXT}`);
    const hidden = find(button, byTag("span"));
    expect(hidden && classesOf(hidden)).toEqual(["sr-only"]);
    expect(hidden && textOf(hidden)).toBe(CONTEXT);
  });
});
