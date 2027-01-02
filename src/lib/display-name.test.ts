import { afterEach, describe, expect, it, vi } from "vitest";
import { firstName, initials, shortName } from "./display-name";

describe("letters that uppercase to more than one", () => {
  it("keeps the original letter", () => {
    expect(initials("ßophie Weber")).toBe("ßW");
    expect(shortName("Ada ﬁsher")).toBe("Ada ﬁ.");
  });
});

describe("without Intl.Segmenter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.resetModules();
  });

  async function loadWithoutSegmenter() {
    vi.stubGlobal("Intl", Object.assign(Object.create(Intl), { Segmenter: undefined }));
    vi.resetModules();
    return import("./display-name");
  }

  it("falls back to the first code point", async () => {
    const names = await loadWithoutSegmenter();
    expect(typeof Intl.Segmenter).toBe("undefined");
    expect(names.initials("Sami Khan")).toBe("SK");
    expect(names.initials("Zoë Ångström")).toBe("ZÅ");
    expect(names.initials("ßophie Weber")).toBe("ßW");
    expect(names.shortName("Sami Ali Khan")).toBe("Sami K.");
    expect(names.shortName("Ada ﬁsher")).toBe("Ada ﬁ.");
  });
});

describe("initials", () => {
  it.each([
    ["Sami", "S"],
    ["Sami Khan", "SK"],
    ["Sami Ali Khan", "SK"],
    ["sami khan", "SK"],
    ["  Sami \t  Khan  ", "SK"],
    ["Sami Khan", "SK"],
    ["محمد علي", "مع"],
    ["Émile Zola", "ÉZ"],
    ["Zoë Ångström", "ZÅ"],
    ["👩‍👩‍👧 Family", "👩‍👩‍👧F"],
    ["🇳🇱 Daan", "🇳🇱D"],
    ["", ""],
    ["   ", ""],
  ])("%j → %j", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});

describe("firstName", () => {
  it.each([
    ["Sami Khan", "Sami"],
    ["  Sami ", "Sami"],
    ["محمد علي", "محمد"],
    ["", ""],
  ])("%j → %j", (name, expected) => {
    expect(firstName(name)).toBe(expected);
  });
});

describe("shortName", () => {
  it.each([
    ["Sami", "Sami"],
    ["Sami Khan", "Sami K."],
    ["Sami Ali Khan", "Sami K."],
    ["sami khan", "sami K."],
    ["  Sami \t  Khan  ", "Sami K."],
    ["محمد علي", "محمد ع."],
    ["Zoë Émile", "Zoë É."],
    ["Daan 🇳🇱", "Daan 🇳🇱."],
    ["", ""],
    ["   ", ""],
  ])("%j → %j", (name, expected) => {
    expect(shortName(name)).toBe(expected);
  });
});
