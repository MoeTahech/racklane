import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { byAttr, find, renderMarkup } from "../../../tests/support/markup";
import { HEADER_LOOK_SCRIPT, HeaderLook, headerLook, PageHeaderLook } from "./header-look";

const state = vi.hoisted(() => ({ pathname: "/" }));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  usePathname: () => state.pathname,
}));

afterEach(() => {
  state.pathname = "/";
});

const LOOKS = [
  [-40, "top"],
  [0, "top"],
  [8, "top"],
  [9, "filled"],
  [60, "filled"],
  [61, "scrolled"],
  [4000, "scrolled"],
] as const;

describe("headerLook", () => {
  it.each(LOOKS)("at %i px is %s", (scrollY, look) => {
    expect(headerLook(scrollY)).toBe(look);
  });
});

describe("HEADER_LOOK_SCRIPT", () => {
  function run(scrollY: number) {
    const marker = { isConnected: true, dataset: {} as Record<string, string> };
    const frames: (() => void)[] = [];
    const page = { scrollY };
    // The script reads `scrollY` as a global, so `with` lets a test scroll between two frames.
    new Function("page", "document", "requestAnimationFrame", `with(page)${HEADER_LOOK_SCRIPT}`)(
      page,
      { currentScript: { previousElementSibling: marker } },
      (frame: () => void) => frames.push(frame),
    );
    return { marker, frames, page };
  }

  it.each(LOOKS)("decides as headerLook does at %i px: %s", (scrollY, look) => {
    expect(run(scrollY).marker.dataset).toEqual({ headerLook: look, fixed: "" });
  });

  it("follows a restored scroll position on the next frame", () => {
    const { marker, frames, page } = run(0);
    page.scrollY = 1500;
    frames.shift()!();
    expect(marker.dataset.headerLook).toBe("scrolled");
    expect(frames).toHaveLength(1);
  });

  it.each([
    ["React has taken over", (marker: { dataset: Record<string, string> }) => (marker.dataset.live = "")],
    ["the page has gone", (marker: { isConnected: boolean }) => (marker.isConnected = false)],
  ] as const)("stops once %s", (_name, end) => {
    const { marker, frames } = run(0);
    end(marker);
    frames.shift()!();
    expect(frames).toEqual([]);
  });

  it("can stand inside a script element", () => {
    expect(HEADER_LOOK_SCRIPT).not.toContain("<");
  });
});

describe("HeaderLook", () => {
  const markerOn = (pathname: string) => {
    state.pathname = pathname;
    return find(renderMarkup(<HeaderLook />), byAttr("data-header-look"))!;
  };

  it("marks the header at the top of the landing page", () => {
    const marker = markerOn("/");
    expect(marker.attrs).toMatchObject({ "data-header-look": "top", hidden: "" });
    expect(marker.attrs).toHaveProperty("data-home");
    expect(marker.attrs).not.toHaveProperty("data-fixed");
  });

  it("stays small enough for React to send it with the header, not after the page", () => {
    expect(renderToStaticMarkup(<HeaderLook />).length).toBeLessThan(480);
  });

  it.each(["/sign-in", "/account", "/admin/members", "/invite/trainer/abc"])("isn't the landing page's on %s", (pathname) => {
    const marker = markerOn(pathname);
    expect(marker.attrs).toMatchObject({ "data-header-look": "top", hidden: "" });
    expect(marker.attrs).not.toHaveProperty("data-home");
    expect(marker.attrs).not.toHaveProperty("data-fixed");
  });

  it("is the same before the path is known, which the landing page's always is", () => {
    state.pathname = "/receipts/abc";
    expect(renderToStaticMarkup(<PageHeaderLook />)).toBe(renderToStaticMarkup(<HeaderLook />));
  });
});
