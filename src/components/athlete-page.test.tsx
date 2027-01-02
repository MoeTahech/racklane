import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { byAttr, byTag, classesOf, find, findAll, renderMarkup } from "../../tests/support/markup";
import { AthletePage } from "./athlete-page";
import { CenteredCard, CenteredPage } from "./centered-card";

const page = () =>
  renderMarkup(
    <AthletePage>
      <CenteredCard title="Sign in">Form</CenteredCard>
    </AthletePage>,
  );

describe("AthletePage", () => {
  it("shows the photo as decoration, loaded early", () => {
    const image = find(page(), byTag("img"))!;
    expect(image.attrs).toMatchObject({ alt: "", loading: "eager", fetchPriority: "high" });
    expect(findAll(page(), byAttr("aria-hidden", "true"))).toHaveLength(1);
  });

  it("leaves the photo out in low windows, in forced colours and on paper", () => {
    const box = find(page(), byAttr("aria-hidden", "true"))!;
    expect(classesOf(box)).toEqual(expect.arrayContaining(["short:hidden", "forced-colors:hidden", "print:hidden"]));
  });

  it("marks its <main>, which the header's look depends on", () => {
    expect(find(page(), byTag("main"))!.attrs).toHaveProperty("data-athlete");
    expect(find(renderMarkup(<CenteredPage>Card</CenteredPage>), byTag("main"))!.attrs).not.toHaveProperty("data-athlete");

    const css = readFileSync(join(__dirname, "../app/globals.css"), "utf8");
    expect(css).toContain(`body:has(main[data-athlete]:not([style*="display: none"])) > header`);
  });
});
