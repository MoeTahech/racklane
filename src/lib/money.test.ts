import { describe, expect, it } from "vitest";
import {
  centsToAmountInput,
  formatDollars,
  formatMoney,
  formatReceiptMoney,
  minorUnitDigits,
  parseAmountToCents,
} from "./money";

describe("formatMoney", () => {
  it.each([
    [8100, "usd", "$81"],
    [8100, "USD", "$81"],
    [2750, "usd", "$27.50"],
    [2705, "usd", "$27.05"],
    [0, "usd", "$0"],
    [5, "usd", "$0.05"],
    [120000, "usd", "$1,200"],
    [123456789, "usd", "$1,234,567.89"],
    [1250, "eur", "€12.50"],
    [1200, "eur", "€12"],
    [1250, "jpy", "¥1,250"],
  ])("%d %s → %s", (cents, currency, text) => {
    expect(formatMoney(cents, currency)).toBe(text);
  });
});

describe("formatReceiptMoney", () => {
  it.each([
    [8100, "usd", "$81.00"],
    [8100, "USD", "$81.00"],
    [2750, "usd", "$27.50"],
    [0, "usd", "$0.00"],
    [120000, "usd", "$1,200.00"],
    [1200, "eur", "€12.00"],
    [1250, "jpy", "¥1,250"],
  ])("%d %s → %s", (cents, currency, text) => {
    expect(formatReceiptMoney(cents, currency)).toBe(text);
  });
});

describe.each([
  ["formatMoney", formatMoney],
  ["formatReceiptMoney", formatReceiptMoney],
])("%s", (_name, format) => {
  it("keeps three decimals where the currency has them", () => {
    expect(format(1250, "kwd")).toMatch(/1\.250$/);
  });

  it("rejects amounts that aren't whole minor units", () => {
    expect(() => format(12.5, "usd")).toThrow(RangeError);
    expect(() => format(Number.NaN, "usd")).toThrow(RangeError);
  });
});

describe("formatDollars", () => {
  it.each([
    [2700, "$27"],
    [2750, "$27.50"],
    [2705, "$27.05"],
    [3334, "$33.34"],
    [120000, "$1,200"],
    [123456789, "$1,234,567.89"],
    [0, "$0"],
  ])("%d → %s", (cents, text) => {
    expect(formatDollars(cents)).toBe(text);
  });

  it("rejects amounts that aren't whole cents", () => {
    expect(() => formatDollars(12.5)).toThrow(RangeError);
    expect(() => formatDollars(Number.NaN)).toThrow(RangeError);
  });
});

describe("minorUnitDigits", () => {
  it.each([
    ["usd", 2],
    ["jpy", 0],
    ["kwd", 3],
  ])("%s has %d digits", (currency, digits) => {
    expect(minorUnitDigits(currency)).toBe(digits);
  });
});

describe("centsToAmountInput", () => {
  it.each([
    [1250, "12.50"],
    [5, "0.05"],
    [0, "0.00"],
    [100000, "1000.00"],
  ])("%d → %s", (cents, text) => {
    expect(centsToAmountInput(cents, "usd")).toBe(text);
  });

  it("has no decimals for zero-decimal currencies", () => {
    expect(centsToAmountInput(1250, "jpy")).toBe("1250");
  });

  it("round-trips through parseAmountToCents", () => {
    for (const cents of [1, 9, 10, 99, 100, 1250, 999999]) {
      expect(parseAmountToCents(centsToAmountInput(cents, "usd"), "usd")).toBe(cents);
    }
  });

  it("rejects negative or fractional amounts", () => {
    expect(() => centsToAmountInput(-1, "usd")).toThrow(RangeError);
    expect(() => centsToAmountInput(1.5, "usd")).toThrow(RangeError);
  });
});

describe("parseAmountToCents", () => {
  it.each([
    ["12.50", 1250],
    ["12.5", 1250],
    ["12", 1200],
    ["0.01", 1],
    ["0", 0],
    ["007.10", 710],
    ["  12.50  ", 1250],
    ["999999999999.99", 99999999999999],
  ])("%j → %d", (text, cents) => {
    expect(parseAmountToCents(text, "usd")).toBe(cents);
  });

  it("avoids floating-point rounding", () => {
    expect(parseAmountToCents("0.29", "usd")).toBe(29);
    expect(parseAmountToCents("19.99", "usd")).toBe(1999);
    expect(parseAmountToCents("1.005", "usd")).toBeNull();
  });

  it.each([
    "",
    " ",
    "12.505",
    "12.",
    ".5",
    "-1",
    "+1",
    "1,000",
    "1 000",
    "$12",
    "12 USD",
    "1e3",
    "0x10",
    "Infinity",
    "NaN",
    "12.5.0",
    "١٢",
    "1000000000000",
  ])("rejects %j", (text) => {
    expect(parseAmountToCents(text, "usd")).toBeNull();
  });

  it("follows the currency's minor unit", () => {
    expect(parseAmountToCents("1250", "jpy")).toBe(1250);
    expect(parseAmountToCents("12.5", "jpy")).toBeNull();
    expect(parseAmountToCents("1.250", "kwd")).toBe(1250);
  });
});
