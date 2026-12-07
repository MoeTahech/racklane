import { describe, expect, it } from "vitest";
import { initials, shortName } from "./display-name";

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
