import { GlowLines } from "./glow-lines";

/**
 * The still light behind the header and the title of every page but the landing page and those with the athlete's photo,
 * which `globals.css` leaves out. Weaker and shorter above the admin area. Drawn once, by the root layout, so it stays where
 * it is from page to page. It scrolls away with the page, and it is never higher than the window, so it can't make a short
 * page scroll. Decoration only. After a change to it, measure again that nothing behind text is lighter than `glow-text`,
 * `glow-link` and `glow-white` say.
 */
export function PageGlow() {
  return (
    <div
      aria-hidden
      data-slot="page-glow"
      className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-150 max-h-full overflow-hidden mask-b-from-45% above-admin:h-105 print:hidden forced-colors:hidden *:absolute *:inset-0 *:transition-opacity *:duration-500"
    >
      <div className="bg-radial-[46%_62%_at_96%_0] from-glow-1/30 to-glow-1/0 above-admin:opacity-65" />
      <div className="bg-radial-[36%_48%_at_0_8%] from-glow-2/13 to-glow-2/0 above-admin:opacity-75" />
      {/* Weaker on phones, where they run behind the text and not beside it. */}
      <GlowLines
        look="page"
        className="opacity-40 mask-l-from-20% mask-l-to-48% above-admin:opacity-30 md:opacity-100 md:above-admin:opacity-55"
      />
    </div>
  );
}
