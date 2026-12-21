import type { ReactElement } from "react";
import { describe, expect, it } from "vitest";
import { byTag, classesOf, find, renderMarkup, textOf } from "../../tests/support/markup";
import { SubmitButton } from "./submit-button";

function button(element: ReactElement) {
  return find(renderMarkup(element), byTag("button"))!;
}

describe("SubmitButton", () => {
  it("submits and is enabled while idle", () => {
    const idle = button(<SubmitButton pending={false}>Save</SubmitButton>);
    expect(idle.attrs.type).toBe("submit");
    expect(idle.attrs).not.toHaveProperty("disabled");
    expect(idle.attrs["aria-disabled"]).not.toBe("true");
    expect(idle.attrs).not.toHaveProperty("aria-busy");
  });

  it("stays focusable while pending, so focus doesn't drop to the page, and reports itself disabled and busy", () => {
    const pending = button(<SubmitButton pending>Save</SubmitButton>);
    expect(pending.attrs).not.toHaveProperty("disabled");
    expect(pending.attrs["aria-disabled"]).toBe("true");
    expect(pending.attrs["aria-busy"]).toBe("true");
    expect(pending.attrs.tabindex ?? "0").toBe("0");
    expect(classesOf(pending)).toEqual(expect.arrayContaining(["aria-disabled:opacity-50"]));
  });

  it("is disabled natively when disabled without a pending submit", () => {
    const disabled = button(
      <SubmitButton pending={false} disabled>
        Save
      </SubmitButton>,
    );
    expect(disabled.attrs).toHaveProperty("disabled");
    expect(disabled.attrs["aria-disabled"]).not.toBe("true");
  });

  it("puts hidden context text after the visible label, so the name still starts with it", () => {
    const withContext = button(
      <SubmitButton pending={false} context=" invite for sam@example.com">
        Resend
      </SubmitButton>,
    );
    expect(textOf(withContext)).toBe("Resend invite for sam@example.com");
    const hidden = find(withContext, byTag("span"));
    expect(hidden && classesOf(hidden)).toEqual(["sr-only"]);
    expect(hidden && textOf(hidden)).toBe(" invite for sam@example.com");
  });

  it("adds no hidden text without a context", () => {
    expect(find(button(<SubmitButton pending={false}>Save</SubmitButton>), byTag("span"))).toBeUndefined();
  });
});
