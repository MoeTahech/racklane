import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import type { Metadata } from "next";
import { describe, expect, it, vi } from "vitest";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/brand";
import { env } from "@/lib/env";

vi.mock("next/font/google", () => {
  const font = () => () => ({ className: "", variable: "", style: { fontFamily: "" } });
  return { Geist: font(), Geist_Mono: font(), Barlow_Condensed: font() };
});

const ROOT = resolve(__dirname, "../..");
const APP = join("src", "app");

/** The landing page takes the layout's default title, the app name alone. */
const ROOT_PAGE = join(APP, "(landing)", "page.tsx");

/** The first page imported loads the server modules (auth, database client) for the whole file. */
const IMPORT_TIMEOUT_MS = 30_000;

function routeFiles(): string[] {
  return readdirSync(join(ROOT, APP), { recursive: true, encoding: "utf8" })
    .filter((file) => /(^|[\\/])(page|not-found)\.tsx$/.test(file))
    .map((file) => join(APP, file))
    .filter((file) => file !== ROOT_PAGE);
}

async function metadataOf(file: string): Promise<Metadata | undefined> {
  const route: { metadata?: Metadata; generateMetadata?: unknown } = await import(pathToFileURL(join(ROOT, file)).href);
  expect(route.generateMetadata, `${file} uses static metadata`).toBeUndefined();
  return route.metadata;
}

describe("page titles", () => {
  it("finds the pages and the not-found page", () => {
    const files = routeFiles();
    expect(files.length).toBeGreaterThan(10);
    expect(files).toContain(join(APP, "not-found.tsx"));
  });

  it.each(routeFiles())(
    "%s exports metadata with its own title",
    async (file) => {
      const title = (await metadataOf(file))?.title;
      expect(typeof title).toBe("string");
      expect((title as string).trim()).not.toBe("");
      expect(title).not.toBe(APP_NAME);
    },
    IMPORT_TIMEOUT_MS,
  );

  it(
    "the landing page has no title of its own, so the layout's default (the app name) applies",
    async () => {
      expect((await metadataOf(ROOT_PAGE))?.title).toBeUndefined();
      expect((await metadataOf(join(APP, "layout.tsx")))?.title).toEqual({ default: APP_NAME, template: `%s · ${APP_NAME}` });
    },
    IMPORT_TIMEOUT_MS,
  );

  it(
    "the layout gives every page the app's description and a full address for preview images",
    async () => {
      const layout = await metadataOf(join(APP, "layout.tsx"));
      expect(layout?.description).toBe(APP_DESCRIPTION);
      expect(String(layout?.metadataBase)).toBe(new URL(env.BETTER_AUTH_URL).href);
      expect(layout?.openGraph).toBeUndefined();
    },
    IMPORT_TIMEOUT_MS,
  );
});
