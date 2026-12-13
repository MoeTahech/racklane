import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { byAttr, classesOf, find, renderMarkup } from "../../tests/support/markup";
import { ProgressBar } from "./progress-bar";

function bar(props: Partial<Parameters<typeof ProgressBar>[0]> = {}) {
  const root = renderMarkup(
    <ProgressBar
      label="Membership period"
      value={31}
      max={92}
      valueText="Day 31 of 92, 61 days left, ends 4 Feb 2027"
      {...props}
    />,
  );
  const track = find(root, byAttr("role", "progressbar"));
  const fill = find(root, byAttr("data-slot", "progress-fill"));
  if (!track || !fill) throw new Error("progress bar not rendered");
  return { track, fill };
}

describe("ProgressBar", () => {
  it("exposes the position as a progressbar with a name and a spoken value", () => {
    const { track } = bar();
    expect(track.attrs).toMatchObject({
      "aria-label": "Membership period",
      "aria-valuemin": "1",
      "aria-valuemax": "92",
      "aria-valuenow": "31",
      "aria-valuetext": "Day 31 of 92, 61 days left, ends 4 Feb 2027",
    });
  });

  it("fills value over max, with no transition", () => {
    const { track, fill } = bar();
    expect(fill.attrs.style).toBe("width:33.7%");
    expect(classesOf(track).join(" ")).not.toMatch(/transition|animate/);
    expect(classesOf(fill).join(" ")).not.toMatch(/transition|animate/);
  });

  it("fills completely on the last day and clamps a value out of range", () => {
    expect(bar({ value: 92 }).fill.attrs.style).toBe("width:100%");
    expect(bar({ value: 120 }).fill.attrs.style).toBe("width:100%");
    expect(bar({ value: 1, max: 1 }).fill.attrs.style).toBe("width:100%");
    expect(bar({ value: -3 }).fill.attrs.style).toBe("width:0%");
    expect(bar({ max: 0 }).fill.attrs.style).toBe("width:0%");
  });

  it("gives the track and the fill a transparent border so forced colours draw them", () => {
    const { track, fill } = bar();
    expect(classesOf(track)).toEqual(expect.arrayContaining(["border", "border-transparent"]));
    expect(classesOf(fill)).toEqual(expect.arrayContaining(["border", "border-transparent"]));
  });

  it("colours the track with border and the fill with primary", () => {
    const { track, fill } = bar();
    expect(classesOf(track)).toContain("bg-border");
    expect(classesOf(fill)).toContain("bg-primary");
  });

  it("has a forced-colours rule for the fill that turns off colour adjustment", () => {
    const css = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    const rule = /\[data-slot="progress-fill"\]\s*\{([^}]*)\}/.exec(forced)?.[1] ?? "";
    expect(rule).toContain("forced-color-adjust: none");
    expect(rule).toContain("background-color: Highlight");
  });
});
