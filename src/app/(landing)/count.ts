export const COUNT_MS = 600;

/**
 * The price in cents after `share` (0 to 1) of the way from one to another, fast at first. Whole dollars until
 * the end, so no cents flicker by.
 */
export function countAt(from: number, to: number, share: number): number {
  if (share >= 1) return to;
  const eased = 1 - (1 - Math.max(0, share)) ** 4;
  return Math.round((from + (to - from) * eased) / 100) * 100;
}
