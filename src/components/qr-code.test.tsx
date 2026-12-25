import { describe, expect, it } from "vitest";
import { encode } from "uqr";
import { byTag, find, renderMarkup } from "../../tests/support/markup";
import { QrCode } from "./qr-code";

const VALUE = "otpauth://totp/Gym:pat%40example.test?secret=ABCDEFGHIJKLMNOP&issuer=Gym&digits=6&period=30";

describe("QrCode", () => {
  const svg = find(renderMarkup(<QrCode value={VALUE} label="Scan me" />), byTag("svg"))!;

  it("is an image with a name", () => {
    expect(svg.attrs).toMatchObject({ role: "img", "aria-label": "Scan me" });
  });

  it("draws every dark module in its place, four modules in from the edge", () => {
    const { size, data } = encode(VALUE, { border: 0 });
    expect(svg.attrs.viewBox).toBe(`0 0 ${size + 8} ${size + 8}`);
    const drawn = new Set([...find(svg, byTag("path"))!.attrs.d.matchAll(/M(\d+) (\d+)h1v1h-1z/g)].map(([, x, y]) => `${x},${y}`));
    const expected = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`${x + 4},${y + 4}`] : [])));
    expect(expected.length).toBeGreaterThan(100);
    expect(drawn).toEqual(new Set(expected));
  });

  it("brings its own light background, so forced colours can't hide it", () => {
    const rect = find(svg, byTag("rect"))!;
    expect(rect.attrs.fill).toBe("white");
    expect(`0 0 ${rect.attrs.width} ${rect.attrs.height}`).toBe(svg.attrs.viewBox);
    expect(find(svg, byTag("path"))?.attrs.fill).toBe("black");
  });
});
