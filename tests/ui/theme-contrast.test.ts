import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "../../src/app/globals.css"), "utf8");

const TEXT = 4.5;
const NON_TEXT = 3;

/** [foreground token, background token, minimum ratio] */
const PAIRS: [string, string, number][] = [
  ["foreground", "background", TEXT],
  ["card-foreground", "card", TEXT],
  ["popover-foreground", "popover", TEXT],
  ["secondary-foreground", "secondary", TEXT],
  ["muted-foreground", "background", TEXT],
  ["muted-foreground", "muted", TEXT],
  ["muted-foreground", "card", TEXT],
  ["muted-foreground", "popover", TEXT],
  // A hovered table row, and a hovered button or link.
  ["muted-foreground", "accent", TEXT],
  ["accent-foreground", "accent", TEXT],
  // CountBadge: inverse chip, the same on every nav link state (normal, hover, current).
  ["background", "foreground", TEXT],
  ["primary-foreground", "primary", TEXT],
  ["primary-foreground", "primary-hover", TEXT],
  // A hovered orange button, filled from where the mouse came in.
  ["primary-foreground", "primary-lit", TEXT],
  ["link", "background", TEXT],
  ["link", "muted", TEXT],
  ["link", "card", TEXT],
  ["link", "popover", TEXT],
  ["link", "accent", TEXT],
  ["link-hover", "background", TEXT],
  ["link-hover", "card", TEXT],
  ["link-hover", "popover", TEXT],
  ["link-hover", "accent", TEXT],
  ["destructive-foreground", "destructive", TEXT],
  ["destructive", "background", TEXT],
  ["destructive", "card", TEXT],
  ["destructive", "popover", TEXT],
  ["destructive", "destructive-subtle", TEXT],
  ["success", "success-subtle", TEXT],
  ["warning", "warning-subtle", TEXT],
  // "3 days left", in a list row, a hovered one and a page's header.
  ["warning", "background", TEXT],
  ["warning", "card", TEXT],
  ["warning", "accent", TEXT],
  ["info", "info-subtle", TEXT],
  ["header-foreground", "header", TEXT],
  ["header-muted", "header", TEXT],
  // The current page's link in the header, on its white pill.
  ["header", "header-foreground", TEXT],
  ["header-active", "header", TEXT],
  ["primary", "header", TEXT],
  ...["good", "ice", "problem", "waiting", "over", "refunded"].map(
    (look): [string, string, number] => [`status-${look}-foreground`, `status-${look}`, TEXT],
  ),
  // The signs of the grey labels; a bright label's sign has its text colour.
  ...["good", "over", "refunded"].map((look): [string, string, number] => [`status-${look}-sign`, `status-${look}`, NON_TEXT]),
  ["ring", "background", NON_TEXT],
  ["ring", "card", NON_TEXT],
  ["ring", "popover", NON_TEXT],
  ["ring", "header", NON_TEXT],
  ["input", "background", NON_TEXT],
  ["input", "card", NON_TEXT],
  ["input", "popover", NON_TEXT],
  ["border-strong", "background", NON_TEXT],
  ["border-strong", "card", NON_TEXT],
  ["border-strong", "popover", NON_TEXT],
  // The progress bar against its track.
  ["primary", "border", NON_TEXT],
  ["muted-foreground", "border", NON_TEXT],
  // The payments panel: its text, the outline of the chosen box, and each method's colour in a box and in the bar.
  ["foreground", "panel", TEXT],
  // The count chip on a panel (`CountChip` with `onPanel`).
  ["accent-foreground", "border", TEXT],
  ["muted-foreground", "panel", TEXT],
  ["link", "panel", TEXT],
  ["link-hover", "panel", TEXT],
  ["primary", "card", NON_TEXT],
  ["primary", "panel", NON_TEXT],
  ["ring", "panel", NON_TEXT],
  ...["cash", "whish", "omt", "bank", "card", "other"].flatMap((method): [string, string, number][] => [
    [`method-${method}`, "card", NON_TEXT],
    [`method-${method}`, "panel", NON_TEXT],
  ]),
  // The membership card, at the lightest end of its gradient. Its lanes are dimmed where text can be.
  ["foreground", "pass-warm-1", TEXT],
  ["foreground", "pass-cold-1", TEXT],
  ["pass-muted", "pass-warm-1", TEXT],
  ["pass-muted", "pass-cold-1", TEXT],
  // The bar's ticks, which run from the dark side of the card to its middle, and the large figure of a frozen card.
  ["primary", "pass-warm-2", NON_TEXT],
  ["primary", "pass-cold-2", NON_TEXT],
  ["pass-ice", "pass-cold-1", NON_TEXT],
  // The light at the top of the pages, at the brightest pixel behind a text.
  ["foreground", "glow-white", TEXT],
  ["header-foreground", "glow-white", TEXT],
  ["muted-foreground", "glow-text", TEXT],
  ["header-muted", "glow-text", TEXT],
  ["warning", "glow-text", TEXT],
  ["link", "glow-link", TEXT],
  // Landing page. Large text (`primary` on the pass, titles over a photo) needs 3:1, like non-text.
  ["landing-foreground", "landing", TEXT],
  ["landing-foreground", "landing-surface", TEXT],
  ["landing-foreground", "landing-photo", TEXT],
  ["landing-foreground", "landing-pass-1", TEXT],
  ["landing-muted", "landing", TEXT],
  ["landing-muted", "landing-surface", TEXT],
  ["landing-muted", "header", TEXT],
  ["landing-muted", "landing-pass-1", TEXT],
  ["landing-accent", "landing-surface", TEXT],
  ["landing", "landing-foreground", TEXT],
  ["primary-foreground", "landing-hover", TEXT],
  ["landing-foreground", "landing-title-photo", NON_TEXT],
  ["primary", "landing-pass-1", NON_TEXT],
  ["ring", "landing", NON_TEXT],
  ["ring", "landing-surface", NON_TEXT],
  ["landing-open", "landing", TEXT],
  ["landing-ice", "header", NON_TEXT],
  ["landing-label-active-foreground", "landing-label-active", TEXT],
  ["landing-label-frozen-foreground", "landing-label-frozen", TEXT],
  ["landing-paper-foreground", "landing-paper", TEXT],
  ["landing-paper-muted", "landing-paper", TEXT],
];

/** What is read on paper: every text token of the pages, on white. */
const PRINTED_TEXT = [
  "foreground",
  "card-foreground",
  "popover-foreground",
  "secondary-foreground",
  "muted-foreground",
  "accent-foreground",
  "link",
  "destructive",
  "success",
  "warning",
  "info",
  "pass-muted",
  "pass-ice",
  ...["good", "ice", "problem", "waiting", "over", "refunded"].map((look) => `status-${look}-foreground`),
];

function block(selector: string, indent = ""): Map<string, string> {
  const start = css.indexOf(`\n${indent}${selector} {`);
  if (start === -1) throw new Error(`${selector} block not found in globals.css`);
  const body = css.slice(start, css.indexOf("}", start));
  return new Map([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/gi)].map((m) => [m[1], m[2]]));
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("tokens", () => {
  const tokens = block(":root");

  it.each(PAIRS)("%s on %s meets %s:1", (fg, bg, min) => {
    const fgColor = tokens.get(fg);
    const bgColor = tokens.get(bg);
    expect(fgColor, `--${fg} missing`).toBeDefined();
    expect(bgColor, `--${bg} missing`).toBeDefined();
    expect(contrast(fgColor!, bgColor!)).toBeGreaterThanOrEqual(min);
  });

  it("are the only look: no theme block, and dark native controls whatever the system says", () => {
    expect(css).not.toMatch(/^\s*\.dark\s*\{/m);
    expect(css).not.toContain("prefers-color-scheme");
    expect(css).toMatch(/html \{\s*color-scheme: dark;/);
  });
});

describe("printed tokens", () => {
  const printed = new Map([...block(":root"), ...block(":root", "  ")]);

  it.each(PRINTED_TEXT)("%s is readable on white paper", (token) => {
    expect(contrast(printed.get(token)!, "#ffffff")).toBeGreaterThanOrEqual(TEXT);
  });
});

describe("contrast", () => {
  it("matches the WCAG formula", () => {
    expect(contrast("#000000", "#ffffff")).toBeCloseTo(21, 5);
    expect(contrast("#c2410c", "#ffffff")).toBeCloseTo(5.18, 2);
  });
});
