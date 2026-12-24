import { cn } from "@/lib/utils";

export const COUNT_BADGE_MAX = 99;

/** The badge's visible text: null below 1, `99+` above `COUNT_BADGE_MAX`. */
export function countBadgeText(count: number): string | null {
  if (!Number.isFinite(count) || count < 1) return null;
  return count > COUNT_BADGE_MAX ? `${COUNT_BADGE_MAX}+` : String(Math.floor(count));
}

/**
 * A count beside a link's label, or nothing when the count is 0. The chip carries its own
 * background (the inverse of the page text), so its text contrast is the same on every link state;
 * its transparent border draws its edge in forced colours, and `globals.css` inverts it inside a
 * current nav link there. The chip is hidden from assistive technology: `description` is read
 * instead, after a comma, so a link named "Memberships" reads "Memberships, 3 freeze requests waiting".
 * Render it as a child of the link.
 */
export function CountBadge({ count, description, className }: { count: number; description: string; className?: string }) {
  const text = countBadgeText(count);
  if (text === null) return null;
  return (
    <>
      <span
        aria-hidden
        data-slot="count-badge"
        className={cn(
          "inline-flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full border border-transparent bg-foreground px-1.5 text-xs leading-none font-semibold text-background tabular-nums",
          className,
        )}
      >
        {text}
      </span>
      <span className="sr-only">, {description}</span>
    </>
  );
}
