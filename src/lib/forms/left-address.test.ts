import { describe, expect, it } from "vitest";
import { followAddress, type ShownAt } from "./left-address";

const ALL = "/admin/memberships";
const ENDED = "/admin/memberships?status=ended";
const recorded = { status: "success", message: "Payment recorded." };

/** Follows a list from one render to the next, and tells after each whether the result has to go. */
function follow(...renders: [result: unknown, address: string | undefined][]): boolean[] {
  let shown: ShownAt = { result: null, address: renders[0][1], left: false };
  return renders.map(([result, address]) => {
    shown = followAddress(shown, result, address);
    return shown.left;
  });
}

describe("followAddress", () => {
  it("keeps a result through the refresh right after its action", () => {
    expect(follow([null, ALL], [recorded, ALL], [recorded, ALL])).toEqual([false, false, false]);
  });

  it("lets it go when the list goes to another address, also after coming back to the first", () => {
    expect(follow([recorded, ALL], [recorded, ENDED], [recorded, ALL])).toEqual([false, true, true]);
  });

  it("shows the next result, also one with the same words", () => {
    expect(follow([recorded, ALL], [recorded, ENDED], [{ ...recorded }, ENDED], [null, ENDED])).toEqual([false, true, false, false]);
  });

  it("shows a result that settles after the list has gone on, until the list goes on again", () => {
    expect(follow([null, ALL], [null, ENDED], [recorded, ENDED], [recorded, ALL])).toEqual([false, true, false, true]);
  });

  it("never lets one go on a page without an address", () => {
    expect(follow([recorded, undefined], [recorded, undefined])).toEqual([false, false]);
  });

  it("gives back what it got when nothing changed, so a render doesn't start another", () => {
    const shown: ShownAt = { result: recorded, address: ALL, left: false };
    expect(followAddress(shown, recorded, ALL)).toBe(shown);
    const left = followAddress(shown, recorded, ENDED);
    expect(followAddress(left, recorded, ENDED)).toBe(left);
    expect(followAddress(left, recorded, ALL)).toBe(left);
  });
});
