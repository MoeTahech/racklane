import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { byAttr, classesOf, find, findAll, renderMarkup, textOf } from "../../tests/support/markup";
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

  it("is grey for something that is used up", () => {
    const { fill } = bar({ tone: "over", min: 0, value: 1, max: 1 });
    expect(classesOf(fill)).toContain("bg-muted-foreground");
    expect(classesOf(fill)).not.toContain("bg-primary");
    expect(fill.attrs.style).toBe("width:100%");
  });

  describe("as ticks", () => {
    const added = (props: Parameters<typeof bar>[0]) => find(bar({ look: "ticks", ...props }).track, byAttr("data-slot", "progress-added"));

    it("is the same progressbar, and decorates it only with its parts", () => {
      const { track } = bar({ look: "ticks" });
      expect(track.attrs).toMatchObject({
        "aria-label": "Membership period",
        "aria-valuemin": "1",
        "aria-valuemax": "92",
        "aria-valuenow": "31",
        "aria-valuetext": "Day 31 of 92, 61 days left, ends 4 Feb 2027",
      });
      expect(textOf(track)).toBe("");
    });

    it("fills whole ticks: one from the first day, and the last one only on the last day", () => {
      const width = (value: number, max: number) => bar({ look: "ticks", value, max }).fill.attrs.style;
      expect(width(39, 93)).toBe("width:42.5%");
      expect(width(1, 732)).toBe("width:2.5%");
      expect(width(731, 732)).toBe("width:97.5%");
      expect(width(732, 732)).toBe("width:100%");
      expect(width(-3, 92)).toBe("width:0%");
      expect(width(5, 0)).toBe("width:0%");
    });

    it("draws the days a freeze added at the end, under the fill", () => {
      expect(added({ value: 48, max: 101, added: 8 })?.attrs.style).toBe("width:7.5%");
      expect(added({ value: 48, max: 732, added: 1 })?.attrs.style).toBe("width:2.5%");
      expect(added({})).toBeUndefined();
      const parts = findAll(bar({ look: "ticks", added: 8 }).track, byAttr("data-slot"));
      expect(parts.map((part) => part.attrs["data-slot"])).toEqual(["progress-added", "progress-fill"]);
    });

    it("is cut into as many ticks as the stylesheet cuts", () => {
      const css = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");
      expect(css).toContain("--tick: calc((100% + var(--tick-gap)) / 40);");
      expect(bar({ look: "ticks", value: 1, max: 1000 }).fill.attrs.style).toBe(`width:${100 / 40}%`);
    });
  });

  it("has a forced-colours rule for the fill that turns off colour adjustment", () => {
    const css = readFileSync(resolve(__dirname, "../app/globals.css"), "utf8");
    const forced = css.slice(css.indexOf("@media (forced-colors: active)"));
    const rule = /\[data-slot="progress-fill"\]\s*\{([^}]*)\}/.exec(forced)?.[1] ?? "";
    expect(rule).toContain("forced-color-adjust: none");
    expect(rule).toContain("background-color: Highlight");
  });
});
