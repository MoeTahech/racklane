import Image from "next/image";
import type { ReactNode } from "react";
import { Main } from "./main";
import athlete from "./photos/athlete.webp";

/** The width the photo is drawn at. `object-cover` draws it wider than its box when the box is tall. */
const PHOTO_SIZES = "(min-width: 48rem) max(64vw, 108vh), max(100vw, 410px)";

/**
 * A page for one card beside the athlete (sign-in, its sister pages and invites): from `md` the card is on the
 * left and the photo fills the right of the first screen, below it the photo is at the top and the card lies over
 * its lower part. From `md` the photo's right edge fades out too, since the room kept for the scrollbar beside it has the
 * page's colour. Low windows and forced colours have no photo. Only decoration, so nothing waits for it and its text is empty.
 * `globals.css` makes the header transparent while a visible `[data-athlete]` is on the page.
 */
export function AthletePage({ children }: { children: ReactNode }) {
  return (
    <Main
      data-athlete
      className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center px-4 pt-45 pb-12 [--centered-card:27.5rem] [--centered-title-long:2.5rem] [--centered-title:3.5rem] md:flex-row md:pt-6 short:pt-6"
    >
      <div
        aria-hidden
        className="absolute inset-x-0 top-0 -z-10 h-95 overflow-hidden mask-b-from-45% md:left-[36%] md:h-svh md:mask-b-from-90% md:mask-l-from-66% md:mask-r-from-82% short:hidden forced-colors:hidden print:hidden"
      >
        <Image
          src={athlete}
          alt=""
          fill
          sizes={PHOTO_SIZES}
          loading="eager"
          fetchPriority="high"
          className="object-cover object-[50%_14%] md:object-[25%_20%]"
        />
      </div>
      {children}
    </Main>
  );
}
