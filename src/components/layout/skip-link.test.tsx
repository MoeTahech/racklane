import { describe, expect, it } from "vitest";
import { firstVisible } from "./skip-link";

const PARENT = {} as Element;

function main(name: string, visibility: { checkVisibility?: boolean; offsetParent?: Element | null }) {
  return {
    name,
    offsetParent: visibility.offsetParent ?? null,
    ...(visibility.checkVisibility === undefined ? {} : { checkVisibility: () => visibility.checkVisibility! }),
  };
}

describe("firstVisible", () => {
  it("skips the mains of hidden Activity routes, whatever their order", () => {
    const hidden = main("hidden", { checkVisibility: false });
    const active = main("active", { checkVisibility: true, offsetParent: PARENT });
    expect(firstVisible([hidden, active])).toBe(active);
    expect(firstVisible([active, hidden])).toBe(active);
  });

  it("falls back to offsetParent where checkVisibility is missing", () => {
    const hidden = main("hidden", {});
    const active = main("active", { offsetParent: PARENT });
    expect(firstVisible([hidden, active])).toBe(active);
  });

  it("finds nothing when every main is hidden, so the link's href takes over", () => {
    expect(firstVisible([main("a", { checkVisibility: false }), main("b", {})])).toBeNull();
    expect(firstVisible([])).toBeNull();
  });
});
