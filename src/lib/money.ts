const LOCALE = "en-GB";
const MAX_INTEGER_DIGITS = 12;

const formatters = new Map<string, Intl.NumberFormat>();

/** With the short symbol: "$", not "US$". `whole` leaves the decimals out. */
function formatter(currency: string, whole = false): Intl.NumberFormat {
  const code = currency.toUpperCase();
  const key = whole ? `${code} whole` : code;
  let cached = formatters.get(key);
  if (!cached) {
    cached = new Intl.NumberFormat(LOCALE, {
      style: "currency",
      currency: code,
      currencyDisplay: "narrowSymbol",
      ...(whole ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}),
    });
    formatters.set(key, cached);
  }
  return cached;
}

/** Digits after the decimal point in the currency's minor unit (2 for USD, 0 for JPY). */
export function minorUnitDigits(currency: string): number {
  return formatter(currency).resolvedOptions().maximumFractionDigits ?? 2;
}

function assertMinorUnits(cents: number): void {
  if (!Number.isSafeInteger(cents)) throw new RangeError(`Amount must be an integer number of minor units, got ${cents}`);
}

/**
 * An amount stored in minor units ("cents") as pages show it, without ".00" on whole amounts: 8100 USD → "$81",
 * 1250 USD → "$12.50".
 */
export function formatMoney(cents: number, currency: string): string {
  assertMinorUnits(cents);
  const unit = 10 ** minorUnitDigits(currency);
  return formatter(currency, cents % unit === 0).format(cents / unit);
}

/** An amount on a receipt, on its page and in its email, always with the cents: 8100 USD → "$81.00". */
export function formatReceiptMoney(cents: number, currency: string): string {
  assertMinorUnits(cents);
  return formatter(currency).format(cents / 10 ** minorUnitDigits(currency));
}

function dollarFormatter(fractionDigits: number): Intl.NumberFormat {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  });
}

// Not `trailingZeroDisplay`: Firefox before 116 ignores it, so its text would differ from the server's.
const wholeDollars = dollarFormatter(0);
const dollarsAndCents = dollarFormatter(2);

/** US dollar cents as a public price, without ".00" on whole dollars: "$27", "$27.50", "$1,200". */
export function formatDollars(cents: number): string {
  assertMinorUnits(cents);
  return (cents % 100 === 0 ? wholeDollars : dollarsAndCents).format(cents / 100);
}

/** An amount in minor units as an input value in currency units, without symbol or grouping: 1250 → "12.50". */
export function centsToAmountInput(cents: number, currency: string): string {
  assertMinorUnits(cents);
  if (cents < 0) throw new RangeError("Amount input can't be negative");
  const digits = minorUnitDigits(currency);
  if (digits === 0) return String(cents);
  const padded = String(cents).padStart(digits + 1, "0");
  return `${padded.slice(0, -digits)}.${padded.slice(-digits)}`;
}

/**
 * Parses an amount typed in currency units ("12", "12.5", "12.50") into integer minor units.
 * Strict: digits with an optional decimal point and at most the currency's minor-unit digits
 * (2 for USD); no sign, grouping, symbols, or exponent. Returns null when the text doesn't match.
 */
export function parseAmountToCents(value: string, currency: string): number | null {
  const digits = minorUnitDigits(currency);
  const fraction = digits > 0 ? `(?:\\.(\\d{1,${digits}}))?` : "";
  const match = new RegExp(`^(\\d{1,${MAX_INTEGER_DIGITS}})${fraction}$`).exec(value.trim());
  if (!match) return null;
  const [, whole, part = ""] = match;
  return Number(whole) * 10 ** digits + Number(part.padEnd(digits, "0") || "0");
}
