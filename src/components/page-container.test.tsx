import { describe, expect, it } from "vitest";
import { byTag, find, renderMarkup } from "../../tests/support/markup";
import { PageContainer } from "./page-container";

describe("PageContainer", () => {
  it("uses the shared components' smaller sizes only when asked to", () => {
    const main = (compact?: boolean) => find(renderMarkup(<PageContainer compact={compact}>Page</PageContainer>), byTag("main"))!;
    expect(main(true).attrs["data-compact"]).toBe("true");
    expect(main().attrs["data-compact"]).toBeUndefined();
    expect(main(true).attrs.id).toBe("main-content");
  });
});
