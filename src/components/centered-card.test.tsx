import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
import { CenteredCard } from "./centered-card";

describe("CenteredCard", () => {
  it("renders the title as a heading that is not focusable by default", () => {
    const heading = find(renderMarkup(<CenteredCard title="Reset your password">{null}</CenteredCard>), byTag("h1"));
    expect(heading && textOf(heading)).toBe("Reset your password");
    expect(heading?.attrs).not.toHaveProperty("tabindex");
  });

  it("keeps hyphenated words on one line without changing the heading text", () => {
    const heading = find(renderMarkup(<CenteredCard title="Set up two-factor sign-in">{null}</CenteredCard>), byTag("h1"))!;
    expect(textOf(heading)).toBe("Set up two-factor sign-in");
    expect(findAll(heading, byAttr("class", "whitespace-nowrap")).map(textOf)).toEqual(["two-factor", "sign-in"]);
  });

  it.each([
    ["Sign in", "text-(length:--centered-title,1.875rem)"],
    ["Create your account", "text-(length:--centered-title-long,1.875rem)"],
  ])("gives %s the size its length allows", (title, size) => {
    const heading = find(renderMarkup(<CenteredCard title={title}>{null}</CenteredCard>), byTag("h1"))!;
    expect(classesOf(heading)).toContain(size);
  });

  it("holds the footer inside the card", () => {
    const card = find(renderMarkup(<CenteredCard title="Sign in" footer="New here?">Form</CenteredCard>), byAttr("data-slot", "card"))!;
    expect(textOf(card)).toContain("New here?");
  });

  it("makes the heading programmatically focusable with focusTitle", () => {
    const heading = find(
      renderMarkup(
        <CenteredCard title="Check your email" focusTitle>
          {null}
        </CenteredCard>,
      ),
      byTag("h1"),
    );
    expect(heading?.attrs.tabindex).toBe("-1");
  });
});
